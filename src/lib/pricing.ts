export interface PriceInput {
  pages: number;
  copies: number;
  color: boolean;
  bwRatePaise: number;
  colorRatePaise: number;
}

export interface PriceBreakdown {
  pages: number;
  copies: number;
  color: boolean;
  ratePaise: number;
  amountPaise: number;
}

export function calculateOrderPrice(input: PriceInput): PriceBreakdown {
  if (!Number.isInteger(input.pages) || input.pages < 1) {
    throw new Error("Page count must be a positive integer.");
  }
  if (!Number.isInteger(input.copies) || input.copies < 1 || input.copies > 100) {
    throw new Error("Copies must be an integer between 1 and 100.");
  }

  const ratePaise = input.color ? input.colorRatePaise : input.bwRatePaise;
  if (!Number.isInteger(ratePaise) || ratePaise < 0) {
    throw new Error("Configured print rate is invalid.");
  }

  const amountPaise = input.pages * ratePaise * input.copies;
  return {
    pages: input.pages,
    copies: input.copies,
    color: input.color,
    ratePaise,
    amountPaise,
  };
}

export function formatRupees(paise: number): string {
  const rupees = paise / 100;
  if (Number.isInteger(rupees)) {
    return `₹${rupees.toLocaleString("en-IN")}`;
  }
  return `₹${rupees.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}
