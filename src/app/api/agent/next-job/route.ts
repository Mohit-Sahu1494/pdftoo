import { asc, eq, sql } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, orderFiles, orders, printers } from "@/db";
import { verifyAgentKey } from "@/lib/agent-auth";
import { cleanupExpiredOrderFilesThrottled } from "@/lib/cleanup";
import { normalizePrinterCapability } from "@/lib/printer-routing";
import { getSignedPdfUrl } from "@/lib/storage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

interface ClaimedOrderRow {
  id: string;
  pickup_code: string;
  file_key: string;
  original_name: string;
  pages: number;
  copies: number;
  color: boolean;
}

export async function GET(request: Request) {
  if (!verifyAgentKey(request.headers)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const url = new URL(request.url);
    const printerId = (url.searchParams.get("printerId") || "default")
      .trim()
      .slice(0, 64);
    const printerName = (url.searchParams.get("printerName") || printerId)
      .trim()
      .slice(0, 120);
    const capability = normalizePrinterCapability(
      url.searchParams.get("capability")
    );

    const db = getDb();

    // Register printer if new, or update lastSeenAt while preserving admin settings
    await db
      .insert(printers)
      .values({
        id: printerId,
        name: printerName,
        capability,
        lastSeenAt: new Date(),
      })
      .onConflictDoUpdate({
        target: printers.id,
        set: {
          lastSeenAt: new Date(),
        },
      });

    const [registeredPrinter] = await db
      .select()
      .from(printers)
      .where(eq(printers.id, printerId))
      .limit(1);

    if (registeredPrinter && !registeredPrinter.isActive) {
      return NextResponse.json({ job: null, paused: true });
    }

    const effectiveCapability = registeredPrinter?.capability || capability;

    // Capability SQL filter: color orders only go to color/both printers
    const colorCondition =
      effectiveCapability === "bw"
        ? sql`AND color = false`
        : effectiveCapability === "color"
          ? sql`AND color = true`
          : sql``;

    // Atomically claim the oldest matching paid order for this printer
    const result = await db.execute(sql`
      WITH next_order AS (
        SELECT id
        FROM orders
        WHERE status = 'paid'
          ${colorCondition}
          AND (target_printer_id IS NULL OR target_printer_id = ${printerId})
        ORDER BY paid_at ASC NULLS LAST, created_at ASC
        FOR UPDATE SKIP LOCKED
        LIMIT 1
      )
      UPDATE orders
      SET status = 'printing',
          assigned_printer_id = ${printerId},
          error_message = NULL
      FROM next_order
      WHERE orders.id = next_order.id
      RETURNING
        orders.id,
        orders.pickup_code,
        orders.file_key,
        orders.original_name,
        orders.pages,
        orders.copies,
        orders.color
    `);

    const row = result.rows[0] as unknown as ClaimedOrderRow | undefined;

    // Best-effort 24h file cleanup (throttled to every 10 minutes)
    cleanupExpiredOrderFilesThrottled().catch((err) => {
      console.error("Cleanup error:", err);
    });

    if (!row) {
      return NextResponse.json({ job: null });
    }

    const allFiles = await db
      .select()
      .from(orderFiles)
      .where(eq(orderFiles.orderId, row.id))
      .orderBy(asc(orderFiles.sortOrder));

    const origin = url.origin;

    // Only hand the agent unprinted files (never reprinting already-printed files)
    const pendingFiles = allFiles.filter(
      (f) => f.status !== "printed" && Boolean(f.fileKey)
    );

    if (allFiles.length > 0 && pendingFiles.length === 0) {
      // Every file was already printed; finalize order cleanly
      await db
        .update(orders)
        .set({
          status: "printed",
          printedAt: new Date(),
          targetPrinterId: null,
          fileKey: "",
        })
        .where(eq(orders.id, row.id));
      return NextResponse.json({ job: null });
    }

    const filesPayload =
      pendingFiles.length > 0
        ? await Promise.all(
            pendingFiles.map(async (f) => ({
              id: f.id,
              originalName: f.originalName,
              totalPages: f.totalPages,
              pages: f.pages,
              pageRange: f.pageRange,
              sortOrder: f.sortOrder,
              downloadUrl: await getSignedPdfUrl(f.fileKey, 600, origin),
            }))
          )
        : row.file_key
          ? [
              {
                id: null,
                originalName: row.original_name,
                totalPages: row.pages,
                pages: row.pages,
                pageRange: "all",
                sortOrder: 0,
                downloadUrl: await getSignedPdfUrl(row.file_key, 600, origin),
              },
            ]
          : [];

    const printedCount = allFiles.filter((f) => f.status === "printed").length;

    return NextResponse.json({
      job: {
        id: row.id,
        pickupCode: row.pickup_code,
        originalName: row.original_name,
        pages: row.pages,
        copies: row.copies,
        color: row.color,
        totalFileCount: Math.max(allFiles.length, filesPayload.length),
        totalPages: row.pages,
        isRetry: printedCount > 0,
        files: filesPayload,
      },
    });
  } catch (err) {
    console.error("Agent next-job error:", err);
    return NextResponse.json(
      { error: "Failed to poll next print job." },
      { status: 500 }
    );
  }
}
