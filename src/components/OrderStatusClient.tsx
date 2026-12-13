"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { load } from "@cashfreepayments/cashfree-js";
import {
  CheckCircle2,
  Clock,
  Printer,
  AlertTriangle,
  FileText,
  ArrowLeft,
  RefreshCw,
  RotateCcw,
} from "lucide-react";
import { formatRupees } from "@/lib/pricing";
import { formatIstDateTime } from "@/lib/timezone";

export interface PublicOrderFile {
  id: string;
  originalName: string;
  totalPages?: number;
  pages: number;
  pageRange?: string;
  sortOrder: number;
  status: "pending" | "printed" | "failed";
  errorMessage: string | null;
  printedAt: string | null;
}

export interface PublicOrder {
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
  paymentStatus?: string;
  paymentSessionId?: string | null;
  cashfreeMode?: "sandbox" | "production";
  queuePosition?: number | null;
  assignedPrinterId?: string | null;
  errorMessage: string | null;
  createdAt: string;
  paidAt: string | null;
  printedAt: string | null;
  files?: PublicOrderFile[];
}

const STATUS_META: Record<
  PublicOrder["status"],
  { label: string; subtitle: string; step: number }
> = {
  pending_payment: {
    label: "Confirming payment",
    subtitle:
      "Waiting for Cashfree webhook confirmation. If you didn't finish checkout, tap Resume Payment below.",
    step: 1,
  },
  paid: {
    label: "Payment confirmed · Queued",
    subtitle: "Your PDF batch is in the print queue and will start automatically.",
    step: 2,
  },
  printing: {
    label: "Printing now",
    subtitle: "Your documents are currently printing consecutively at the shop.",
    step: 3,
  },
  printed: {
    label: "Ready for pickup",
    subtitle: "All files printed! Show your pickup code at the counter.",
    step: 4,
  },
  failed: {
    label: "Print issue",
    subtitle:
      "The shop printer reported an error. Counter staff have been alerted.",
    step: 3,
  },
  failed_partial: {
    label: "Partially printed · Staff alerted",
    subtitle:
      "Some files finished printing, while remaining files paused due to a printer error. Counter staff will finish the rest.",
    step: 3,
  },
};

export function OrderStatusClient({
  initialOrder,
}: {
  initialOrder: PublicOrder;
}) {
  const [order, setOrder] = useState<PublicOrder>(initialOrder);
  const [refreshing, setRefreshing] = useState(false);
  const [resuming, setResuming] = useState(false);
  const [resumeError, setResumeError] = useState<string | null>(null);

  const isTerminal =
    order.status === "printed" ||
    order.status === "failed" ||
    order.status === "failed_partial";

  useEffect(() => {
    if (order.status !== "pending_payment") {
      try {
        sessionStorage.removeItem("pk_pending_order_v1");
        sessionStorage.removeItem("pk_upload_draft_v2");
      } catch {
        // Ignore storage issues
      }
    }
  }, [order.status]);

  useEffect(() => {
    if (isTerminal) return;

    const timer = setInterval(async () => {
      try {
        const res = await fetch(`/api/orders/${order.id}`, {
          cache: "no-store",
        });
        if (res.ok) {
          const data = await res.json();
          if (data.order) {
            setOrder(data.order);
          }
        }
      } catch {
        // Ignore transient polling failures
      }
    }, 2000);

    return () => clearInterval(timer);
  }, [order.id, isTerminal]);

  const manualRefresh = async () => {
    setRefreshing(true);
    try {
      const res = await fetch(`/api/orders/${order.id}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        if (data.order) {
          setOrder(data.order);
        }
      }
    } finally {
      setRefreshing(false);
    }
  };

  const handleResumePayment = async () => {
    if (!order.paymentSessionId) return;
    setResumeError(null);
    setResuming(true);
    try {
      const sdk = await load({
        mode: order.cashfreeMode === "production" ? "production" : "sandbox",
      });
      const result = await sdk.checkout({
        paymentSessionId: order.paymentSessionId,
        redirectTarget: "_modal",
      });
      if (result?.error) {
        setResumeError(result.error.message || "Payment was not completed.");
      }
      await manualRefresh();
    } catch {
      setResumeError("Could not reopen Cashfree checkout.");
    } finally {
      setResuming(false);
    }
  };

  const meta = STATUS_META[order.status];
  const steps = ["Payment", "Queued", "Printing", "Printed"];
  const files = order.files || [];

  return (
    <div className="mx-auto w-full max-w-xl">
      <div className="rounded-[28px] paper-card p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="inline-flex items-center gap-2 rounded-full border border-black/[0.08] bg-[#f4f3ef] px-3 py-1 text-xs font-medium text-[#111111]">
            {order.status === "printed" ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : order.status === "failed" || order.status === "failed_partial" ? (
              <AlertTriangle className="h-3.5 w-3.5" />
            ) : order.status === "printing" ? (
              <Printer className="h-3.5 w-3.5 animate-pulse" />
            ) : (
              <Clock className="h-3.5 w-3.5" />
            )}
            {meta.label}
            {order.status === "paid" && order.queuePosition
              ? ` · #${order.queuePosition} in queue`
              : ""}
          </span>

          <button
            type="button"
            onClick={manualRefresh}
            className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.08] bg-white px-3 py-1 text-xs text-[#555555] hover:text-[#111111] transition"
          >
            <RefreshCw
              className={`h-3 w-3 ${refreshing ? "animate-spin" : ""}`}
            />
            Refresh
          </button>
        </div>

        {/* Pickup code centerpiece */}
        <div className="mt-6 rounded-[22px] bg-[#111111] text-[#f4f3ef] p-6 text-center">
          <p className="text-[11px] uppercase tracking-[0.2em] text-[#f4f3ef]/70">
            Pickup Code
          </p>
          <p className="mt-2 font-serif text-5xl sm:text-6xl tracking-wider">
            {order.pickupCode}
          </p>
          <p className="mt-2 text-xs text-[#f4f3ef]/75">{meta.subtitle}</p>
        </div>

        {order.status === "pending_payment" && order.paymentSessionId && (
          <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-black/15 bg-[#f4f3ef] px-4 py-3 text-xs">
            <span className="text-[#555555]">
              {order.paymentStatus === "failed"
                ? order.errorMessage ||
                  "Last payment attempt failed. Retry safely below."
                : "Refreshed or closed checkout early?"}
            </span>
            <button
              type="button"
              onClick={() => void handleResumePayment()}
              disabled={resuming}
              className="inline-flex items-center justify-center gap-1.5 rounded-full bg-[#111111] px-4 py-1.5 text-xs font-medium text-[#f4f3ef] hover:bg-black/85 disabled:opacity-50 transition"
            >
              <RotateCcw className="h-3 w-3" />
              {resuming
                ? "Opening..."
                : order.paymentStatus === "failed"
                  ? "Retry Payment"
                  : "Resume Payment"}
            </button>
          </div>
        )}

        {resumeError && (
          <p className="mt-2 text-xs text-[#111111]">{resumeError}</p>
        )}

        {/* Progress stepper */}
        <div className="mt-6 grid grid-cols-4 gap-2">
          {steps.map((label, idx) => {
            const stepNum = idx + 1;
            const failed =
              order.status === "failed" || order.status === "failed_partial";
            const active = !failed && meta.step >= stepNum;
            const current = !failed && meta.step === stepNum;
            return (
              <div key={label} className="text-center">
                <div
                  className={`h-1.5 w-full rounded-full transition ${
                    active ? "bg-[#111111]" : "bg-black/10"
                  } ${current && !isTerminal ? "animate-pulse" : ""}`}
                />
                <p
                  className={`mt-2 text-[11px] font-medium ${
                    active ? "text-[#111111]" : "text-[#555555]"
                  }`}
                >
                  {label}
                </p>
              </div>
            );
          })}
        </div>

        {(order.status === "failed" || order.status === "failed_partial") &&
          order.errorMessage && (
            <div className="mt-5 rounded-2xl border border-black/15 bg-[#f4f3ef] p-4 text-xs text-[#111111]">
              <p className="font-semibold">Error details</p>
              <p className="mt-1 text-[#555555]">{order.errorMessage}</p>
            </div>
          )}

        {/* Order breakdown & per-file status */}
        <div className="mt-6 rounded-[22px] border border-black/[0.08] bg-[#f4f3ef]/60 p-4 space-y-3 text-sm">
          <div className="flex items-center justify-between text-xs pb-2 border-b border-black/[0.08]">
            <span className="font-medium text-[#111111]">
              {files.length > 0 ? `${files.length} PDF file(s)` : order.originalName}
            </span>
            <span className="text-[#555555]">
              {order.pages} total {order.pages === 1 ? "page" : "pages"} ·{" "}
              {order.copies} {order.copies === 1 ? "copy" : "copies"} ·{" "}
              {order.color ? "Color" : "B/W"}
            </span>
          </div>

          {files.length > 0 && (
            <div className="space-y-2 pb-2 border-b border-black/[0.08]">
              {files.map((f, idx) => (
                <div
                  key={f.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white/85 border border-black/[0.06] px-3 py-2 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0 flex-1">
                    <FileText className="h-3.5 w-3.5 shrink-0 text-[#555555]" />
                    <div className="min-w-0">
                      <p className="truncate font-medium text-[#111111]">
                        {idx + 1}. {f.originalName}
                      </p>
                      <p className="text-[11px] text-[#555555]">
                        {f.pageRange && f.pageRange !== "all"
                          ? `${f.pages}/${f.totalPages || f.pages}p · pages ${f.pageRange}`
                          : `${f.pages} ${f.pages === 1 ? "page" : "pages"}`}
                      </p>
                    </div>
                  </div>
                  <span
                    className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium border ${
                      f.status === "printed"
                        ? "bg-[#111111] text-[#f4f3ef] border-[#111111]"
                        : f.status === "failed"
                          ? "bg-[#f4f3ef] text-[#111111] border-black/30 font-semibold"
                          : "bg-white text-[#555555] border-black/10"
                    }`}
                  >
                    {f.status}
                  </span>
                </div>
              ))}
            </div>
          )}

          <div className="flex items-center justify-between text-xs">
            <span className="text-[#555555]">Total Amount</span>
            <span className="font-semibold text-[#111111] text-sm">
              {formatRupees(order.amountPaise)}
            </span>
          </div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#555555]">Ordered</span>
            <span className="text-[#111111]">
              {formatIstDateTime(order.createdAt)} IST
            </span>
          </div>
          {order.printedAt && (
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#555555]">Printed</span>
              <span className="text-[#111111]">
                {formatIstDateTime(order.printedAt)} IST
              </span>
            </div>
          )}
        </div>

        <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full border border-black/[0.1] bg-white px-5 py-2.5 text-xs font-medium text-[#111111] hover:bg-[#f4f3ef] transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Print another PDF
          </Link>
          <span className="text-[11px] text-[#555555]">
            PDFs deleted automatically after printing
          </span>
        </div>
      </div>
    </div>
  );
}
