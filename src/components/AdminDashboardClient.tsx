"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { DashboardSummary } from "@/lib/admin-analytics";
import { AnalyticsSection } from "./admin/AnalyticsSection";
import { DashboardHeader } from "./admin/DashboardHeader";
import { RecentOrdersSection } from "./admin/RecentOrdersSection";
import { StatsCards } from "./admin/StatsCards";
import type { AdminOrderRow, AdminPrinterRow } from "./admin/types";

export function AdminDashboardClient({
  initialSummary,
  initialOrders,
  initialPrinters,
  istDateLabel,
}: {
  initialSummary: DashboardSummary;
  initialOrders: AdminOrderRow[];
  initialPrinters: AdminPrinterRow[];
  istDateLabel: string;
}) {
  const [summary, setSummary] = useState<DashboardSummary>(initialSummary);
  const [orders, setOrders] = useState<AdminOrderRow[]>(initialOrders);
  const [printers, setPrinters] = useState<AdminPrinterRow[]>(initialPrinters);
  const [range, setRange] = useState<"today" | "7d" | "all">("today");
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [search, setSearch] = useState<string>("");
  const [selectedPrinterId, setSelectedPrinterId] = useState<string>("all");
  const [loading, setLoading] = useState(false);
  const [retryingId, setRetryingId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const isFirstRender = useRef(true);

  const fetchDashboard = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        range,
        status: statusFilter,
        search,
        printerId: selectedPrinterId,
      });
      const res = await fetch(`/api/admin/dashboard?${params.toString()}`, {
        cache: "no-store",
      });
      if (res.ok) {
        const data = await res.json();
        setSummary(data.summary);
        setOrders(data.orders);
        if (Array.isArray(data.printers)) {
          setPrinters(data.printers);
        }
      }
    } finally {
      setLoading(false);
    }
  }, [range, statusFilter, search, selectedPrinterId]);

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    const timer = setTimeout(() => {
      void fetchDashboard();
    }, 180);
    return () => clearTimeout(timer);
  }, [fetchDashboard]);

  useEffect(() => {
    const interval = setInterval(() => {
      void fetchDashboard();
    }, 15000);
    return () => clearInterval(interval);
  }, [fetchDashboard]);

  const handleRetry = async (
    orderId: string,
    targetPrinterId: string | null
  ) => {
    setActionError(null);
    setRetryingId(orderId);
    try {
      const res = await fetch(`/api/admin/orders/${orderId}/retry`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ targetPrinterId }),
      });
      const data = await res.json();
      if (!res.ok) {
        setActionError(data.error || "Could not retry print job.");
        return;
      }
      await fetchDashboard();
    } catch {
      setActionError("Network error while retrying print job.");
    } finally {
      setRetryingId(null);
    }
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      <DashboardHeader
        istDateLabel={istDateLabel}
        loading={loading}
        failedCount={summary.failedCount}
        onRefresh={() => void fetchDashboard()}
        onShowFailed={() => {
          setRange("all");
          setStatusFilter("needs_attention");
        }}
      />

      <StatsCards summary={summary} />

      <AnalyticsSection
        dailyChart={summary.dailyChart}
        printers={printers}
        selectedPrinterId={selectedPrinterId}
        onPrinterChange={setSelectedPrinterId}
      />

      <RecentOrdersSection
        orders={orders}
        printers={printers}
        range={range}
        statusFilter={statusFilter}
        search={search}
        loading={loading}
        actionError={actionError}
        retryingId={retryingId}
        onRangeChange={setRange}
        onStatusChange={setStatusFilter}
        onSearchChange={setSearch}
        onRefresh={() => void fetchDashboard()}
        onRetry={(orderId, targetId) => void handleRetry(orderId, targetId)}
      />
    </div>
  );
}
