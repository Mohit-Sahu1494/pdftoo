import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, orderFiles, orders } from "@/db";
import { getOrInitSettings } from "@/db/seed";
import { createCashfreeOrder, getCashfreeMode } from "@/lib/cashfree";
import { parsePageRange } from "@/lib/page-range";
import { generatePickupCode } from "@/lib/pickup-code";
import { calculateOrderPrice } from "@/lib/pricing";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

export const runtime = "nodejs";

interface NormalizedOrderFile {
  fileKey: string;
  originalName: string;
  totalPages: number;
  selectedPages: number;
  pageRange: string;
}

interface CreateOrderBody {
  files?: unknown;
  fileKey?: unknown;
  originalName?: unknown;
  pages?: unknown;
  pageRange?: unknown;
  copies?: unknown;
  color?: unknown;
}

const MAX_FILES_PER_ORDER = 10;

function normalizeFilesInput(
  body: CreateOrderBody
): { files?: NormalizedOrderFile[]; error?: string } {
  const rawItems: Array<Record<string, unknown>> = [];

  if (Array.isArray(body.files)) {
    if (body.files.length < 1 || body.files.length > MAX_FILES_PER_ORDER) {
      return {
        error: `Please include 1 to ${MAX_FILES_PER_ORDER} valid PDF files.`,
      };
    }
    for (const item of body.files) {
      if (!item || typeof item !== "object") {
        return { error: "Invalid file payload." };
      }
      rawItems.push(item as Record<string, unknown>);
    }
  } else if (typeof body.fileKey === "string") {
    rawItems.push({
      fileKey: body.fileKey,
      originalName: body.originalName,
      pages: body.pages,
      pageRange: body.pageRange,
    });
  } else {
    return { error: "Please upload at least one PDF file." };
  }

  const parsed: NormalizedOrderFile[] = [];

  for (const obj of rawItems) {
    if (
      typeof obj.fileKey !== "string" ||
      !obj.fileKey.startsWith("uploads/") ||
      obj.fileKey.includes("..")
    ) {
      return { error: "Invalid uploaded file reference." };
    }

    const totalPages = Number(obj.totalPages ?? obj.pages);
    if (
      !Number.isInteger(totalPages) ||
      totalPages < 1 ||
      totalPages > 2000
    ) {
      return { error: "Invalid PDF page count." };
    }

    const originalName =
      typeof obj.originalName === "string" && obj.originalName.trim()
        ? obj.originalName.trim().slice(0, 180)
        : "document.pdf";

    const rawRange =
      typeof obj.pageRange === "string" ? obj.pageRange : "all";

    let rangeResult;
    try {
      rangeResult = parsePageRange(rawRange, totalPages);
    } catch (err) {
      return {
        error:
          err instanceof Error
            ? `${originalName}: ${err.message}`
            : "Invalid page selection.",
      };
    }

    parsed.push({
      fileKey: obj.fileKey,
      originalName,
      totalPages,
      selectedPages: rangeResult.count,
      pageRange: rangeResult.normalized,
    });
  }

  return { files: parsed };
}

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request.headers);
    const rl = checkRateLimit(`orders:${ip}`, 120, 10 * 60 * 1000);
    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many order attempts. Please wait a moment." },
        { status: 429 }
      );
    }

    const body = (await request.json()) as CreateOrderBody;
    const normalized = normalizeFilesInput(body);
    if (!normalized.files) {
      return NextResponse.json(
        { error: normalized.error || "Invalid files." },
        { status: 400 }
      );
    }
    const files = normalized.files;

    const copies = Number(body.copies);
    const color = Boolean(body.color);

    if (!Number.isInteger(copies) || copies < 1 || copies > 100) {
      return NextResponse.json(
        { error: "Copies must be between 1 and 100." },
        { status: 400 }
      );
    }

    const totalSelectedPages = files.reduce(
      (sum, f) => sum + f.selectedPages,
      0
    );
    if (totalSelectedPages < 1 || totalSelectedPages > 10000) {
      return NextResponse.json(
        { error: "Invalid total page count." },
        { status: 400 }
      );
    }

    const cfg = await getOrInitSettings();
    const breakdown = calculateOrderPrice({
      pages: totalSelectedPages,
      copies,
      color,
      bwRatePaise: cfg.bwRatePaise,
      colorRatePaise: cfg.colorRatePaise,
    });

    if (breakdown.amountPaise < 100) {
      return NextResponse.json(
        { error: "Minimum order amount is ₹1." },
        { status: 400 }
      );
    }

    const summaryName =
      files.length === 1
        ? files[0].originalName
        : `${files[0].originalName} + ${files.length - 1} more`;

    const db = getDb();
    const origin =
      process.env.NEXT_PUBLIC_APP_URL || new URL(request.url).origin;

    let createdOrder: typeof orders.$inferSelect | null = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      const pickupCode = generatePickupCode();
      try {
        const [inserted] = await db
          .insert(orders)
          .values({
            pickupCode,
            fileKey: files[0].fileKey,
            originalName: summaryName.slice(0, 180),
            pages: totalSelectedPages,
            copies,
            color,
            amountPaise: breakdown.amountPaise,
            status: "pending_payment",
          })
          .returning();
        createdOrder = inserted;
        break;
      } catch (err) {
        const pgErr = err as { code?: string };
        if (pgErr?.code === "23505" && attempt < 4) {
          continue;
        }
        throw err;
      }
    }

    if (!createdOrder) {
      throw new Error("Could not reserve a unique pickup code.");
    }

    await db.insert(orderFiles).values(
      files.map((f, idx) => ({
        orderId: createdOrder.id,
        fileKey: f.fileKey,
        originalName: f.originalName,
        totalPages: f.totalPages,
        pages: f.selectedPages,
        pageRange: f.pageRange,
        sortOrder: idx,
        status: "pending" as const,
      }))
    );

    const cashfreeOrderId = `cf_${createdOrder.id.replace(/-/g, "").slice(0, 24)}`;
    const returnUrl = `${origin.replace(/\/+$/, "")}/order/${createdOrder.id}`;

    const cfOrder = await createCashfreeOrder({
      cashfreeOrderId,
      amountPaise: breakdown.amountPaise,
      pickupCode: createdOrder.pickupCode,
      returnUrl,
      customerId: `cust_${randomUUID().replace(/-/g, "").slice(0, 16)}`,
    });

    await db
      .update(orders)
      .set({
        cashfreeOrderId: cfOrder.order_id,
        paymentSessionId: cfOrder.payment_session_id,
      })
      .where(eq(orders.id, createdOrder.id));

    return NextResponse.json({
      orderId: createdOrder.id,
      pickupCode: createdOrder.pickupCode,
      amountPaise: createdOrder.amountPaise,
      totalPages: totalSelectedPages,
      fileCount: files.length,
      cashfreeOrderId: cfOrder.order_id,
      paymentSessionId: cfOrder.payment_session_id,
      cashfreeMode: getCashfreeMode(),
      currency: "INR",
    });
  } catch (err) {
    console.error("Create order failed:", err);
    return NextResponse.json(
      { error: "Could not create print order. Please try again." },
      { status: 500 }
    );
  }
}
