"use client";

import React, { useState } from "react";
import {
  Search,
  RefreshCw,
  RotateCcw,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";
import { formatRupees } from "@/lib/pricing";
import { canPrinterHandleOrder } from "@/lib/printer-routing";
import { formatIstDateTime } from "@/lib/timezone";
import type { AdminOrderRow, AdminPrinterRow } from "./types";

const STATUS_BADGE: Record<
  AdminOrderRow["status"],
  { label: string; className: string }
> = {
  pending_payment: {
    label: "Pending",
    className: "border-black/10 bg-[#f4f3ef] text-[#555555]",
  },
  paid: {
    label: "Queued",
    className: "border-black/15 bg-white text-[#111111]",
  },
  printing: {
    label: "Printing",
    className: "border-[#111111] bg-white text-[#111111] font-semibold",
  },
  printed: {
    label: "Printed",
    className: "border-[#111111] bg-[#111111] text-[#f4f3ef]",
  },
  failed: {
    label: "Failed",
    className: "border-black/35 bg-[#f4f3ef] text-[#111111] font-semibold",
  },
  failed_partial: {
    label: "Partial fail",
    className: "border-[#111111] bg-[#f4f3ef] text-[#111111] font-semibold",
  },
};

export function RecentOrdersSection({
  orders,
  printers,
  range,
  statusFilter,
  search,
  loading,
  actionError,
  retryingId,
  onRangeChange,
  onStatusChange,
  onSearchChange,
  onRefresh,
  onRetry,
}: {
  orders: AdminOrderRow[];
  printers: AdminPrinterRow[];
  range: "today" | "7d" | "all";
  statusFilter: string;
  search: string;
  loading: boolean;
  actionError: string | null;
  retryingId: string | null;
  onRangeChange: (range: "today" | "7d" | "all") => void;
  onStatusChange: (status: string) => void;
  onSearchChange: (search: string) => void;
  onRefresh: () => void;
  onRetry: (orderId: string, targetPrinterId: string | null) => void;
}) {
  const [expandedOrders, setExpandedOrders] = useState<Record<string, boolean>>(
    {}
  );
  const [retryTargets, setRetryTargets] = useState<Record<string, string>>({});
  const [page, setPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(10);

  const totalOrders = orders.length;
  const totalPages = Math.max(1, Math.ceil(totalOrders / rowsPerPage));
  const safePage = Math.min(page, totalPages);
  const startIdx = (safePage - 1) * rowsPerPage;
  const pagedOrders = orders.slice(startIdx, startIdx + rowsPerPage);

  const toggleExpand = (orderId: string) => {
    setExpandedOrders((prev) => ({ ...prev, [orderId]: !prev[orderId] }));
  };

  return (
    <section
      id="orders"
      className="rounded-[24px] paper-card p-5 sm:p-7 space-y-5"
    >
      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h2 className="font-serif text-2xl sm:text-3xl text-[#111111]">
            Recent <span className="italic">orders.</span>
          </h2>
          <p className="text-xs text-[#555555]">
            Click any document to inspect selected pages and per-file batch
            status
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-full bg-[#f4f3ef] p-1 border border-black/[0.06]">
            {(
              [
                { id: "today", label: "Today" },
                { id: "7d", label: "7 Days" },
                { id: "all", label: "All" },
              ] as const
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setPage(1);
                  onRangeChange(item.id);
                }}
                className={`rounded-full px-3.5 py-1 text-xs font-medium transition ${
                  range === item.id
                    ? "bg-[#111111] text-[#f4f3ef]"
                    : "text-[#555555] hover:text-[#111111]"
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <select
            value={statusFilter}
            onChange={(e) => {
              setPage(1);
              onStatusChange(e.target.value);
            }}
            aria-label="Filter by status"
            className="rounded-full border border-black/[0.1] bg-[#f4f3ef]/75 px-3.5 py-1.5 text-xs font-medium text-[#111111] focus:outline-none focus:border-[#111111]"
          >
            <option value="all">All statuses</option>
            <option value="needs_attention">Failed / Partial</option>
            <option value="paid">Queued</option>
            <option value="printing">Printing</option>
            <option value="printed">Printed</option>
            <option value="pending_payment">Pending payment</option>
          </select>

          <div className="relative flex-1 sm:flex-initial">
            <Search className="h-3.5 w-3.5 text-[#555555] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setPage(1);
                onSearchChange(e.target.value);
              }}
              placeholder="Pickup code..."
              className="w-full sm:w-44 rounded-full border border-black/[0.1] bg-[#f4f3ef]/75 pl-9 pr-3.5 py-1.5 text-xs text-[#111111] placeholder:text-[#555555]/70 focus:bg-white focus:border-[#111111] focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={onRefresh}
            aria-label="Refresh orders"
            className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.1] bg-white px-3.5 py-1.5 text-xs font-medium text-[#111111] hover:bg-[#f4f3ef] transition"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
            />
            <span className="hidden sm:inline">Refresh</span>
          </button>
        </div>
      </div>

      {actionError && (
        <div className="rounded-2xl border border-black/15 bg-[#f4f3ef] px-4 py-2.5 text-xs text-[#111111]">
          {actionError}
        </div>
      )}

      {pagedOrders.length === 0 ? (
        <p className="py-12 text-center text-sm text-[#555555]">
          No print orders match the current filters.
        </p>
      ) : (
        <>
          {/* Mobile Cards (< sm) */}
          <div className="space-y-3 sm:hidden">
            {pagedOrders.map((order) => {
              const badge = STATUS_BADGE[order.status];
              const files = order.files || [];
              const canRetry =
                order.status === "failed" || order.status === "failed_partial";
              const compatiblePrinters = printers.filter((p) =>
                canPrinterHandleOrder(p.capability, order.color)
              );
              const expanded = Boolean(expandedOrders[order.id]);

              return (
                <div
                  key={order.id}
                  className="rounded-2xl border border-black/[0.08] bg-[#f4f3ef]/50 p-3.5 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-sm font-semibold text-[#111111]">
                      {order.pickupCode}
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${badge.className}`}
                    >
                      {badge.label}
                    </span>
                  </div>

                  <div>
                    <button
                      type="button"
                      onClick={() => toggleExpand(order.id)}
                      className="flex items-center justify-between gap-2 w-full text-left"
                    >
                      <span className="truncate text-xs font-medium text-[#111111]">
                        {order.originalName}
                      </span>
                      {files.length > 0 && (
                        <span className="text-[#555555] shrink-0">
                          {expanded ? (
                            <ChevronUp className="h-3.5 w-3.5" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" />
                          )}
                        </span>
                      )}
                    </button>
                    <p className="mt-0.5 text-[11px] text-[#555555]">
                      {order.pages}p × {order.copies} ·{" "}
                      {order.color ? "Color" : "B/W"} ·{" "}
                      <strong className="text-[#111111]">
                        {formatRupees(order.amountPaise)}
                      </strong>{" "}
                      · {formatIstDateTime(order.createdAt)}
                    </p>
                  </div>

                  {expanded && files.length > 0 && (
                    <div className="space-y-1.5 pt-1">
                      {files.map((f, idx) => (
                        <div
                          key={f.id}
                          className="flex items-center justify-between gap-2 rounded-xl bg-white px-2.5 py-1.5 text-[11px]"
                        >
                          <span className="truncate text-[#111111]">
                            {idx + 1}. {f.originalName} (
                            {f.pageRange && f.pageRange !== "all"
                              ? `${f.pages}p: ${f.pageRange}`
                              : `${f.pages}p`}
                            )
                          </span>
                          <span className="shrink-0 font-medium text-[#555555]">
                            {f.status}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  {canRetry && (
                    <div className="flex flex-wrap items-center gap-2 pt-1">
                      {compatiblePrinters.length > 0 && (
                        <select
                          aria-label="Target printer"
                          value={retryTargets[order.id] || ""}
                          onChange={(e) =>
                            setRetryTargets((prev) => ({
                              ...prev,
                              [order.id]: e.target.value,
                            }))
                          }
                          className="flex-1 rounded-full border border-black/15 bg-white px-3 py-1.5 text-[11px]"
                        >
                          <option value="">Any matching printer</option>
                          {compatiblePrinters.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name || p.id} ({p.capability})
                            </option>
                          ))}
                        </select>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          onRetry(order.id, retryTargets[order.id] || null)
                        }
                        disabled={retryingId === order.id}
                        className="inline-flex items-center gap-1 rounded-full bg-[#111111] px-3.5 py-1.5 text-[11px] font-medium text-[#f4f3ef]"
                      >
                        <RotateCcw className="h-3 w-3" />
                        {retryingId === order.id ? "Queuing..." : "Retry"}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Desktop & Tablet Responsive Table (sm+) */}
          <div className="hidden sm:block overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-black/[0.08] text-[11px] uppercase tracking-[0.1em] text-[#555555]">
                  <th className="py-3 pr-3 font-medium">Time</th>
                  <th className="py-3 px-3 font-medium">Pickup Code</th>
                  <th className="py-3 px-3 font-medium">Document</th>
                  <th className="py-3 px-3 font-medium">Specifications</th>
                  <th className="py-3 px-3 font-medium text-right">Amount</th>
                  <th className="py-3 px-3 font-medium">Status</th>
                  <th className="py-3 pl-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-black/[0.06] text-sm">
                {pagedOrders.map((order) => {
                  const badge = STATUS_BADGE[order.status];
                  const files = order.files || [];
                  const printedFiles = files.filter(
                    (f) => f.status === "printed"
                  ).length;
                  const canRetry =
                    order.status === "failed" ||
                    order.status === "failed_partial";
                  const compatiblePrinters = printers.filter((p) =>
                    canPrinterHandleOrder(p.capability, order.color)
                  );
                  const expanded = Boolean(expandedOrders[order.id]);

                  return (
                    <React.Fragment key={order.id}>
                      <tr className="hover:bg-[#f4f3ef]/50 transition">
                        <td className="py-3.5 pr-3 whitespace-nowrap text-xs text-[#555555]">
                          {formatIstDateTime(order.createdAt)}
                        </td>
                        <td className="py-3.5 px-3 whitespace-nowrap font-mono text-xs font-semibold text-[#111111]">
                          {order.pickupCode}
                        </td>
                        <td className="py-3.5 px-3 max-w-[240px]">
                          <button
                            type="button"
                            onClick={() => toggleExpand(order.id)}
                            className="flex items-center gap-1.5 text-left w-full group"
                          >
                            <span className="truncate font-medium text-[#111111] group-hover:underline">
                              {order.originalName}
                            </span>
                            {files.length > 0 && (
                              <span className="shrink-0 text-[#555555]">
                                {expanded ? (
                                  <ChevronUp className="h-3.5 w-3.5" />
                                ) : (
                                  <ChevronDown className="h-3.5 w-3.5" />
                                )}
                              </span>
                            )}
                          </button>
                          {files.length > 1 && (
                            <p className="text-[11px] text-[#555555]">
                              {printedFiles}/{files.length} files printed
                            </p>
                          )}
                        </td>
                        <td className="py-3.5 px-3 whitespace-nowrap text-xs text-[#555555]">
                          {order.pages}p × {order.copies} ·{" "}
                          {order.color ? "Color" : "B/W"}
                        </td>
                        <td className="py-3.5 px-3 text-right whitespace-nowrap font-medium tabular-nums">
                          {formatRupees(order.amountPaise)}
                        </td>
                        <td className="py-3.5 px-3 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-medium ${badge.className}`}
                          >
                            {badge.label}
                          </span>
                        </td>
                        <td className="py-3.5 pl-3 text-right whitespace-nowrap">
                          {canRetry ? (
                            <div className="inline-flex items-center gap-1.5 justify-end">
                              {compatiblePrinters.length > 0 && (
                                <select
                                  aria-label="Target printer"
                                  value={retryTargets[order.id] || ""}
                                  onChange={(e) =>
                                    setRetryTargets((prev) => ({
                                      ...prev,
                                      [order.id]: e.target.value,
                                    }))
                                  }
                                  className="rounded-full border border-black/15 bg-white px-2.5 py-1 text-[11px]"
                                >
                                  <option value="">Any</option>
                                  {compatiblePrinters.map((p) => (
                                    <option key={p.id} value={p.id}>
                                      {p.name || p.id}
                                    </option>
                                  ))}
                                </select>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  onRetry(
                                    order.id,
                                    retryTargets[order.id] || null
                                  )
                                }
                                disabled={retryingId === order.id}
                                className="inline-flex items-center gap-1 rounded-full bg-[#111111] px-3 py-1 text-[11px] font-medium text-[#f4f3ef] hover:bg-black/85 disabled:opacity-50 transition"
                              >
                                <RotateCcw className="h-3 w-3" />
                                {retryingId === order.id ? "..." : "Retry"}
                              </button>
                            </div>
                          ) : (
                            <span className="text-xs text-[#555555]">
                              {order.assignedPrinterId || "—"}
                            </span>
                          )}
                        </td>
                      </tr>

                      {expanded && files.length > 0 && (
                        <tr className="bg-[#f4f3ef]/45">
                          <td colSpan={7} className="px-4 py-3">
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                              {files.map((f, idx) => (
                                <div
                                  key={f.id}
                                  className="flex items-center justify-between gap-2 rounded-xl border border-black/[0.08] bg-white px-3 py-2 text-xs"
                                >
                                  <div className="min-w-0">
                                    <p className="truncate font-medium text-[#111111]">
                                      {idx + 1}. {f.originalName}
                                    </p>
                                    <p className="text-[11px] text-[#555555]">
                                      {f.pageRange && f.pageRange !== "all"
                                        ? `${f.pages}/${
                                            f.totalPages || f.pages
                                          }p · pages ${f.pageRange}`
                                        : `${f.pages} pages`}
                                      {f.errorMessage
                                        ? ` · ${f.errorMessage}`
                                        : ""}
                                    </p>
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
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}

      {/* Pagination & Rows-per-page Footer */}
      <div className="pt-4 border-t border-black/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#555555]">
        <div className="flex items-center gap-3">
          <span>
            Showing{" "}
            <strong className="text-[#111111]">
              {totalOrders === 0 ? 0 : startIdx + 1}–
              {Math.min(startIdx + rowsPerPage, totalOrders)}
            </strong>{" "}
            of <strong className="text-[#111111]">{totalOrders}</strong> orders
          </span>

          <label className="inline-flex items-center gap-1.5">
            <span>Rows:</span>
            <select
              value={rowsPerPage}
              onChange={(e) => {
                setRowsPerPage(Number.parseInt(e.target.value, 10));
                setPage(1);
              }}
              aria-label="Rows per page"
              className="rounded-full border border-black/[0.1] bg-[#f4f3ef] px-2.5 py-1 text-xs font-medium text-[#111111] focus:outline-none"
            >
              <option value={10}>10</option>
              <option value={25}>25</option>
              <option value={50}>50</option>
            </select>
          </label>
        </div>

        <div className="flex items-center gap-2 self-end sm:self-auto">
          <button
            type="button"
            disabled={safePage <= 1}
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            className="inline-flex items-center gap-1 rounded-full border border-black/[0.08] bg-white px-3 py-1.5 text-xs font-medium text-[#111111] disabled:opacity-40 hover:bg-[#f4f3ef] transition"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Prev
          </button>
          <span className="px-2 font-medium text-[#111111]">
            Page {safePage} of {totalPages}
          </span>
          <button
            type="button"
            disabled={safePage >= totalPages}
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            className="inline-flex items-center gap-1 rounded-full border border-black/[0.08] bg-white px-3 py-1.5 text-xs font-medium text-[#111111] disabled:opacity-40 hover:bg-[#f4f3ef] transition"
          >
            Next
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </section>
  );
}
