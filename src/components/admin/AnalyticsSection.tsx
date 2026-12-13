"use client";

import { useState } from "react";
import Link from "next/link";
import type { DailyChartPoint } from "@/lib/admin-analytics";
import { formatRupees } from "@/lib/pricing";
import { formatIstDateTime } from "@/lib/timezone";
import type { AdminPrinterRow } from "./types";

export function AnalyticsSection({
  dailyChart,
  printers,
  selectedPrinterId,
  onPrinterChange,
}: {
  dailyChart: DailyChartPoint[];
  printers: AdminPrinterRow[];
  selectedPrinterId: string;
  onPrinterChange: (printerId: string) => void;
}) {
  const [chartMetric, setChartMetric] = useState<"income" | "prints">("income");

  const maxIncome = Math.max(1, ...dailyChart.map((d) => d.incomePaise));
  const maxPrints = Math.max(1, ...dailyChart.map((d) => d.prints));

  const totalIncome = dailyChart.reduce((s, d) => s + d.incomePaise, 0);
  const totalPrints = dailyChart.reduce((s, d) => s + d.prints, 0);

  return (
    <section
      id="analytics"
      className="rounded-[24px] paper-card p-5 sm:p-7 space-y-6"
    >
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="font-serif text-2xl sm:text-3xl text-[#111111]">
              Last 7 days <span className="italic">summary.</span>
            </h2>
            <span className="rounded-full bg-[#f4f3ef] border border-black/[0.06] px-3 py-0.5 text-xs font-medium text-[#111111]">
              {chartMetric === "income"
                ? formatRupees(totalIncome)
                : `${totalPrints} prints`}
            </span>
          </div>
          <p className="mt-1 text-xs text-[#555555]">
            Daily revenue and printed order volume in Asia/Kolkata
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {/* Printer Filter */}
          <select
            aria-label="Filter analytics by printer"
            value={selectedPrinterId}
            onChange={(e) => onPrinterChange(e.target.value)}
            className="rounded-full border border-black/[0.1] bg-[#f4f3ef]/80 px-3.5 py-1.5 text-xs font-medium text-[#111111] focus:outline-none focus:border-[#111111]"
          >
            <option value="all">All printers</option>
            {printers.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name || p.id} ({p.capability})
              </option>
            ))}
          </select>

          {/* Income / Prints Segmented Toggle */}
          <div className="inline-flex rounded-full bg-[#f4f3ef] p-1 border border-black/[0.06]">
            <button
              type="button"
              onClick={() => setChartMetric("income")}
              className={`rounded-full px-3.5 py-1 text-xs font-medium transition ${
                chartMetric === "income"
                  ? "bg-[#111111] text-[#f4f3ef]"
                  : "text-[#555555] hover:text-[#111111]"
              }`}
            >
              Income (₹)
            </button>
            <button
              type="button"
              onClick={() => setChartMetric("prints")}
              className={`rounded-full px-3.5 py-1 text-xs font-medium transition ${
                chartMetric === "prints"
                  ? "bg-[#111111] text-[#f4f3ef]"
                  : "text-[#555555] hover:text-[#111111]"
              }`}
            >
              Prints
            </button>
          </div>
        </div>
      </div>

      {/* Bar Chart */}
      <div className="grid grid-cols-7 gap-2 sm:gap-4 items-end h-52 sm:h-56 pt-8 border-t border-black/[0.06]">
        {dailyChart.map((day) => {
          const rawVal =
            chartMetric === "income" ? day.incomePaise : day.prints;
          const maxVal = chartMetric === "income" ? maxIncome : maxPrints;
          const pct = Math.round((rawVal / maxVal) * 100);
          const displayVal =
            chartMetric === "income"
              ? formatRupees(day.incomePaise)
              : `${day.prints}`;

          return (
            <div
              key={day.dateKey}
              className="relative flex flex-col items-center h-full justify-end group"
            >
              {/* Hover Tooltip */}
              <div className="pointer-events-none opacity-0 group-hover:opacity-100 transition-opacity duration-150 absolute -top-2 left-1/2 -translate-x-1/2 -translate-y-full z-20 w-max rounded-2xl bg-[#111111] text-[#f4f3ef] px-3 py-2 text-[11px] shadow-lg">
                <p className="font-semibold">{day.label}</p>
                <p className="text-[#f4f3ef]/80">
                  {day.prints} prints · {day.pagesPrinted} pages
                </p>
                <p className="font-medium">
                  Income {formatRupees(day.incomePaise)} · Profit{" "}
                  {formatRupees(day.profitPaise)}
                </p>
              </div>

              <span className="text-[10px] sm:text-xs font-medium text-[#111111] mb-1.5 tabular-nums truncate max-w-full">
                {displayVal}
              </span>

              <div className="w-full max-w-[44px] flex-1 flex items-end justify-center rounded-xl sm:rounded-2xl bg-[#f4f3ef] p-1">
                <div
                  style={{
                    height: `${Math.max(pct, rawVal > 0 ? 8 : 2)}%`,
                  }}
                  className={`w-full rounded-lg sm:rounded-xl transition-all duration-300 ${
                    rawVal > 0
                      ? "bg-[#111111] group-hover:bg-black/80"
                      : "bg-black/10"
                  }`}
                />
              </div>

              <span className="mt-2 text-[10px] sm:text-xs font-medium text-[#111111]">
                {day.label}
              </span>
              <span className="hidden sm:block text-[10px] text-[#555555]">
                {chartMetric === "income"
                  ? `${day.prints} jobs`
                  : formatRupees(day.incomePaise)}
              </span>
            </div>
          );
        })}
      </div>

      {/* Connected Printers Strip */}
      <div
        id="printers"
        className="pt-4 border-t border-black/[0.08] flex flex-wrap items-center justify-between gap-3"
      >
        <div className="flex items-center gap-3">
          <span className="text-xs font-medium text-[#555555]">
            Connected Printers ({printers.length})
          </span>
          <Link
            href="/admin/printers"
            className="text-xs font-medium text-[#111111] underline hover:opacity-75"
          >
            Manage printers
          </Link>
        </div>

        {printers.length === 0 ? (
          <span className="text-xs text-[#555555]">
            No print agent connected yet.
          </span>
        ) : (
          <div className="flex flex-wrap gap-2">
            {printers.map((p) => (
              <div
                key={p.id}
                className="inline-flex items-center gap-2 rounded-full bg-[#f4f3ef] border border-black/[0.06] px-3 py-1 text-xs"
              >
                <span className="h-1.5 w-1.5 rounded-full bg-[#111111]" />
                <span className="font-medium text-[#111111]">
                  {p.name || p.id}
                </span>
                <span className="uppercase text-[10px] text-[#555555]">
                  {p.capability}
                </span>
                <span className="hidden sm:inline text-[10px] text-[#555555]">
                  · {formatIstDateTime(p.lastSeenAt)}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
