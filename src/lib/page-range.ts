export interface ParsedPageRange {
  normalized: string;
  pages: number[];
  count: number;
}

/**
 * Parses a page selection string like "all", "", or "1-3, 5, 8-10"
 * against the total page count of a PDF (1-indexed).
 */
export function parsePageRange(
  input: string | null | undefined,
  totalPdfPages: number
): ParsedPageRange {
  if (!Number.isInteger(totalPdfPages) || totalPdfPages < 1) {
    throw new Error("PDF total page count must be a positive integer.");
  }

  const raw = (input || "").trim();
  if (!raw || raw.toLowerCase() === "all") {
    const pages = Array.from({ length: totalPdfPages }, (_, i) => i + 1);
    return {
      normalized: "all",
      pages,
      count: totalPdfPages,
    };
  }

  const tokens = raw.split(",").map((t) => t.trim());
  if (tokens.some((t) => t.length === 0)) {
    throw new Error(
      `Invalid page range "${raw}". Use numbers or ranges like 1-3, 5.`
    );
  }

  const selected = new Set<number>();

  for (const token of tokens) {
    if (/^\d+$/.test(token)) {
      const page = Number.parseInt(token, 10);
      if (page < 1 || page > totalPdfPages) {
        throw new Error(
          `Page ${page} is out of range (PDF has ${totalPdfPages} pages).`
        );
      }
      selected.add(page);
      continue;
    }

    const match = /^(\d+)\s*-\s*(\d+)$/.exec(token);
    if (!match) {
      throw new Error(
        `Invalid page token "${token}". Use numbers or ranges like 1-3, 5.`
      );
    }

    const start = Number.parseInt(match[1], 10);
    const end = Number.parseInt(match[2], 10);
    if (start < 1 || end > totalPdfPages || start > end) {
      throw new Error(
        `Range "${token}" is invalid for a ${totalPdfPages}-page PDF.`
      );
    }

    for (let p = start; p <= end; p++) {
      selected.add(p);
    }
  }

  if (selected.size === 0) {
    throw new Error("Select at least 1 page to print.");
  }

  const sorted = Array.from(selected).sort((a, b) => a - b);
  return {
    normalized:
      sorted.length === totalPdfPages ? "all" : formatPageRanges(sorted),
    pages: sorted,
    count: sorted.length,
  };
}

export function formatPageRanges(sortedPages: number[]): string {
  if (sortedPages.length === 0) return "";
  const parts: string[] = [];
  let start = sortedPages[0];
  let prev = sortedPages[0];

  for (let i = 1; i < sortedPages.length; i++) {
    const cur = sortedPages[i];
    if (cur === prev + 1) {
      prev = cur;
    } else {
      parts.push(start === prev ? `${start}` : `${start}-${prev}`);
      start = cur;
      prev = cur;
    }
  }
  parts.push(start === prev ? `${start}` : `${start}-${prev}`);
  return parts.join(", ");
}
