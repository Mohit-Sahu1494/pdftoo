import { NextResponse } from "next/server";
import { readLocalPrivatePdf, verifyLocalFileQuery } from "@/lib/storage";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const key = searchParams.get("key") || "";
    const expStr = searchParams.get("exp") || "";
    const sig = searchParams.get("sig") || "";

    const exp = Number.parseInt(expStr, 10);
    if (!key || !sig || !verifyLocalFileQuery(key, exp, sig)) {
      return NextResponse.json(
        { error: "Invalid or expired download URL." },
        { status: 403 }
      );
    }

    const bytes = await readLocalPrivatePdf(key);
    return new NextResponse(new Uint8Array(bytes), {
      status: 200,
      headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": 'inline; filename="print-job.pdf"',
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("Local signed file error:", err);
    return NextResponse.json({ error: "File not found." }, { status: 404 });
  }
}
