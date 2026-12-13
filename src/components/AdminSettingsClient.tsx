"use client";

import { useState } from "react";
import { CheckCircle2, AlertCircle, Loader2 } from "lucide-react";

interface SettingsValues {
  bwRatePaise: number;
  colorRatePaise: number;
  maxFileMb: number;
  costPerPagePaise: number;
}

export function AdminSettingsClient({
  initialSettings,
}: {
  initialSettings: SettingsValues;
}) {
  const [bwRupees, setBwRupees] = useState(
    (initialSettings.bwRatePaise / 100).toFixed(2)
  );
  const [colorRupees, setColorRupees] = useState(
    (initialSettings.colorRatePaise / 100).toFixed(2)
  );
  const [maxFileMb, setMaxFileMb] = useState(String(initialSettings.maxFileMb));
  const [costRupees, setCostRupees] = useState(
    (initialSettings.costPerPagePaise / 100).toFixed(2)
  );
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaved(false);
    setSaving(true);

    try {
      const bwRatePaise = Math.round(Number.parseFloat(bwRupees) * 100);
      const colorRatePaise = Math.round(Number.parseFloat(colorRupees) * 100);
      const maxMb = Number.parseInt(maxFileMb, 10);
      const costPerPagePaise = Math.round(Number.parseFloat(costRupees) * 100);

      const res = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bwRatePaise,
          colorRatePaise,
          maxFileMb: maxMb,
          costPerPagePaise,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Failed to update settings.");
        return;
      }

      setSaved(true);
    } catch {
      setError("Network error while saving settings.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="mx-auto max-w-xl">
      <div className="mb-6">
        <p className="text-xs font-medium uppercase tracking-[0.14em] text-[#555555]">
          Pricing &amp; Limits
        </p>
        <h1 className="mt-1 font-serif text-4xl sm:text-5xl text-[#111111]">
          Shop <span className="italic">settings.</span>
        </h1>
      </div>

      <form
        onSubmit={onSubmit}
        className="rounded-[28px] paper-card p-6 sm:p-8 space-y-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="bwRate"
              className="block text-xs font-medium text-[#555555] mb-1.5"
            >
              B/W Rate (₹ per page)
            </label>
            <input
              id="bwRate"
              type="number"
              step="0.5"
              min="0.5"
              max="500"
              required
              value={bwRupees}
              onChange={(e) => setBwRupees(e.target.value)}
              className="w-full rounded-2xl border border-black/[0.1] bg-[#f4f3ef]/60 px-4 py-3 text-sm text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="colorRate"
              className="block text-xs font-medium text-[#555555] mb-1.5"
            >
              Color Rate (₹ per page)
            </label>
            <input
              id="colorRate"
              type="number"
              step="0.5"
              min="0.5"
              max="500"
              required
              value={colorRupees}
              onChange={(e) => setColorRupees(e.target.value)}
              className="w-full rounded-2xl border border-black/[0.1] bg-[#f4f3ef]/60 px-4 py-3 text-sm text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="maxFileMb"
              className="block text-xs font-medium text-[#555555] mb-1.5"
            >
              Max PDF File Size (MB)
            </label>
            <input
              id="maxFileMb"
              type="number"
              min="1"
              max="100"
              required
              value={maxFileMb}
              onChange={(e) => setMaxFileMb(e.target.value)}
              className="w-full rounded-2xl border border-black/[0.1] bg-[#f4f3ef]/60 px-4 py-3 text-sm text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="costPerPage"
              className="block text-xs font-medium text-[#555555] mb-1.5"
            >
              Paper &amp; Ink Cost (₹ per page)
            </label>
            <input
              id="costPerPage"
              type="number"
              step="0.05"
              min="0"
              max="500"
              required
              value={costRupees}
              onChange={(e) => setCostRupees(e.target.value)}
              className="w-full rounded-2xl border border-black/[0.1] bg-[#f4f3ef]/60 px-4 py-3 text-sm text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
            />
          </div>
        </div>

        <p className="text-xs text-[#555555] leading-relaxed">
          Rates apply immediately to all new customer uploads and orders. Paper
          &amp; ink cost is used to calculate daily profit on the admin
          dashboard.
        </p>

        {error && (
          <div className="flex items-center gap-2 rounded-2xl border border-black/15 bg-[#f4f3ef] px-4 py-2.5 text-xs text-[#111111]">
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {saved && (
          <div className="flex items-center gap-2 rounded-2xl border border-black/15 bg-[#f4f3ef] px-4 py-2.5 text-xs text-[#111111]">
            <CheckCircle2 className="h-4 w-4 shrink-0" />
            <span>Settings saved successfully.</span>
          </div>
        )}

        <button
          type="submit"
          disabled={saving}
          className="w-full flex items-center justify-center gap-2 rounded-full bg-[#111111] px-6 py-3.5 text-sm font-medium text-[#f4f3ef] hover:bg-black/85 disabled:opacity-50 transition"
        >
          {saving ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Saving...
            </>
          ) : (
            "Save settings"
          )}
        </button>
      </form>
    </div>
  );
}
