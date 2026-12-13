import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { getDb, orderFiles } from "@/db";
import { verifyAgentKey } from "@/lib/agent-auth";
import { deletePrivatePdf } from "@/lib/storage";

export const runtime = "nodejs";

interface FileResultBody {
  orderId?: unknown;
  fileId?: unknown;
  success?: unknown;
  errorMessage?: unknown;
}

export async function POST(request: Request) {
  if (!verifyAgentKey(request.headers)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = (await request.json()) as FileResultBody;
    if (
      typeof body.orderId !== "string" ||
      !body.orderId ||
      typeof body.fileId !== "string" ||
      !body.fileId
    ) {
      return NextResponse.json(
        { error: "Missing orderId or fileId." },
        { status: 400 }
      );
    }

    const success = Boolean(body.success);
    const db = getDb();

    const [existing] = await db
      .select()
      .from(orderFiles)
      .where(
        and(eq(orderFiles.id, body.fileId), eq(orderFiles.orderId, body.orderId))
      )
      .limit(1);

    if (!existing) {
      return NextResponse.json(
        { error: "Order file not found." },
        { status: 404 }
      );
    }

    if (success) {
      if (existing.fileKey) {
        try {
          await deletePrivatePdf(existing.fileKey);
        } catch (err) {
          console.error(
            `Failed to delete PDF for order_file ${existing.id}:`,
            err
          );
        }
      }

      await db
        .update(orderFiles)
        .set({
          status: "printed",
          printedAt: new Date(),
          errorMessage: null,
          fileKey: "",
        })
        .where(eq(orderFiles.id, existing.id));

      return NextResponse.json({ ok: true, status: "printed" });
    }

    const errorMessage =
      typeof body.errorMessage === "string" && body.errorMessage.trim()
        ? body.errorMessage.trim().slice(0, 500)
        : "Failed to print this PDF.";

    await db
      .update(orderFiles)
      .set({
        status: "failed",
        errorMessage,
      })
      .where(eq(orderFiles.id, existing.id));

    return NextResponse.json({ ok: true, status: "failed" });
  } catch (err) {
    console.error("Agent file-result error:", err);
    return NextResponse.json(
      { error: "Failed to record file result." },
      { status: 500 }
    );
  }
}
