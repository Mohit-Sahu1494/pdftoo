import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, printers } from "@/db";
import { normalizePrinterCapability } from "@/lib/printer-routing";

export const runtime = "nodejs";

interface UpdatePrinterBody {
  name?: unknown;
  capability?: unknown;
  paperSize?: unknown;
  description?: unknown;
  isActive?: unknown;
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = (await request.json()) as UpdatePrinterBody;

    const db = getDb();
    const [existing] = await db
      .select()
      .from(printers)
      .where(eq(printers.id, id))
      .limit(1);

    if (!existing) {
      return NextResponse.json(
        { error: "Printer not found." },
        { status: 404 }
      );
    }

    const name =
      typeof body.name === "string" && body.name.trim()
        ? body.name.trim().slice(0, 120)
        : existing.name;

    const capability =
      typeof body.capability === "string"
        ? normalizePrinterCapability(body.capability)
        : existing.capability;

    const paperSize =
      typeof body.paperSize === "string" && body.paperSize.trim()
        ? body.paperSize.trim().slice(0, 32)
        : existing.paperSize;

    const description =
      typeof body.description === "string"
        ? body.description.trim().slice(0, 400)
        : existing.description;

    const isActive =
      typeof body.isActive === "boolean" ? body.isActive : existing.isActive;

    const [updated] = await db
      .update(printers)
      .set({
        name,
        capability,
        paperSize,
        description,
        isActive,
      })
      .where(eq(printers.id, id))
      .returning();

    return NextResponse.json({ printer: updated });
  } catch (err) {
    console.error("Admin printer PUT error:", err);
    return NextResponse.json(
      { error: "Failed to update printer." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const db = getDb();

    const deleted = await db
      .delete(printers)
      .where(eq(printers.id, id))
      .returning({ id: printers.id });

    if (deleted.length === 0) {
      return NextResponse.json(
        { error: "Printer not found." },
        { status: 404 }
      );
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Admin printer DELETE error:", err);
    return NextResponse.json(
      { error: "Failed to delete printer." },
      { status: 500 }
    );
  }
}
