import type { Order, Settings } from "@/db/schema";
import { getIstDateKey, getIstDayStartUtc, getLastNIstDays } from "./timezone";

export interface DailyChartPoint {
  dateKey: string;
  label: string;
  prints: number;
  pagesPrinted: number;
  incomePaise: number;
  profitPaise: number;
}

export interface DashboardSummary {
  printsToday: number;
  pagesPrintedToday: number;
  incomeTodayPaise: number;
  profitTodayPaise: number;
  costPerPagePaise: number;
  pendingCount: number;
  failedCount: number;
  partialFailedCount: number;
  pendingOrFailedCount: number;
  dailyChart: DailyChartPoint[];
}

export function computeDashboardSummary(
  allRecentOrders: Order[],
  cfg: Pick<Settings, "costPerPagePaise">,
  now: Date = new Date()
): DashboardSummary {
  const todayKey = getIstDateKey(now);
  const last7Days = getLastNIstDays(7, now);
  const chartMap = new Map<string, DailyChartPoint>();

  for (const day of last7Days) {
    chartMap.set(day.dateKey, {
      dateKey: day.dateKey,
      label: day.label,
      prints: 0,
      pagesPrinted: 0,
      incomePaise: 0,
      profitPaise: 0,
    });
  }

  let printsToday = 0;
  let pagesPrintedToday = 0;
  let incomeTodayPaise = 0;
  let pendingCount = 0;
  let failedCount = 0;
  let partialFailedCount = 0;

  for (const order of allRecentOrders) {
    if (order.status === "paid" || order.status === "printing") {
      pendingCount += 1;
    } else if (order.status === "failed") {
      failedCount += 1;
    } else if (order.status === "failed_partial") {
      failedCount += 1;
      partialFailedCount += 1;
    }

    const totalSheets = order.pages * order.copies;

    if (order.status === "printed") {
      const printDate = order.printedAt ?? order.createdAt;
      const printDayKey = getIstDateKey(printDate);
      if (printDayKey === todayKey) {
        printsToday += 1;
        pagesPrintedToday += totalSheets;
      }
      const bucket = chartMap.get(printDayKey);
      if (bucket) {
        bucket.prints += 1;
        bucket.pagesPrinted += totalSheets;
      }
    }

    const isPaidOrder =
      order.status === "paid" ||
      order.status === "printing" ||
      order.status === "printed" ||
      order.status === "failed" ||
      order.status === "failed_partial";

    if (isPaidOrder && order.paidAt) {
      const paidDayKey = getIstDateKey(order.paidAt);
      if (paidDayKey === todayKey) {
        incomeTodayPaise += order.amountPaise;
      }
      const bucket = chartMap.get(paidDayKey);
      if (bucket) {
        bucket.incomePaise += order.amountPaise;
      }
    }
  }

  const dailyChart = Array.from(chartMap.values()).map((point) => ({
    ...point,
    profitPaise:
      point.incomePaise - point.pagesPrinted * cfg.costPerPagePaise,
  }));

  const profitTodayPaise =
    incomeTodayPaise - pagesPrintedToday * cfg.costPerPagePaise;

  return {
    printsToday,
    pagesPrintedToday,
    incomeTodayPaise,
    profitTodayPaise,
    costPerPagePaise: cfg.costPerPagePaise,
    pendingCount,
    failedCount,
    partialFailedCount,
    pendingOrFailedCount: pendingCount + failedCount,
    dailyChart,
  };
}

export function getRangeStartUtc(
  range: string | null,
  now: Date = new Date()
): Date | null {
  if (range === "today") {
    return getIstDayStartUtc(0, now);
  }
  if (range === "7d") {
    return getIstDayStartUtc(6, now);
  }
  return null;
}
