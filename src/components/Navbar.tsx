import Link from "next/link";
import { Printer } from "lucide-react";

export function Navbar() {
  return (
    <header className="sticky top-0 z-40 w-full pt-4 px-4 sm:px-6">
      <div className="mx-auto max-w-6xl flex items-center justify-between gap-2 sm:gap-4 rounded-full bg-white/75 backdrop-blur-md border border-black/[0.08] px-3 sm:px-5 py-2 sm:py-2.5 shadow-[0_10px_30px_-18px_rgba(0,0,0,0.16)]">
        <Link
          href="/"
          className="flex items-center gap-2 text-[#111111] font-medium tracking-tight shrink-0"
        >
          <span className="flex h-7 w-7 sm:h-8 sm:w-8 items-center justify-center rounded-full bg-[#111111] text-[#f4f3ef]">
            <Printer className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
          </span>
          <span className="text-sm sm:text-base font-semibold">PrintKaro</span>
        </Link>

        <nav className="hidden md:flex items-center gap-1 rounded-full bg-[#f4f3ef] p-1 border border-black/[0.06]">
          <a
            href="#upload-card"
            className="rounded-full px-4 py-1.5 text-sm text-[#111111] hover:bg-white transition"
          >
            Print PDF
          </a>
          <a
            href="#steps"
            className="rounded-full px-4 py-1.5 text-sm text-[#555555] hover:text-[#111111] hover:bg-white transition"
          >
            How it works
          </a>
          <Link
            href="/admin"
            className="rounded-full px-4 py-1.5 text-sm text-[#555555] hover:text-[#111111] hover:bg-white transition"
          >
            Admin
          </Link>
        </nav>

        <div className="flex items-center gap-2">
          <Link
            href="/admin"
            className="md:hidden rounded-full border border-black/[0.08] bg-white px-3.5 py-1.5 text-xs font-medium text-[#111111] hover:bg-[#f4f3ef] transition"
          >
            Admin
          </Link>
          <a
            href="#upload-card"
            className="rounded-full bg-[#111111] px-4 sm:px-5 py-2 text-xs sm:text-sm font-medium text-[#f4f3ef] hover:bg-black/85 transition"
          >
            Start printing
          </a>
        </div>
      </div>
    </header>
  );
}
