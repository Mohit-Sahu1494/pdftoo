import { and, asc, eq, lt, or, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, orderFiles, orders } from "@/db";
import { getCashfreeMode } from "@/lib/cashfree";
import { reconcileCashfreeOrderPayment } from "@/lib/payment-service";

export const dynamic = "force-dynamic";

const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function loadOrderWithFiles(id: string) {
  const db = getDb();
  const [[order], files] = await Promise.all([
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

  return { order, files };
}

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    if (!UUID_REGEX.test(id)) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }

    let { order, files } = await loadOrderWithFiles(id);

    if (!order) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }

    if (order.status === "pending_payment" && order.cashfreeOrderId) {
      try {
        const res = await reconcileCashfreeOrderPayment(order.cashfreeOrderId);
        if (res.reconciled) {
          ({ order, files } = await loadOrderWithFiles(id));
        }
      } catch (err) {
        console.error(
          `[order-status] Server Cashfree verification error for ${order.pickupCode}:`,
          err
        );
      }
    }

    if (!order) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }

    const db = getDb();
    let queuePosition: number | null = null;
    if (order.status === "paid" && order.paidAt) {
      const [ahead] = await db
        .select({ count: sql<number>`count(*)::int` })
        .from(orders)
        .where(
          or(
            eq(orders.status, "printing"),
            and(eq(orders.status, "paid"), lt(orders.paidAt, order.paidAt))
          )
        );
      queuePosition = (ahead?.count ?? 0) + 1;
    }

    return NextResponse.json({
      order: {
        id: order.id,
        pickupCode: order.pickupCode,
        originalName: order.originalName,
        pages: order.pages,
        copies: order.copies,
        color: order.color,
        amountPaise: order.amountPaise,
        status: order.status,
        paymentStatus: order.paymentStatus,
        paymentSessionId:
          order.status === "pending_payment" ? order.paymentSessionId : null,
        cashfreeMode: getCashfreeMode(),
        queuePosition,
        assignedPrinterId: order.assignedPrinterId,
        errorMessage: order.errorMessage,
        createdAt: order.createdAt,
        paidAt: order.paidAt,
        printedAt: order.printedAt,
        files,
      },
    });
  } catch (err) {
    console.error("Failed to fetch order:", err);
    return NextResponse.json(
      { error: "Unable to fetch order status." },
      { status: 500 }
    );
  }
}
