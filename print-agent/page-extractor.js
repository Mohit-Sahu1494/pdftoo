"use strict";

const fs = require("node:fs/promises");
const { PDFDocument } = require("pdf-lib");

function parsePageNumbers(pageRange, totalPages) {
  const raw = (pageRange || "").trim();
  if (!raw || raw.toLowerCase() === "all") {
    return null;
  }

  const selected = new Set();
  const tokens = raw.split(",").map((t) => t.trim());
  for (const token of tokens) {
    if (!token) continue;
    if (/^\d+$/.test(token)) {
      const p = Number.parseInt(token, 10);
      if (p >= 1 && p <= totalPages) selected.add(p);
      continue;
    }
    const m = /^(\d+)\s*-\s*(\d+)$/.exec(token);
    if (m) {
      const start = Math.max(1, Number.parseInt(m[1], 10));
      const end = Math.min(totalPages, Number.parseInt(m[2], 10));
      for (let p = start; p <= end; p++) {
        selected.add(p);
      }
    }
  }

  const sorted = Array.from(selected).sort((a, b) => a - b);
  if (sorted.length === 0 || sorted.length === totalPages) {
    return null;
  }
  return sorted;
}

/**
 * If pageRange selects a subset of pages (e.g. "1-3, 5"), creates a new PDF
 * containing only those pages so every printer prints the exact user selection.
 */
async function preparePrintablePdf(sourcePath, pageRange, outputPath) {
  const raw = (pageRange || "").trim();
  if (!raw || raw.toLowerCase() === "all") {
    return sourcePath;
  }

  const bytes = await fs.readFile(sourcePath);
  const srcDoc = await PDFDocument.load(bytes);
  const totalPages = srcDoc.getPageCount();
  const selectedPages = parsePageNumbers(raw, totalPages);

  if (!selectedPages) {
    return sourcePath;
  }

  const outDoc = await PDFDocument.create();
  const zeroBasedIndices = selectedPages.map((p) => p - 1);
  const copied = await outDoc.copyPages(srcDoc, zeroBasedIndices);
  for (const page of copied) {
    outDoc.addPage(page);
  }

  const outBytes = await outDoc.save();
  await fs.writeFile(outputPath, outBytes);
  return outputPath;
}

module.exports = { preparePrintablePdf, parsePageNumbers };
