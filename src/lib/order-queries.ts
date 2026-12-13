import { and, eq, sql } from "drizzle-orm";
import { orders, webhookEvents, type DbTransaction } from "@/db";

export interface LockedOrderRecord {
  id: string;
  pickupCode: string;
  status: string;
  paymentStatus: string;
  amountPaise: number;
}

export async function findOrderForUpdateByCashfreeId(
  tx: DbTransaction,
  cashfreeOrderId: string
): Promise<LockedOrderRecord | null> {
  const result = await tx.execute(sql`
    SELECT
      id,
      pickup_code,
      status,
      payment_status,
      amount_paise
    FROM orders
    WHERE cashfree_order_id = ${cashfreeOrderId}
    LIMIT 1
    FOR UPDATE
  `);

  const row = result.rows[0] as
    | {
        id: string;
        pickup_code: string;
        status: string;
        payment_status: string;
        amount_paise: number;
      }
    | undefined;

  if (!row) return null;

  return {
    id: row.id,
    pickupCode: row.pickup_code,
    status: row.status,
    paymentStatus: row.payment_status,
    amountPaise: Number(row.amount_paise),
  };
}

export async function recordWebhookEventIfNew(
  tx: DbTransaction,
  event: {
    eventKey: string;
    eventType: string;
    cashfreeOrderId: string;
    cfPaymentId: string | null;
    paymentStatus: string | null;
  }
): Promise<boolean> {
  const inserted = await tx
    .insert(webhookEvents)
    .values({
      eventKey: event.eventKey,
      eventType: event.eventType,
      cashfreeOrderId: event.cashfreeOrderId,
      cfPaymentId: event.cfPaymentId,
      paymentStatus: event.paymentStatus,
    })
    .onConflictDoNothing({ target: webhookEvents.eventKey })
    .returning({ eventKey: webhookEvents.eventKey });

  return inserted.length > 0;
}

export async function markOrderPaymentVerified(
  tx: DbTransaction,
  input: {
    orderId: string;
    cfPaymentId: string;
  }
): Promise<boolean> {
  const updated = await tx
    .update(orders)
    .set({
      paymentStatus: "paid",
      cashfreePaymentId: input.cfPaymentId,
      paidAt: sql`COALESCE(${orders.paidAt}, NOW())`,
      errorMessage: null,
    })
    .where(
      and(
        eq(orders.id, input.orderId),
        eq(orders.status, "pending_payment")
      )
    )
    .returning({ id: orders.id });

  return updated.length > 0;
}

export async function markOrderPaymentFailed(
  tx: DbTransaction,
  input: {
    orderId: string;
    cfPaymentId: string | null;
    failureMessage: string;
  }
): Promise<boolean> {
  const updated = await tx
    .update(orders)
    .set({
      paymentStatus: "failed",
      ...(input.cfPaymentId ? { cashfreePaymentId: input.cfPaymentId } : {}),
      errorMessage: input.failureMessage.slice(0, 500),
    })
    .where(
      and(
        eq(orders.id, input.orderId),
        eq(orders.status, "pending_payment")
      )
    )
    .returning({ id: orders.id });

  return updated.length > 0;
}
