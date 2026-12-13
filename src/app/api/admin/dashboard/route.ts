import { and, asc, desc, eq, gte, ilike, inArray, or, type SQL } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, orderFiles, orders, printers, type OrderStatus } from "@/db";
import { getOrInitSettings } from "@/db/seed";
import {
  computeDashboardSummary,
  getRangeStartUtc,
} from "@/lib/admin-analytics";
import { getIstDayStartUtc } from "@/lib/timezone";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const VALID_STATUSES: ReadonlySet<string> = new Set([
  "pending_payment",
  "paid",
  "printing",
  "printed",
  "failed",
  "failed_partial",
]);

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const range = searchParams.get("range") || "today";
    const status = searchParams.get("status") || "all";
    const search = searchParams.get("search")?.trim() || "";
    const printerId = searchParams.get("printerId")?.trim() || "all";

    const db = getDb();
    const now = new Date();
    const sevenDaysAgoUtc = getIstDayStartUtc(6, now);

    const conditions: SQL[] = [];
    const rangeStart = getRangeStartUtc(range, now);
    if (rangeStart) {
      conditions.push(gte(orders.createdAt, rangeStart));
    }
    if (status === "needs_attention") {
      conditions.push(inArray(orders.status, ["failed", "failed_partial"]));
    } else if (status !== "all" && VALID_STATUSES.has(status)) {
      conditions.push(eq(orders.status, status as OrderStatus));
    }
    if (search) {
      conditions.push(
        or(
          ilike(orders.pickupCode, `%${search}%`),
          ilike(orders.originalName, `%${search}%`)
        )!
      );
    }

    const [cfg, allMetricsOrders, filteredOrders, printerRows] = await Promise.all([
      getOrInitSettings(),
      db
        .select()
        .from(orders)
        .where(
          or(
            gte(orders.createdAt, sevenDaysAgoUtc),
            gte(orders.paidAt, sevenDaysAgoUtc),
            gte(orders.printedAt, sevenDaysAgoUtc),
            inArray(orders.status, ["paid", "printing", "failed", "failed_partial"])
          )
        ),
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
          assignedPrinterId: orders.assignedPrinterId,
          targetPrinterId: orders.targetPrinterId,
          errorMessage: orders.errorMessage,
          createdAt: orders.createdAt,
          paidAt: orders.paidAt,
          printedAt: orders.printedAt,
        })
        .from(orders)
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(desc(orders.createdAt))
        .limit(500),
      db.select().from(printers).orderBy(asc(printers.id)),
    ]);

    const chartOrders =
      printerId && printerId !== "all"
        ? allMetricsOrders.filter((o) => o.assignedPrinterId === printerId)
        : allMetricsOrders;

    const summary = computeDashboardSummary(allMetricsOrders, cfg, now);
    const chartSummary =
      printerId && printerId !== "all"
        ? computeDashboardSummary(chartOrders, cfg, now)
        : summary;

    const orderIds = filteredOrders.map((o) => o.id);
    const filesRows =
      orderIds.length > 0
        ? await db
            .select({
              id: orderFiles.id,
              orderId: orderFiles.orderId,
              originalName: orderFiles.originalName,
              totalPages: orderFiles.totalPages,
              pages: orderFiles.pages,
              pageRange: orderFiles.pageRange,
              sortOrder: orderFiles.sortOrder,
              status: orderFiles.status,
              errorMessage: orderFiles.errorMessage,
            })
            .from(orderFiles)
            .where(inArray(orderFiles.orderId, orderIds))
            .orderBy(asc(orderFiles.sortOrder))
        : [];

    const filesByOrder = new Map<string, typeof filesRows>();
    for (const f of filesRows) {
      const list = filesByOrder.get(f.orderId) || [];
      list.push(f);
      filesByOrder.set(f.orderId, list);
    }

    const enrichedOrders = filteredOrders.map((o) => ({
      ...o,
      files: filesByOrder.get(o.id) || [],
    }));

    return NextResponse.json({
      summary: {
        ...summary,
        dailyChart: chartSummary.dailyChart,
      },
      orders: enrichedOrders,
      printers: printerRows,
      settings: cfg,
    });
  } catch (err) {
    console.error("Admin dashboard error:", err);
    return NextResponse.json(
      { error: "Failed to load admin dashboard." },
      { status: 500 }
    );
  }
}
