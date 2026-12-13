"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Printer,
  LayoutDashboard,
  ListOrdered,
  BarChart3,
  SlidersHorizontal,
  Cpu,
  ExternalLink,
  LogOut,
  Menu,
  X,
  PanelLeftClose,
  PanelLeftOpen,
} from "lucide-react";

type NavKey = "dashboard" | "orders" | "printers" | "analytics" | "settings";

export function AdminShell({
  email,
  children,
}: {
  email?: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [activeHashKey, setActiveHashKey] = useState<NavKey | null>(null);

  const handleLogout = async () => {
    await fetch("/api/admin/logout", {
      method: "POST",
      credentials: "same-origin",
    });
    window.location.href = "/admin/login";
  };

  const currentKey: NavKey =
    pathname === "/admin/settings"
      ? "settings"
      : pathname === "/admin/printers"
        ? "printers"
        : activeHashKey || "dashboard";

  const navItems: Array<{
    key: NavKey;
    href: string;
    label: string;
    icon: typeof LayoutDashboard;
  }> = [
    {
      key: "dashboard",
      href: "/admin",
      label: "Dashboard",
      icon: LayoutDashboard,
    },
    {
      key: "orders",
      href: "/admin#orders",
      label: "Orders",
      icon: ListOrdered,
    },
    {
      key: "printers",
      href: "/admin/printers",
      label: "Printers",
      icon: Cpu,
    },
    {
      key: "analytics",
      href: "/admin#analytics",
      label: "Analytics",
      icon: BarChart3,
    },
    {
      key: "settings",
      href: "/admin/settings",
      label: "Settings",
      icon: SlidersHorizontal,
    },
  ];

  const renderSidebarContent = (isCompact: boolean, isDrawer = false) => (
    <div className="flex h-full flex-col justify-between p-4">
      <div>
        {/* Brand Header */}
        <div
          className={`flex items-center ${
            isCompact ? "justify-center" : "justify-between"
          } gap-2 pb-5 border-b border-black/[0.08]`}
        >
          <Link
            href="/admin"
            onClick={() => {
              setActiveHashKey("dashboard");
              if (isDrawer) setMobileOpen(false);
            }}
            className="flex items-center gap-2.5 text-[#111111]"
          >
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#111111] text-[#f4f3ef]">
              <Printer className="h-4 w-4" />
            </span>
            {!isCompact && (
              <div className="leading-tight">
                <span className="block text-sm font-semibold tracking-tight text-[#111111]">
                  PrintKaro
                </span>
                <span className="block text-[11px] text-[#555555]">
                  Shop Console
                </span>
              </div>
            )}
          </Link>

          {!isDrawer && !isCompact && (
            <button
              type="button"
              onClick={() => setCollapsed(true)}
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              className="hidden md:flex lg:hidden h-7 w-7 items-center justify-center rounded-full border border-black/[0.08] bg-[#f4f3ef] text-[#555555] hover:text-[#111111] transition"
            >
              <PanelLeftClose className="h-3.5 w-3.5" />
            </button>
          )}

          {isDrawer && (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close menu"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-black/[0.08] bg-[#f4f3ef] text-[#111111]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {!isDrawer && isCompact && (
          <div className="hidden md:flex lg:hidden justify-center pt-3">
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              aria-label="Expand sidebar"
              title="Expand sidebar"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-black/[0.08] bg-[#f4f3ef] text-[#555555] hover:text-[#111111] transition"
            >
              <PanelLeftOpen className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* Navigation Links */}
        <nav className="mt-5 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = currentKey === item.key;
            return (
              <Link
                key={item.key}
                href={item.href}
                title={isCompact ? item.label : undefined}
                onClick={() => {
                  setActiveHashKey(item.key);
                  if (isDrawer) setMobileOpen(false);
                }}
                className={`flex items-center ${
                  isCompact ? "justify-center px-2" : "gap-3 px-3.5"
                } rounded-full py-2.5 text-sm transition ${
                  active
                    ? "bg-[#111111] text-[#f4f3ef] font-medium"
                    : "text-[#555555] hover:bg-[#f4f3ef] hover:text-[#111111]"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!isCompact && <span>{item.label}</span>}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Bottom Profile + Store + Sign out */}
      <div className="pt-4 border-t border-black/[0.08] space-y-2">
        {!isCompact && email && (
          <div className="rounded-2xl bg-[#f4f3ef] px-3 py-2.5">
            <p className="text-[10px] uppercase tracking-[0.12em] text-[#555555]">
              Admin
            </p>
            <p className="truncate text-xs font-medium text-[#111111]">
              {email}
            </p>
          </div>
        )}

        <Link
          href="/"
          title={isCompact ? "Storefront" : undefined}
          className={`w-full flex items-center ${
            isCompact ? "justify-center px-2" : "justify-between px-3.5"
          } rounded-full border border-black/[0.08] bg-white py-2 text-xs font-medium text-[#111111] hover:bg-[#f4f3ef] transition`}
        >
          {!isCompact && <span>Storefront</span>}
          <ExternalLink className="h-3.5 w-3.5 shrink-0" />
        </Link>

        <button
          type="button"
          onClick={handleLogout}
          title={isCompact ? "Sign out" : undefined}
          className={`w-full flex items-center ${
            isCompact ? "justify-center px-2" : "justify-between px-3.5"
          } rounded-full border border-black/[0.08] bg-[#f4f3ef]/70 py-2 text-xs font-medium text-[#111111] hover:bg-[#111111] hover:text-[#f4f3ef] transition`}
        >
          {!isCompact && <span>Sign out</span>}
          <LogOut className="h-3.5 w-3.5 shrink-0" />
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#f4f3ef] text-[#111111]">
      {/* Fixed Left Sidebar (Tablet collapsible + Desktop fixed) */}
      <aside
        className={`hidden md:block fixed inset-y-0 left-0 z-30 bg-white border-r border-black/[0.08] transition-all duration-200 ${
          collapsed ? "md:w-[76px] lg:w-64" : "md:w-60 lg:w-64"
        }`}
      >
        <div className="h-full hidden lg:block">
          {renderSidebarContent(false, false)}
        </div>
        <div className="h-full md:block lg:hidden">
          {renderSidebarContent(collapsed, false)}
        </div>
      </aside>

      {/* Mobile Compact Header */}
      <header className="md:hidden sticky top-0 z-30 flex items-center justify-between gap-3 bg-white/90 backdrop-blur-md border-b border-black/[0.08] px-4 py-3">
        <Link
          href="/admin"
          className="flex items-center gap-2 text-[#111111] font-semibold text-sm"
        >
          <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[#111111] text-[#f4f3ef]">
            <Printer className="h-4 w-4" />
          </span>
          <span>PrintKaro</span>
        </Link>

        <button
          type="button"
          onClick={() => setMobileOpen(true)}
          aria-label="Open navigation menu"
          className="inline-flex items-center gap-1.5 rounded-full border border-black/[0.08] bg-[#f4f3ef] px-3.5 py-1.5 text-xs font-medium text-[#111111]"
        >
          <Menu className="h-4 w-4" />
          Menu
        </button>
      </header>

      {/* Mobile Navigation Drawer */}
      {mobileOpen && (
        <div className="md:hidden fixed inset-0 z-50 flex">
          <div
            onClick={() => setMobileOpen(false)}
            className="fixed inset-0 bg-black/30 backdrop-blur-[1px]"
            aria-hidden="true"
          />
          <div className="relative z-10 w-72 max-w-[82vw] h-full bg-white border-r border-black/[0.08] shadow-2xl">
            {renderSidebarContent(false, true)}
          </div>
        </div>
      )}

      {/* Main Content Area beside fixed sidebar */}
      <div
        className={`transition-all duration-200 ${
          collapsed ? "md:pl-[76px] lg:pl-64" : "md:pl-60 lg:pl-64"
        }`}
      >
        <main className="mx-auto max-w-[1240px] px-4 sm:px-6 lg:px-10 py-6 sm:py-8">
          {children}
        </main>
      </div>
    </div>
  );
}
