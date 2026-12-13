import { asc, desc, gte, inArray, or } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getDb, orderFiles, orders, printers } from "@/db";
import { getOrInitSettings } from "@/db/seed";
import { getAdminSession } from "@/lib/admin-auth";
import { computeDashboardSummary } from "@/lib/admin-analytics";
import { getIstDayStartUtc } from "@/lib/timezone";
import { AdminShell } from "@/components/AdminShell";
import { AdminDashboardClient } from "@/components/AdminDashboardClient";

export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const session = await getAdminSession();
  if (!session) {
    redirect("/admin/login");
  }

  const db = getDb();
  const now = new Date();
  const todayStartUtc = getIstDayStartUtc(0, now);
  const sevenDaysAgoUtc = getIstDayStartUtc(6, now);

  const [cfg, metricsOrders, todayRows, printerRows] = await Promise.all([
    getOrInitSettings(),
    db
      .select()
      .from(orders)
      .where(
        or(
          gte(orders.createdAt, sevenDaysAgoUtc),
          gte(orders.paidAt, sevenDaysAgoUtc),
          gte(orders.printedAt, sevenDaysAgoUtc),
          inArray(orders.status, [
            "paid",
            "printing",
            "failed",
            "failed_partial",
          ])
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
      .where(gte(orders.createdAt, todayStartUtc))
      .orderBy(desc(orders.createdAt))
      .limit(200),
    db.select().from(printers).orderBy(asc(printers.id)),
  ]);

  const orderIds = todayRows.map((o) => o.id);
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

  const summary = computeDashboardSummary(metricsOrders, cfg, now);

  const initialOrders = todayRows.map((o) => ({
    ...o,
    createdAt: o.createdAt.toISOString(),
    paidAt: o.paidAt ? o.paidAt.toISOString() : null,
    printedAt: o.printedAt ? o.printedAt.toISOString() : null,
    files: filesByOrder.get(o.id) || [],
  }));

  const initialPrinters = printerRows.map((p) => ({
    ...p,
    lastSeenAt: p.lastSeenAt.toISOString(),
  }));

  const istDateLabel = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    weekday: "long",
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(now);

  return (
    <AdminShell email={session.email}>
      <AdminDashboardClient
        initialSummary={summary}
        initialOrders={initialOrders}
        initialPrinters={initialPrinters}
        istDateLabel={istDateLabel}
      />
    </AdminShell>
  );
}
