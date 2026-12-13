import { and, eq } from "drizzle-orm";
import { orders, type DbTransaction } from "@/db";

/**
 * Transitions a verified-paid order into the print queue ('paid' status)
 * exactly once. Orders that are not in 'pending_payment' are untouched so
 * duplicate webhooks can never enqueue duplicate print jobs.
 */
export async function queuePrintJobForOrder(
  tx: DbTransaction,
  orderId: string
): Promise<boolean> {
  const queued = await tx
    .update(orders)
    .set({
      status: "paid",
    })
    .where(
      and(
        eq(orders.id, orderId),
        eq(orders.status, "pending_payment"),
        eq(orders.paymentStatus, "paid")
      )
    )
    .returning({ id: orders.id });

  return queued.length > 0;
}
