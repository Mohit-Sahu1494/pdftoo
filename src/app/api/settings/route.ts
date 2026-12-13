import { NextResponse } from "next/server";
import { getOrInitSettings } from "@/db/seed";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const cfg = await getOrInitSettings();
    return NextResponse.json({
      bwRatePaise: cfg.bwRatePaise,
      colorRatePaise: cfg.colorRatePaise,
      maxFileMb: cfg.maxFileMb,
    });
  } catch (err) {
    console.error("Failed to fetch settings:", err);
    return NextResponse.json(
      { error: "Unable to load print rates." },
      { status: 500 }
    );
  }
}
