"use strict";

const { PDFDocument, StandardFonts, rgb } = require("pdf-lib");

/**
 * Generates an A4 black-and-white batch separator PDF page with pickup code,
 * file count, and total page count before each order batch prints.
 */
async function generateSeparatorPdfBuffer({
  pickupCode,
  fileCount,
  totalPages,
  pendingFileCount,
  copies,
  color,
  printerName,
  isRetry,
}) {
  const doc = await PDFDocument.create();
  const page = doc.addPage([595.28, 841.89]); // A4 portrait
  const fontBold = await doc.embedFont(StandardFonts.HelveticaBold);
  const fontRegular = await doc.embedFont(StandardFonts.Helvetica);

  const black = rgb(0.07, 0.07, 0.07);
  const muted = rgb(0.35, 0.35, 0.35);
  const lightBorder = rgb(0.82, 0.82, 0.82);

  // Top frame
  page.drawRectangle({
    x: 48,
    y: 48,
    width: 499.28,
    height: 745.89,
    borderColor: lightBorder,
    borderWidth: 1.5,
  });

  page.drawText("PRINTKARO · BATCH SEPARATOR", {
    x: 78,
    y: 740,
    size: 12,
    font: fontBold,
    color: muted,
  });

  if (isRetry) {
    page.drawText("RETRY BATCH (PENDING FILES ONLY)", {
      x: 78,
      y: 716,
      size: 11,
      font: fontBold,
      color: black,
    });
  }

  // Giant pickup code box
  page.drawRectangle({
    x: 78,
    y: 520,
    width: 439.28,
    height: 165,
    color: black,
  });

  page.drawText("PICKUP CODE", {
    x: 108,
    y: 646,
    size: 12,
    font: fontRegular,
    color: rgb(0.75, 0.75, 0.75),
  });

  page.drawText(String(pickupCode || "PK-0000"), {
    x: 108,
    y: 562,
    size: 64,
    font: fontBold,
    color: rgb(0.96, 0.96, 0.94),
  });

  // Batch summary rows
  const rows = [
    ["Files in order", String(fileCount)],
    [
      "Files in this batch",
      String(pendingFileCount != null ? pendingFileCount : fileCount),
    ],
    ["Total pages", String(totalPages)],
    ["Copies per file", String(copies || 1)],
    ["Print mode", color ? "Color" : "Black & White"],
    ["Printer", String(printerName || "Default Printer")],
  ];

  let y = 460;
  for (const [label, value] of rows) {
    page.drawText(label, {
      x: 78,
      y,
      size: 14,
      font: fontRegular,
      color: muted,
    });
    page.drawText(value, {
      x: 280,
      y,
      size: 15,
      font: fontBold,
      color: black,
    });
    page.drawLine({
      start: { x: 78, y: y - 14 },
      end: { x: 517.28, y: y - 14 },
      thickness: 0.75,
      color: lightBorder,
    });
    y -= 42;
  }

  const timestamp = new Intl.DateTimeFormat("en-IN", {
    timeZone: "Asia/Kolkata",
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date());

  page.drawText(`Printed at ${timestamp} IST`, {
    x: 78,
    y: 86,
    size: 11,
    font: fontRegular,
    color: muted,
  });

  const bytes = await doc.save();
  return Buffer.from(bytes);
}

module.exports = { generateSeparatorPdfBuffer };
