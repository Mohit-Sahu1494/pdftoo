import type { PGWebhookEvent } from "cashfree-pg";
import { verifyCashfreeWebhookEvent } from "./cashfree";
import { cleanupExpiredOrderFilesThrottled } from "./cleanup";
import {
  processVerifiedCashfreePaymentEvent,
  type PaymentTransactionAdapter,
} from "./payment-service";

export interface CashfreeWebhookPayload {
  type?: string;
  event_time?: string;
  data?: {
    order?: {
      order_id?: string;
      order_amount?: number;
      order_currency?: string;
    };
    payment?: {
      cf_payment_id?: string | number;
      payment_status?: string;
      payment_amount?: number;
      payment_currency?: string;
      payment_message?: string;
    };
    error_details?: {
      error_description?: string;
      error_reason?: string;
    };
  };
}

export interface WebhookResult {
  status: number;
  body: Record<string, unknown>;
}

export async function handleCashfreeWebhook(
  input: {
    rawBody: string;
    signatureHeader: string | null;
    timestampHeader: string | null;
    webhookSecret?: string;
  },
  adapter?: PaymentTransactionAdapter
): Promise<WebhookResult> {
  if (!input.rawBody || !input.signatureHeader || !input.timestampHeader) {
    console.warn("[cashfree-webhook] Missing raw body or signature headers.");
    return {
      status: 401,
      body: { error: "Missing webhook signature headers or body." },
    };
  }

  let verifiedEvent: PGWebhookEvent;
  try {
    verifiedEvent = verifyCashfreeWebhookEvent(
      input.signatureHeader,
      input.rawBody,
      input.timestampHeader,
      input.webhookSecret
    );
  } catch (err) {
    console.warn(
      "[cashfree-webhook] Signature verification failed:",
      err instanceof Error ? err.message : "invalid signature"
    );
    return {
      status: 401,
      body: { error: "Invalid webhook signature." },
    };
  }

  const payload = verifiedEvent.object as CashfreeWebhookPayload | undefined;
  const eventType = verifiedEvent.type || payload?.type;

  if (!eventType || !payload?.data) {
    return {
      status: 400,
      body: { error: "Invalid webhook payload structure." },
    };
  }

  if (
    eventType !== "PAYMENT_SUCCESS_WEBHOOK" &&
    eventType !== "PAYMENT_FAILED_WEBHOOK"
  ) {
    console.info(`[cashfree-webhook] Ignored unsupported event: ${eventType}`);
    return {
      status: 200,
      body: { ok: true, ignored: true, eventType },
    };
  }

  const cashfreeOrderId = payload.data.order?.order_id?.trim();
  const rawPaymentId = payload.data.payment?.cf_payment_id;
  const cfPaymentId =
    rawPaymentId !== undefined && rawPaymentId !== null
      ? String(rawPaymentId).trim()
      : null;
  const paymentStatus = payload.data.payment?.payment_status?.trim();
  const paymentAmount =
    typeof payload.data.payment?.payment_amount === "number"
      ? payload.data.payment.payment_amount
      : payload.data.order?.order_amount;
  const paymentCurrency = (
    payload.data.payment?.payment_currency ||
    payload.data.order?.order_currency ||
    ""
  ).trim();

  if (
    !cashfreeOrderId ||
    !paymentStatus ||
    typeof paymentAmount !== "number" ||
    !paymentCurrency
  ) {
    console.warn("[cashfree-webhook] Missing required payment fields.", {
      eventType,
      cashfreeOrderId,
      paymentStatus,
      hasAmount: typeof paymentAmount === "number",
      paymentCurrency,
    });
    return {
      status: 400,
      body: {
        error:
          "Missing required fields: order_id, payment_status, payment_amount, or payment_currency.",
      },
    };
  }

  const failureMessage =
    payload.data.error_details?.error_description ||
    payload.data.payment?.payment_message ||
    `Payment ${paymentStatus.toLowerCase()} via Cashfree.`;

  try {
    const result = await processVerifiedCashfreePaymentEvent(
      {
        eventType,
        cashfreeOrderId,
        cfPaymentId,
        paymentStatus,
        paymentAmount,
        paymentCurrency,
        failureMessage,
        eventTimestamp: input.timestampHeader,
      },
      adapter
    );

    if (result.status === 200 && result.body.queued && !adapter) {
      cleanupExpiredOrderFilesThrottled().catch((err) => {
        console.error("[cashfree-webhook] Cleanup error:", err);
      });
    }

    return result;
  } catch (err) {
    console.error("[cashfree-webhook] Database transaction failed:", err);
    return {
      status: 500,
      body: { error: "Webhook database processing failed." },
    };
  }
}
