import { asc, gte, inArray, or } from "drizzle-orm";
import { redirect } from "next/navigation";
import { getDb, orders, printers } from "@/db";
import { getAdminSession } from "@/lib/admin-auth";
import { getIstDayStartUtc } from "@/lib/timezone";
import { AdminShell } from "@/components/AdminShell";
import {
  PrintersManagerClient,
  type PrinterDetailRow,
} from "@/components/admin/PrintersManagerClient";

export const dynamic = "force-dynamic";

export default async function AdminPrintersPage() {
  const session = await getAdminSession();
  if (!session) {
    redirect("/admin/login");
  }

  const db = getDb();
  const todayStartUtc = getIstDayStartUtc(0);

  const [printerRows, recentOrders] = await Promise.all([
    db.select().from(printers).orderBy(asc(printers.id)),
    db
      .select({
        id: orders.id,
        pickupCode: orders.pickupCode,
        status: orders.status,
        assignedPrinterId: orders.assignedPrinterId,
      })
      .from(orders)
      .where(
        or(
          gte(orders.printedAt, todayStartUtc),
          inArray(orders.status, ["printing", "failed", "failed_partial"])
        )
      ),
  ]);

  const enriched: PrinterDetailRow[] = printerRows.map((p) => {
    let printingCount = 0;
    let printedTodayCount = 0;
    let failedCount = 0;
    let activeJobCode: string | null = null;

    for (const o of recentOrders) {
      if (o.assignedPrinterId !== p.id) continue;
      if (o.status === "printing") {
        printingCount += 1;
        activeJobCode = o.pickupCode;
      } else if (o.status === "printed") {
        printedTodayCount += 1;
      } else if (o.status === "failed" || o.status === "failed_partial") {
        failedCount += 1;
      }
    }

    return {
      ...p,
      lastSeenAt: p.lastSeenAt.toISOString(),
      printingCount,
      printedTodayCount,
      failedCount,
      activeJobCode,
    };
  });

  return (
    <AdminShell email={session.email}>
      <PrintersManagerClient initialPrinters={enriched} />
    </AdminShell>
  );
}
