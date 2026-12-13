import { asc, eq, gte, inArray, or } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, orders, printers } from "@/db";
import { normalizePrinterCapability } from "@/lib/printer-routing";
import { getIstDayStartUtc } from "@/lib/timezone";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const db = getDb();
    const todayStartUtc = getIstDayStartUtc(0);

    const [printerRows, recentOrders] = await Promise.all([
      db.select().from(printers).orderBy(asc(printers.id)),
      db
        .select({
          id: orders.id,
          pickupCode: orders.pickupCode,
          originalName: orders.originalName,
          status: orders.status,
          color: orders.color,
          pages: orders.pages,
          assignedPrinterId: orders.assignedPrinterId,
          printedAt: orders.printedAt,
        })
        .from(orders)
        .where(
          or(
            gte(orders.printedAt, todayStartUtc),
            inArray(orders.status, ["printing", "failed", "failed_partial"])
          )
        ),
    ]);

    const enriched = printerRows.map((p) => {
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
        printingCount,
        printedTodayCount,
        failedCount,
        activeJobCode,
      };
    });

    return NextResponse.json({ printers: enriched });
  } catch (err) {
    console.error("Admin printers GET error:", err);
    return NextResponse.json(
      { error: "Failed to load printers." },
      { status: 500 }
    );
  }
}

interface CreatePrinterBody {
  id?: unknown;
  name?: unknown;
  capability?: unknown;
  paperSize?: unknown;
  description?: unknown;
  isActive?: unknown;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as CreatePrinterBody;

    const id = typeof body.id === "string" ? body.id.trim() : "";
    if (!/^[a-zA-Z0-9_-]{2,64}$/.test(id)) {
      return NextResponse.json(
        {
          error:
            "Printer ID must be 2–64 characters using letters, numbers, - or _ (e.g. hp-bw-1).",
        },
        { status: 400 }
      );
    }

    const name = typeof body.name === "string" ? body.name.trim() : "";
    if (!name || name.length > 120) {
      return NextResponse.json(
        { error: "Printer name is required (max 120 characters)." },
        { status: 400 }
      );
    }

    const capability = normalizePrinterCapability(
      typeof body.capability === "string" ? body.capability : "both"
    );
    const paperSize =
      typeof body.paperSize === "string" && body.paperSize.trim()
        ? body.paperSize.trim().slice(0, 32)
        : "A4";
    const description =
      typeof body.description === "string"
        ? body.description.trim().slice(0, 400)
        : "";
    const isActive =
      typeof body.isActive === "boolean" ? body.isActive : true;

    const db = getDb();
    const [existing] = await db
      .select({ id: printers.id })
      .from(printers)
      .where(eq(printers.id, id))
      .limit(1);

    if (existing) {
      return NextResponse.json(
        { error: `Printer ID "${id}" already exists.` },
        { status: 409 }
      );
    }

    const [created] = await db
      .insert(printers)
      .values({
        id,
        name,
        capability,
        paperSize,
        description,
        isActive,
        lastSeenAt: new Date(),
      })
      .returning();

    return NextResponse.json({ printer: created }, { status: 201 });
  } catch (err) {
    console.error("Admin printers POST error:", err);
    return NextResponse.json(
      { error: "Failed to add printer." },
      { status: 500 }
    );
  }
}
