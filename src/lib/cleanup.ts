import { and, eq, inArray, isNotNull, lt, ne } from "drizzle-orm";
import { getDb, orderFiles, orders } from "@/db";
import { deletePrivatePdf } from "./storage";

let lastCleanupRunMs = 0;
const CLEANUP_INTERVAL_MS = 10 * 60 * 1000;

/**
 * Deletes stored PDFs for orders older than 24 hours across both order_files and orders.
 */
export async function cleanupExpiredOrderFiles(): Promise<number> {
  const cutoff = new Date(Date.now() - 24 * 60 * 60 * 1000);
  const db = getDb();

  const expiredOrders = await db
    .select({ id: orders.id, fileKey: orders.fileKey })
    .from(orders)
    .where(lt(orders.createdAt, cutoff))
    .limit(50);

  if (expiredOrders.length === 0) return 0;

  const orderIds = expiredOrders.map((o) => o.id);
  const expiredFiles = await db
    .select({ id: orderFiles.id, fileKey: orderFiles.fileKey })
    .from(orderFiles)
    .where(
      and(
        inArray(orderFiles.orderId, orderIds),
        isNotNull(orderFiles.fileKey),
        ne(orderFiles.fileKey, "")
      )
    );

  let cleaned = 0;

  for (const f of expiredFiles) {
    try {
      await deletePrivatePdf(f.fileKey);
      await db
        .update(orderFiles)
        .set({ fileKey: "" })
        .where(eq(orderFiles.id, f.id));
      cleaned += 1;
    } catch (err) {
      console.error(`Failed to clean expired order_file ${f.id}:`, err);
    }
  }

  for (const row of expiredOrders) {
    if (!row.fileKey) continue;
    try {
      await deletePrivatePdf(row.fileKey);
      await db
        .update(orders)
        .set({ fileKey: "" })
        .where(eq(orders.id, row.id));
      cleaned += 1;
    } catch (err) {
      console.error(`Failed to clean expired PDF for order ${row.id}:`, err);
    }
  }

  return cleaned;
}

export async function cleanupExpiredOrderFilesThrottled(): Promise<number> {
  const now = Date.now();
  if (now - lastCleanupRunMs < CLEANUP_INTERVAL_MS) {
    return 0;
  }
  lastCleanupRunMs = now;
  return cleanupExpiredOrderFiles();
}
