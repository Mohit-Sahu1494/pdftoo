"use client";

import { useState } from "react";
import Link from "next/link";
import { Printer, ArrowLeft, Loader2, AlertCircle } from "lucide-react";

export default function AdminLoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const onSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (loading) return;
    setError(null);
    setLoading(true);

    try {
      const res = await fetch("/api/admin/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({ email, password }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Invalid credentials.");
        setLoading(false);
        return;
      }

      // Full navigation ensures the browser attaches the new HttpOnly JWT cookie
      // immediately without hitting stale App Router client cache.
      window.location.href = "/admin";
    } catch {
      setError("Network error while signing in.");
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-center items-center px-4 py-12">
      <div className="w-full max-w-md">
        <div className="mb-6 flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2 rounded-full border border-black/[0.08] bg-white px-4 py-2 text-xs font-medium text-[#111111] hover:bg-white/70 transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back to PrintKaro
          </Link>
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#111111] text-[#f4f3ef]">
            <Printer className="h-4 w-4" />
          </span>
        </div>

        <div className="rounded-[28px] paper-card p-7 sm:p-9">
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-[#555555]">
            Print Shop Console
          </p>
          <h1 className="mt-2 font-serif text-4xl text-[#111111]">
            Admin <span className="italic">sign in.</span>
          </h1>
          <p className="mt-2 text-sm text-[#555555]">
            Manage print orders, inspect daily revenue, and adjust per-page
            pricing.
          </p>

          <form onSubmit={onSubmit} className="mt-6 space-y-4">
            <div>
              <label
                htmlFor="email"
                className="block text-xs font-medium text-[#555555] mb-1.5"
              >
                Admin Email
              </label>
              <input
                id="email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="admin@printkaro.in"
                className="w-full rounded-2xl border border-black/[0.1] bg-[#f4f3ef]/60 px-4 py-3 text-sm text-[#111111] placeholder:text-[#555555]/60 focus:border-[#111111] focus:bg-white focus:outline-none transition"
              />
            </div>

            <div>
              <label
                htmlFor="password"
                className="block text-xs font-medium text-[#555555] mb-1.5"
              >
                Password
              </label>
              <input
                id="password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••••••"
                className="w-full rounded-2xl border border-black/[0.1] bg-[#f4f3ef]/60 px-4 py-3 text-sm text-[#111111] placeholder:text-[#555555]/60 focus:border-[#111111] focus:bg-white focus:outline-none transition"
              />
            </div>

            {error && (
              <div className="flex items-start gap-2 rounded-2xl border border-black/15 bg-[#f4f3ef] px-3.5 py-2.5 text-xs text-[#111111]">
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full flex items-center justify-center gap-2 rounded-full bg-[#111111] px-6 py-3.5 text-sm font-medium text-[#f4f3ef] hover:bg-black/85 disabled:opacity-50 transition"
            >
              {loading ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Signing in...
                </>
              ) : (
                "Sign in"
              )}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
