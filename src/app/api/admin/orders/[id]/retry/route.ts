import { and, eq, inArray, ne } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, orderFiles, orders, printers } from "@/db";
import { canPrinterHandleOrder } from "@/lib/printer-routing";

export const runtime = "nodejs";

interface RetryBody {
  targetPrinterId?: unknown;
}

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const db = getDb();

    let targetPrinterId: string | null = null;
    try {
      const body = (await request.json()) as RetryBody;
      if (
        typeof body.targetPrinterId === "string" &&
        body.targetPrinterId.trim()
      ) {
        targetPrinterId = body.targetPrinterId.trim().slice(0, 64);
      }
    } catch {
      // Empty body is valid ("any matching printer")
    }

    const [existing] = await db
      .select()
      .from(orders)
      .where(eq(orders.id, id))
      .limit(1);

    if (!existing) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }

    if (existing.status !== "failed" && existing.status !== "failed_partial") {
      return NextResponse.json(
        { error: "Only failed or partially failed orders can be retried." },
        { status: 400 }
      );
    }

    if (targetPrinterId) {
      const [printer] = await db
        .select()
        .from(printers)
        .where(eq(printers.id, targetPrinterId))
        .limit(1);

      if (!printer) {
        return NextResponse.json(
          { error: "Selected printer was not found." },
          { status: 400 }
        );
      }

      if (!canPrinterHandleOrder(printer.capability, existing.color)) {
        return NextResponse.json(
          {
            error:
              "Color orders can only be retried on Color or Both printers.",
          },
          { status: 400 }
        );
      }

      if (!printer.isActive) {
        return NextResponse.json(
          { error: "Selected printer is currently paused in Printers tab." },
          { status: 400 }
        );
      }
    }

    const remainingFiles = await db
      .select()
      .from(orderFiles)
      .where(
        and(eq(orderFiles.orderId, id), ne(orderFiles.status, "printed"))
      );

    if (remainingFiles.length > 0) {
      const hasPrintableFile = remainingFiles.some((f) => Boolean(f.fileKey));
      if (!hasPrintableFile) {
        return NextResponse.json(
          { error: "Remaining PDF files have expired or been deleted." },
          { status: 400 }
        );
      }

      // Reset ONLY failed files back to pending; NEVER touch already-printed files
      await db
        .update(orderFiles)
        .set({ status: "pending", errorMessage: null })
        .where(
          and(eq(orderFiles.orderId, id), eq(orderFiles.status, "failed"))
        );
    } else if (!existing.fileKey) {
      return NextResponse.json(
        { error: "PDF file is no longer available for this order." },
        { status: 400 }
      );
    }

    await db
      .update(orders)
      .set({
        status: "paid",
        targetPrinterId,
        errorMessage: null,
      })
      .where(
        and(
          eq(orders.id, id),
          inArray(orders.status, ["failed", "failed_partial"])
        )
      );

    return NextResponse.json({
      ok: true,
      status: "paid",
      targetPrinterId,
    });
  } catch (err) {
    console.error("Retry print error:", err);
    return NextResponse.json(
      { error: "Could not queue order for retry." },
      { status: 500 }
    );
  }
}
