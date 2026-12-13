import type { DashboardSummary } from "@/lib/admin-analytics";

export interface AdminOrderFileRow {
  id: string;
  orderId: string;
  originalName: string;
  totalPages?: number;
  pages: number;
  pageRange?: string;
  sortOrder: number;
  status: "pending" | "printed" | "failed";
  errorMessage: string | null;
}

export interface AdminOrderRow {
  id: string;
  pickupCode: string;
  originalName: string;
  pages: number;
  copies: number;
  color: boolean;
  amountPaise: number;
  status:
    | "pending_payment"
    | "paid"
    | "printing"
    | "printed"
    | "failed"
    | "failed_partial";
  assignedPrinterId: string | null;
  targetPrinterId: string | null;
  errorMessage: string | null;
  createdAt: string;
  paidAt: string | null;
  printedAt: string | null;
  files: AdminOrderFileRow[];
}

export interface AdminPrinterRow {
  id: string;
  name: string;
  capability: "bw" | "color" | "both";
  lastSeenAt: string;
}

export type AdminDashboardData = {
  summary: DashboardSummary;
  orders: AdminOrderRow[];
  printers: AdminPrinterRow[];
};
