import { withDbTransaction } from "@/db";
import { fetchCashfreeOrderAndPayments } from "./cashfree";
import {
  findOrderForUpdateByCashfreeId,
  markOrderPaymentFailed,
  markOrderPaymentVerified,
  recordWebhookEventIfNew,
  type LockedOrderRecord,
} from "./order-queries";
import { queuePrintJobForOrder } from "./print-job-service";

export interface PaymentWebhookInput {
  eventType: "PAYMENT_SUCCESS_WEBHOOK" | "PAYMENT_FAILED_WEBHOOK";
  cashfreeOrderId: string;
  cfPaymentId: string | null;
  paymentStatus: string;
  paymentAmount: number;
  paymentCurrency: string;
  failureMessage?: string;
  eventTimestamp: string;
}

export interface PaymentOutcome {
  status: number;
  body: Record<string, unknown>;
}

export interface PaymentTransactionAdapter {
  runInTransaction: <T>(
    fn: (ops: {
      findOrderForUpdate: (
        cashfreeOrderId: string
      ) => Promise<LockedOrderRecord | null>;
      recordEventIfNew: (event: {
        eventKey: string;
        eventType: string;
        cashfreeOrderId: string;
        cfPaymentId: string | null;
        paymentStatus: string | null;
      }) => Promise<boolean>;
      markPaymentPaid: (input: {
        orderId: string;
        cfPaymentId: string;
      }) => Promise<boolean>;
      queuePrintJob: (orderId: string) => Promise<boolean>;
      markPaymentFailed: (input: {
        orderId: string;
        cfPaymentId: string | null;
        failureMessage: string;
      }) => Promise<boolean>;
    }) => Promise<T>
  ) => Promise<T>;
}

const defaultAdapter: PaymentTransactionAdapter = {
  async runInTransaction(fn) {
    return withDbTransaction(async (tx) =>
      fn({
        findOrderForUpdate: (cfId) => findOrderForUpdateByCashfreeId(tx, cfId),
        recordEventIfNew: (ev) => recordWebhookEventIfNew(tx, ev),
        markPaymentPaid: (inp) => markOrderPaymentVerified(tx, inp),
        queuePrintJob: (orderId) => queuePrintJobForOrder(tx, orderId),
        markPaymentFailed: (inp) => markOrderPaymentFailed(tx, inp),
      })
    );
  },
};

export async function processVerifiedCashfreePaymentEvent(
  input: PaymentWebhookInput,
  adapter: PaymentTransactionAdapter = defaultAdapter
): Promise<PaymentOutcome> {
  return adapter.runInTransaction(async (ops) => {
    const order = await ops.findOrderForUpdate(input.cashfreeOrderId);
    if (!order) {
      console.warn(
        `[cashfree-webhook] Unknown Cashfree order_id=${input.cashfreeOrderId}`
      );
      return {
        status: 200,
        body: { ok: true, ignored: true, reason: "order_not_found" },
      };
    }

    const eventKey = `${input.eventType}:${input.cashfreeOrderId}:${
      input.cfPaymentId || input.eventTimestamp
    }`;
    const isNewEvent = await ops.recordEventIfNew({
      eventKey,
      eventType: input.eventType,
      cashfreeOrderId: input.cashfreeOrderId,
      cfPaymentId: input.cfPaymentId,
      paymentStatus: input.paymentStatus,
    });

    if (!isNewEvent) {
      console.info(
        `[cashfree-webhook] Duplicate event ignored (${eventKey}) for order ${order.pickupCode}`
      );
      return {
        status: 200,
        body: { ok: true, duplicate: true, updated: false, queued: false },
      };
    }

    if (input.paymentCurrency.toUpperCase() !== "INR") {
      console.warn(
        `[cashfree-webhook] Currency mismatch for ${order.pickupCode}: ${input.paymentCurrency}`
      );
      return {
        status: 400,
        body: { error: "Unsupported payment currency." },
      };
    }

    if (input.eventType === "PAYMENT_SUCCESS_WEBHOOK") {
      if (input.paymentStatus.toUpperCase() !== "SUCCESS") {
        return {
          status: 400,
          body: { error: "Payment status is not SUCCESS." },
        };
      }

      if (!input.cfPaymentId) {
        return {
          status: 400,
          body: { error: "Missing cf_payment_id for successful payment." },
        };
      }

      const paidPaise = Math.round(input.paymentAmount * 100);
      if (
        !Number.isFinite(paidPaise) ||
        Math.abs(paidPaise - order.amountPaise) > 1
      ) {
        console.error(
          `[cashfree-webhook] Amount mismatch for ${order.pickupCode}: expected ${order.amountPaise}, got ${paidPaise}`
        );
        return {
          status: 400,
          body: { error: "Payment amount mismatch." },
        };
      }

      const paymentUpdated = await ops.markPaymentPaid({
        orderId: order.id,
        cfPaymentId: input.cfPaymentId,
      });

      const queued = paymentUpdated ? await ops.queuePrintJob(order.id) : false;

      console.info(
        `[cashfree-webhook] Verified payment ${input.cfPaymentId} for ${order.pickupCode}; queued=${queued}`
      );

      return {
        status: 200,
        body: {
          ok: true,
          updated: paymentUpdated,
          duplicate: !paymentUpdated,
          queued,
        },
      };
    }

    // PAYMENT_FAILED_WEBHOOK: update payment record only, NEVER queue print job
    const recorded = await ops.markPaymentFailed({
      orderId: order.id,
      cfPaymentId: input.cfPaymentId,
      failureMessage:
        input.failureMessage ||
        `Payment ${input.paymentStatus.toLowerCase()} via Cashfree.`,
    });

    console.info(
      `[cashfree-webhook] Payment failed (${input.paymentStatus}) for ${order.pickupCode}; queued=false`
    );

    return {
      status: 200,
      body: {
        ok: true,
        updated: recorded,
        queued: false,
        paymentStatus: "failed",
      },
    };
  });
}

const lastReconcileAt = new Map<string, number>();
const RECONCILE_COOLDOWN_MS = 2500;

/**
 * Server-to-server verification against Cashfree's authenticated Orders & Payments API.
 * Used when a customer lands on /order/[id] or polls while pending_payment (for example
 * in local dev without a public webhook tunnel, or if Cashfree's webhook is delayed).
 * Uses the exact same idempotent eventKey and PostgreSQL transaction as the webhook.
 */
export async function reconcileCashfreeOrderPayment(
  cashfreeOrderId: string,
  deps?: {
    fetchFromCashfree?: typeof fetchCashfreeOrderAndPayments;
    adapter?: PaymentTransactionAdapter;
    skipCooldown?: boolean;
  }
): Promise<{ reconciled: boolean; queued: boolean }> {
  if (!cashfreeOrderId) return { reconciled: false, queued: false };

  const now = Date.now();
  if (!deps?.skipCooldown) {
    const prev = lastReconcileAt.get(cashfreeOrderId) || 0;
    if (now - prev < RECONCILE_COOLDOWN_MS) {
      return { reconciled: false, queued: false };
    }
    lastReconcileAt.set(cashfreeOrderId, now);
    if (lastReconcileAt.size > 500) {
      for (const [k, ts] of lastReconcileAt.entries()) {
        if (now - ts > 60_000) lastReconcileAt.delete(k);
      }
    }
  }

  const fetcher = deps?.fetchFromCashfree || fetchCashfreeOrderAndPayments;
  const { order: cfOrder, payments } = await fetcher(cashfreeOrderId);

  const successfulPayment = payments.find(
    (p) => p.payment_status === "SUCCESS"
  );

  if (successfulPayment && cfOrder?.order_status === "PAID") {
    const cfPaymentId =
      successfulPayment.cf_payment_id !== undefined &&
      successfulPayment.cf_payment_id !== null
        ? String(successfulPayment.cf_payment_id)
        : null;
    const paymentAmount =
      typeof successfulPayment.payment_amount === "number"
        ? successfulPayment.payment_amount
        : Number(cfOrder.order_amount ?? 0);
    const paymentCurrency = (
      successfulPayment.payment_currency ||
      cfOrder.order_currency ||
      "INR"
    ).trim();

    if (!cfPaymentId) {
      return { reconciled: false, queued: false };
    }

    const outcome = await processVerifiedCashfreePaymentEvent(
      {
        eventType: "PAYMENT_SUCCESS_WEBHOOK",
        cashfreeOrderId,
        cfPaymentId,
        paymentStatus: "SUCCESS",
        paymentAmount,
        paymentCurrency,
        eventTimestamp: String(now),
      },
      deps?.adapter
    );

    return {
      reconciled: outcome.status === 200,
      queued: Boolean(outcome.body.queued),
    };
  }

  const latestFailed = payments.find((p) => p.payment_status === "FAILED");
  if (latestFailed && cfOrder?.order_status !== "PAID") {
    const cfPaymentId =
      latestFailed.cf_payment_id !== undefined &&
      latestFailed.cf_payment_id !== null
        ? String(latestFailed.cf_payment_id)
        : null;
    const paymentAmount =
      typeof latestFailed.payment_amount === "number"
        ? latestFailed.payment_amount
        : Number(cfOrder.order_amount ?? 0);
    const paymentCurrency = (
      latestFailed.payment_currency ||
      cfOrder.order_currency ||
      "INR"
    ).trim();

    await processVerifiedCashfreePaymentEvent(
      {
        eventType: "PAYMENT_FAILED_WEBHOOK",
        cashfreeOrderId,
        cfPaymentId,
        paymentStatus: "FAILED",
        paymentAmount,
        paymentCurrency,
        failureMessage:
          latestFailed.payment_message || "Payment failed via Cashfree.",
        eventTimestamp: String(now),
      },
      deps?.adapter
    );
    return { reconciled: true, queued: false };
  }

  return { reconciled: false, queued: false };
}
