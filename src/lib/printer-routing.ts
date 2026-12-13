import type { PrinterCapability } from "@/db/schema";

export function normalizePrinterCapability(
  raw: string | null | undefined
): PrinterCapability {
  const cleaned = raw?.trim().toLowerCase();
  if (cleaned === "bw" || cleaned === "color" || cleaned === "both") {
    return cleaned;
  }
  return "both";
}

export function canPrinterHandleOrder(
  capability: PrinterCapability,
  isColorOrder: boolean
): boolean {
  if (capability === "both") return true;
  if (capability === "color") return isColorOrder;
  // capability === "bw": color orders must NEVER go to B/W-only printers
  return !isColorOrder;
}
