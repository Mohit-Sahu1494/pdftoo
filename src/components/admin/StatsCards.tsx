"use client";

import { Printer, IndianRupee, AlertCircle, TrendingUp } from "lucide-react";
import type { DashboardSummary } from "@/lib/admin-analytics";
import { formatRupees } from "@/lib/pricing";

function formatDeltaLabel(today: number, yesterday: number, unit = ""): string {
  const diff = today - yesterday;
  if (diff === 0) return "Same as yesterday";
  const sign = diff > 0 ? "+" : "-";
  return `${sign}${unit}${Math.abs(diff)} vs yesterday`;
}

export function StatsCards({ summary }: { summary: DashboardSummary }) {
  const todayBucket = summary.dailyChart[summary.dailyChart.length - 1];
  const yesterdayBucket = summary.dailyChart[summary.dailyChart.length - 2];

  const printsDelta =
    todayBucket && yesterdayBucket
      ? formatDeltaLabel(todayBucket.prints, yesterdayBucket.prints)
      : "Today";

  const incomeDiffRupees =
    todayBucket && yesterdayBucket
      ? Math.round((todayBucket.incomePaise - yesterdayBucket.incomePaise) / 100)
      : 0;
  const incomeDelta =
    todayBucket && yesterdayBucket
      ? incomeDiffRupees === 0
        ? "Same as yesterday"
        : `${incomeDiffRupees > 0 ? "+" : "-"}₹${Math.abs(
            incomeDiffRupees
          )} vs yesterday`
      : "Today";

  const marginPct =
    summary.incomeTodayPaise > 0
      ? Math.round((summary.profitTodayPaise / summary.incomeTodayPaise) * 100)
      : 0;

  return (
    <section
      aria-label="Today's statistics"
      className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4"
    >
      {/* Prints Today */}
      <div className="rounded-[24px] paper-card p-5 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-[#555555]">
            Prints Today
          </span>
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#f4f3ef] text-[#111111]">
            <Printer className="h-4 w-4" />
          </span>
        </div>
        <div className="mt-3">
          <p className="font-serif text-4xl text-[#111111] tabular-nums">
            {summary.printsToday}
          </p>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
            <span className="text-xs text-[#555555]">
              {summary.pagesPrintedToday} pages printed
            </span>
            <span className="rounded-full bg-[#f4f3ef] border border-black/[0.06] px-2 py-0.5 text-[10px] font-medium text-[#555555]">
              {printsDelta}
            </span>
          </div>
        </div>
      </div>

      {/* Income Today */}
      <div className="rounded-[24px] paper-card p-5 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-[#555555]">
            Income Today
          </span>
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#f4f3ef] text-[#111111]">
            <IndianRupee className="h-4 w-4" />
          </span>
        </div>
        <div className="mt-3">
          <p className="font-serif text-4xl text-[#111111] tabular-nums">
            {formatRupees(summary.incomeTodayPaise)}
          </p>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
            <span className="text-xs text-[#555555]">Verified payments</span>
            <span className="rounded-full bg-[#f4f3ef] border border-black/[0.06] px-2 py-0.5 text-[10px] font-medium text-[#555555]">
              {incomeDelta}
            </span>
          </div>
        </div>
      </div>

      {/* Pending / Failed Orders */}
      <div className="rounded-[24px] paper-card p-5 flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-[#555555]">
            Pending / Failed Orders
          </span>
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#f4f3ef] text-[#111111]">
            <AlertCircle className="h-4 w-4" />
          </span>
        </div>
        <div className="mt-3">
          <p className="font-serif text-4xl text-[#111111] tabular-nums">
            {summary.pendingOrFailedCount}
          </p>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
            <span className="text-xs text-[#555555]">
              {summary.pendingCount} queued · {summary.failedCount} failed
            </span>
            <span className="rounded-full bg-[#f4f3ef] border border-black/[0.06] px-2 py-0.5 text-[10px] font-medium text-[#111111]">
              {summary.failedCount > 0 ? "Action needed" : "Queue clear"}
            </span>
          </div>
        </div>
      </div>

      {/* Profit Today (highlighted black card) */}
      <div className="rounded-[24px] bg-[#111111] text-[#f4f3ef] p-5 shadow-[0_24px_50px_-24px_rgba(0,0,0,0.45)] flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-[#f4f3ef]/75">
            Profit Today
          </span>
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-white/10 text-[#f4f3ef]">
            <TrendingUp className="h-4 w-4" />
          </span>
        </div>
        <div className="mt-3">
          <p className="font-serif text-4xl tabular-nums">
            {formatRupees(summary.profitTodayPaise)}
          </p>
          <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
            <span className="text-xs text-[#f4f3ef]/70">
              Cost {formatRupees(summary.costPerPagePaise)}/pg
            </span>
            <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-medium text-[#f4f3ef]">
              {marginPct}% margin
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
