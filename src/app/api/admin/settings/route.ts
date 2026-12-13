import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, settings } from "@/db";
import { getOrInitSettings, invalidateSettingsCache } from "@/db/seed";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const cfg = await getOrInitSettings();
    return NextResponse.json({ settings: cfg });
  } catch (err) {
    console.error("Admin settings GET error:", err);
    return NextResponse.json(
      { error: "Failed to load settings." },
      { status: 500 }
    );
  }
}

interface UpdateSettingsBody {
  bwRatePaise?: unknown;
  colorRatePaise?: unknown;
  maxFileMb?: unknown;
  costPerPagePaise?: unknown;
}

export async function PUT(request: Request) {
  try {
    const body = (await request.json()) as UpdateSettingsBody;
    const bwRatePaise = Number(body.bwRatePaise);
    const colorRatePaise = Number(body.colorRatePaise);
    const maxFileMb = Number(body.maxFileMb);
    const costPerPagePaise = Number(body.costPerPagePaise);

    if (
      !Number.isInteger(bwRatePaise) ||
      bwRatePaise < 50 ||
      bwRatePaise > 50000
    ) {
      return NextResponse.json(
        { error: "B/W rate must be between ₹0.50 and ₹500." },
        { status: 400 }
      );
    }

    if (
      !Number.isInteger(colorRatePaise) ||
      colorRatePaise < 50 ||
      colorRatePaise > 50000
    ) {
      return NextResponse.json(
        { error: "Color rate must be between ₹0.50 and ₹500." },
        { status: 400 }
      );
    }

    if (!Number.isInteger(maxFileMb) || maxFileMb < 1 || maxFileMb > 100) {
      return NextResponse.json(
        { error: "Max file size must be between 1 MB and 100 MB." },
        { status: 400 }
      );
    }

    if (
      !Number.isInteger(costPerPagePaise) ||
      costPerPagePaise < 0 ||
      costPerPagePaise > 50000
    ) {
      return NextResponse.json(
        { error: "Cost per page must be a valid non-negative integer in paise." },
        { status: 400 }
      );
    }

    await getOrInitSettings();
    const db = getDb();
    const [updated] = await db
      .update(settings)
      .set({
        bwRatePaise,
        colorRatePaise,
        maxFileMb,
        costPerPagePaise,
        updatedAt: new Date(),
      })
      .where(eq(settings.id, 1))
      .returning();

    invalidateSettingsCache();

    return NextResponse.json({ settings: updated });
  } catch (err) {
    console.error("Admin settings PUT error:", err);
    return NextResponse.json(
      { error: "Failed to save settings." },
      { status: 500 }
    );
  }
}
