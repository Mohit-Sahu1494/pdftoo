"use client";

import { RefreshCw, AlertTriangle } from "lucide-react";

export function DashboardHeader({
  istDateLabel,
  loading,
  failedCount,
  onRefresh,
  onShowFailed,
}: {
  istDateLabel: string;
  loading: boolean;
  failedCount: number;
  onRefresh: () => void;
  onShowFailed: () => void;
}) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#555555]">
            {istDateLabel} · Asia/Kolkata (IST)
          </p>
          <h1 className="mt-1 font-serif text-4xl sm:text-5xl text-[#111111] leading-none">
            Shop <span className="italic">dashboard.</span>
          </h1>
        </div>

        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex items-center gap-2 rounded-full border border-black/[0.08] bg-white px-4 py-2 text-xs font-medium text-[#111111] hover:bg-white/75 transition shadow-[0_8px_20px_-14px_rgba(0,0,0,0.2)]"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
          />
          {loading ? "Refreshing..." : "Refresh"}
        </button>
      </div>

      {failedCount > 0 && (
        <div className="rounded-[22px] bg-[#111111] text-[#f4f3ef] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 text-xs sm:text-sm">
            <AlertTriangle className="h-4 w-4 shrink-0" />
            <span>
              <strong>{failedCount}</strong> order(s) failed or partially
              printed. Retry only pending files below.
            </span>
          </div>
          <button
            type="button"
            onClick={onShowFailed}
            className="self-start sm:self-auto rounded-full bg-[#f4f3ef] px-4 py-1.5 text-xs font-medium text-[#111111] hover:bg-white transition"
          >
            View failed orders
          </button>
        </div>
      )}
    </div>
  );
}
