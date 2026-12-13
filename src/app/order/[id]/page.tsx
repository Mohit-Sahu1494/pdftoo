import { and, asc, eq, lt, or, sql } from "drizzle-orm";
import { notFound } from "next/navigation";
import { getDb, orderFiles, orders } from "@/db";
import { getCashfreeMode } from "@/lib/cashfree";
import { reconcileCashfreeOrderPayment } from "@/lib/payment-service";
import { Navbar } from "@/components/Navbar";
import {
  OrderStatusClient,
  type PublicOrder,
} from "@/components/OrderStatusClient";

export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function loadOrderRow(id: string) {
  const db = getDb();
  const [[row], fileRows] = await Promise.all([
    db
      .select({
        id: orders.id,
        pickupCode: orders.pickupCode,
        originalName: orders.originalName,
        pages: orders.pages,
        copies: orders.copies,
        color: orders.color,
        amountPaise: orders.amountPaise,
        status: orders.status,
        paymentStatus: orders.paymentStatus,
        cashfreeOrderId: orders.cashfreeOrderId,
        paymentSessionId: orders.paymentSessionId,
        assignedPrinterId: orders.assignedPrinterId,
        errorMessage: orders.errorMessage,
        createdAt: orders.createdAt,
        paidAt: orders.paidAt,
        printedAt: orders.printedAt,
      })
      .from(orders)
      .where(eq(orders.id, id))
      .limit(1),
    db
      .select({
        id: orderFiles.id,
        originalName: orderFiles.originalName,
        totalPages: orderFiles.totalPages,
        pages: orderFiles.pages,
        pageRange: orderFiles.pageRange,
        sortOrder: orderFiles.sortOrder,
        status: orderFiles.status,
        errorMessage: orderFiles.errorMessage,
        printedAt: orderFiles.printedAt,
      })
      .from(orderFiles)
      .where(eq(orderFiles.orderId, id))
      .orderBy(asc(orderFiles.sortOrder)),
  ]);
  return { row, fileRows };
}

export default async function OrderStatusPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  if (!UUID_REGEX.test(id)) {
    notFound();
  }

  let { row, fileRows } = await loadOrderRow(id);
  if (!row) {
    notFound();
  }

  if (row.status === "pending_payment" && row.cashfreeOrderId) {
    try {
      const res = await reconcileCashfreeOrderPayment(row.cashfreeOrderId);
      if (res.reconciled) {
        ({ row, fileRows } = await loadOrderRow(id));
      }
    } catch (err) {
      console.error(
        `[order-page] Server Cashfree verification error for ${row.pickupCode}:`,
        err
      );
    }
  }

  if (!row) {
    notFound();
  }

  const db = getDb();
  let queuePosition: number | null = null;
  if (row.status === "paid" && row.paidAt) {
    const [ahead] = await db
      .select({ count: sql<number>`count(*)::int` })
      .from(orders)
      .where(
        or(
          eq(orders.status, "printing"),
          and(eq(orders.status, "paid"), lt(orders.paidAt, row.paidAt))
        )
      );
    queuePosition = (ahead?.count ?? 0) + 1;
  }

  const serialized: PublicOrder = {
    id: row.id,
    pickupCode: row.pickupCode,
    originalName: row.originalName,
    pages: row.pages,
    copies: row.copies,
    color: row.color,
    amountPaise: row.amountPaise,
    status: row.status,
    paymentStatus: row.paymentStatus,
    paymentSessionId:
      row.status === "pending_payment" ? row.paymentSessionId : null,
    cashfreeMode: getCashfreeMode(),
    queuePosition,
    assignedPrinterId: row.assignedPrinterId,
    errorMessage: row.errorMessage,
    createdAt: row.createdAt.toISOString(),
    paidAt: row.paidAt ? row.paidAt.toISOString() : null,
    printedAt: row.printedAt ? row.printedAt.toISOString() : null,
    files: fileRows.map((f) => ({
      ...f,
      printedAt: f.printedAt ? f.printedAt.toISOString() : null,
    })),
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Navbar />
      <main className="flex-1 py-12 px-4 sm:px-6 flex items-center justify-center">
        <OrderStatusClient initialOrder={serialized} />
      </main>
    </div>
  );
}
