import { asc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, orderFiles, orders } from "@/db";
import { verifyAgentKey } from "@/lib/agent-auth";
import { deletePrivatePdf } from "@/lib/storage";

export const runtime = "nodejs";

interface JobResultBody {
  orderId?: unknown;
  success?: unknown;
  errorMessage?: unknown;
}

export async function POST(request: Request) {
  if (!verifyAgentKey(request.headers)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as JobResultBody;
    if (typeof body.orderId !== "string" || !body.orderId) {
      return NextResponse.json(
        { error: "Missing orderId." },
        { status: 400 }
      );
    }

    const success = Boolean(body.success);
    const db = getDb();

    const [existing] = await db
      .select()
      .from(orders)
      .where(eq(orders.id, body.orderId))
      .limit(1);

    if (!existing) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 });
    }

    const files = await db
      .select()
      .from(orderFiles)
      .where(eq(orderFiles.orderId, existing.id))
      .orderBy(asc(orderFiles.sortOrder));

    // Legacy single-file fallback if order has no order_files rows
    if (files.length === 0) {
      if (success) {
        if (existing.fileKey) {
          await deletePrivatePdf(existing.fileKey).catch(() => {});
        }
        await db
          .update(orders)
          .set({
            status: "printed",
            printedAt: new Date(),
            errorMessage: null,
            targetPrinterId: null,
            fileKey: "",
          })
          .where(eq(orders.id, existing.id));
        return NextResponse.json({ ok: true, status: "printed" });
      }

      const errorMessage =
        typeof body.errorMessage === "string" && body.errorMessage.trim()
          ? body.errorMessage.trim().slice(0, 500)
          : "Print job failed on shop printer.";

      await db
        .update(orders)
        .set({ status: "failed", errorMessage })
        .where(eq(orders.id, existing.id));

      return NextResponse.json({ ok: true, status: "failed" });
    }

    const printedCount = files.filter((f) => f.status === "printed").length;
    const allPrinted = printedCount === files.length;

    if (success && allPrinted) {
      await db
        .update(orders)
        .set({
          status: "printed",
          printedAt: new Date(),
          errorMessage: null,
          targetPrinterId: null,
          fileKey: "",
        })
        .where(eq(orders.id, existing.id));

      return NextResponse.json({ ok: true, status: "printed" });
    }

    const rawErr =
      typeof body.errorMessage === "string" && body.errorMessage.trim()
        ? body.errorMessage.trim()
        : "Print job failed mid-batch on shop printer.";

    if (printedCount > 0) {
      const partialMessage = `${printedCount}/${files.length} files printed. ${rawErr}`.slice(
        0,
        500
      );
      await db
        .update(orders)
        .set({
          status: "failed_partial",
          errorMessage: partialMessage,
        })
        .where(eq(orders.id, existing.id));

      return NextResponse.json({ ok: true, status: "failed_partial" });
    }

    await db
      .update(orders)
      .set({
        status: "failed",
        errorMessage: rawErr.slice(0, 500),
      })
      .where(eq(orders.id, existing.id));

    return NextResponse.json({ ok: true, status: "failed" });
  } catch (err) {
    console.error("Agent job-result error:", err);
    return NextResponse.json(
      { error: "Failed to record job result." },
      { status: 500 }
    );
  }
}
