import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { PDFDocument } from "pdf-lib";
import { getOrInitSettings } from "@/db/seed";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";
import { uploadPrivatePdf } from "@/lib/storage";

export const runtime = "nodejs";

function isPdfHeader(buffer: Buffer): boolean {
  if (buffer.length < 5) return false;
  return buffer.subarray(0, 1024).indexOf("%PDF-") !== -1;
}

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request.headers);
    const rl = checkRateLimit(`upload:${ip}`, 300, 10 * 60 * 1000);

    if (!rl.allowed) {
      return NextResponse.json(
        { error: "Too many uploads. Please wait a few minutes and try again." },
        { status: 429 }
      );
    }

    const cfg = await getOrInitSettings();
    const maxBytes = cfg.maxFileMb * 1024 * 1024;

    const formData = await request.formData();
    const file = formData.get("file");

    if (!file || !(file instanceof File)) {
      return NextResponse.json(
        { error: "Please upload a PDF file." },
        { status: 400 }
      );
    }

    const fileName = file.name || "document.pdf";

    const isPdfMime =
      file.type === "application/pdf" ||
      fileName.toLowerCase().endsWith(".pdf");

    if (!isPdfMime) {
      return NextResponse.json(
        { error: "Only PDF files are accepted." },
        { status: 400 }
      );
    }

    if (file.size <= 0) {
      return NextResponse.json(
        { error: "Uploaded file is empty." },
        { status: 400 }
      );
    }

    if (file.size > maxBytes) {
      return NextResponse.json(
        { error: `File exceeds the ${cfg.maxFileMb} MB size limit.` },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);

    if (!isPdfHeader(buffer)) {
      return NextResponse.json(
        { error: "Invalid PDF file signature." },
        { status: 400 }
      );
    }

    let pages = 0;

    try {
      const pdfDoc = await PDFDocument.load(buffer, {
        ignoreEncryption: false,
      });

      pages = pdfDoc.getPageCount();
    } catch {
      return NextResponse.json(
        {
          error:
            "Could not read PDF pages. Ensure the file is a valid, unencrypted PDF.",
        },
        { status: 400 }
      );
    }

    if (pages < 1) {
      return NextResponse.json(
        { error: "PDF must contain at least 1 page." },
        { status: 400 }
      );
    }

    const fileKey = `uploads/${Date.now()}-${randomUUID()}.pdf`;

    await uploadPrivatePdf(fileKey, buffer);

    return NextResponse.json({
      fileKey,
      originalName: fileName.slice(0, 180),
      pages,
      sizeBytes: file.size,
      bwRatePaise: cfg.bwRatePaise,
      colorRatePaise: cfg.colorRatePaise,
      maxFileMb: cfg.maxFileMb,
    });

  } catch (err) {
    console.error("PDF upload failed:", err);
    const message =
      err instanceof Error && err.message.includes("Cloudinary")
        ? err.message
        : "Upload failed. Please try again.";

    return NextResponse.json({ error: message }, { status: 500 });
  }
}
