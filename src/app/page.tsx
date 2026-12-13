import Link from "next/link";
import { FileUp, SlidersHorizontal, CreditCard, Printer, ShieldCheck, Check } from "lucide-react";
import { getOrInitSettings } from "@/db/seed";
import { formatRupees } from "@/lib/pricing";
import { Navbar } from "@/components/Navbar";
import { PrintUploadCard, type StoreRates } from "@/components/PrintUploadCard";

export const dynamic = "force-dynamic";

async function loadRates(): Promise<StoreRates> {
  try {
    const cfg = await getOrInitSettings();
    return {
      bwRatePaise: cfg.bwRatePaise,
      colorRatePaise: cfg.colorRatePaise,
      maxFileMb: cfg.maxFileMb,
    };
  } catch {
    return {
      bwRatePaise: 200,
      colorRatePaise: 1000,
      maxFileMb: 25,
    };
  }
}

const STEPS = [
  {
    num: "01",
    title: "Upload",
    description:
      "Drop any PDF up to 25 MB. We count every page accurately on the server in seconds.",
    icon: FileUp,
  },
  {
    num: "02",
    title: "Choose",
    description:
      "Pick crisp Black & White or vibrant Color, set your copies, and see the exact price.",
    icon: SlidersHorizontal,
  },
  {
    num: "03",
    title: "Pay",
    description:
      "Checkout instantly with UPI, cards, or netbanking. Verified server-side before printing.",
    icon: CreditCard,
  },
  {
    num: "04",
    title: "Print",
    description:
      "Our shop printer starts automatically. Walk in with your pickup code and collect.",
    icon: Printer,
  },
];

export default async function HomePage() {
  const rates = await loadRates();

  return (
    <div className="min-h-screen flex flex-col overflow-x-hidden">
      <Navbar />

      <main className="flex-1">
        {/* Hero Section */}
        <section className="relative pt-12 pb-20 sm:pt-16 sm:pb-28 px-4 sm:px-6">
          {/* Big circular outline behind */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-[44%] -translate-x-1/2 -translate-y-1/2 h-[320px] w-[320px] sm:h-[540px] sm:w-[540px] lg:h-[680px] lg:w-[680px] rounded-full border border-black/[0.07]"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute left-1/2 top-[44%] -translate-x-1/2 -translate-y-1/2 h-[230px] w-[230px] sm:h-[390px] sm:w-[390px] lg:h-[480px] lg:w-[480px] rounded-full border border-black/[0.04]"
          />

          <div className="relative mx-auto max-w-6xl">
            <div className="mx-auto max-w-2xl text-center">
              <div className="inline-flex items-center gap-2 rounded-full border border-black/[0.08] bg-white/80 px-3.5 py-1 text-xs font-medium text-[#555555] mb-5 sm:mb-6">
                <span className="h-1.5 w-1.5 rounded-full bg-[#111111]" />
                B/W {formatRupees(rates.bwRatePaise)}/pg · Color{" "}
                {formatRupees(rates.colorRatePaise)}/pg
              </div>

              <h1 className="font-serif text-4xl sm:text-6xl lg:text-7xl leading-[0.96] tracking-tight text-[#111111]">
                Print without
                <br />
                <span className="italic">the queue.</span>
              </h1>

              <p className="mt-4 sm:mt-5 text-sm sm:text-lg text-[#555555] max-w-xl mx-auto leading-relaxed">
                Upload your PDFs, pick exact pages to print, pay online, and
                collect your fresh stack—no pen drives, no waiting.
              </p>

              <div className="mt-6 sm:mt-7 flex flex-wrap items-center justify-center gap-3">
                <a
                  href="#upload-card"
                  className="rounded-full bg-[#111111] px-6 sm:px-7 py-2.5 sm:py-3 text-sm font-medium text-[#f4f3ef] hover:bg-black/85 transition shadow-[0_12px_24px_-12px_rgba(0,0,0,0.45)]"
                >
                  Upload &amp; Print
                </a>
                <a
                  href="#steps"
                  className="rounded-full border border-black/[0.1] bg-white px-6 sm:px-7 py-2.5 sm:py-3 text-sm font-medium text-[#111111] hover:bg-white/70 transition"
                >
                  How it works
                </a>
              </div>
            </div>

            {/* Stage: Floating Left Card + Center Upload Card + Floating Right Card */}
            <div className="mt-10 sm:mt-14 lg:mt-16 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-12 items-center gap-5 lg:gap-8">
              {/* Left floating card */}
              <div className="md:col-span-1 lg:col-span-3 order-2 lg:order-1 flex justify-center lg:justify-end">
                <div className="glass-card w-full max-w-full sm:max-w-[340px] lg:max-w-[260px] rounded-[24px] p-5 lg:-translate-y-8">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-medium uppercase tracking-[0.12em] text-[#555555]">
                      PDF Ready
                    </span>
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#111111] text-[#f4f3ef]">
                      <FileUp className="h-3.5 w-3.5" />
                    </span>
                  </div>
                  <h2 className="font-serif text-2xl text-[#111111]">
                    Upload any PDF
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#555555]">
                    No WhatsApp forwarding or USB drives. Drag in assignments,
                    notes, or tickets up to {rates.maxFileMb} MB.
                  </p>
                  <div className="mt-4 flex items-center justify-between rounded-2xl bg-white/80 border border-black/[0.06] px-3 py-2 text-xs">
                    <span className="font-medium text-[#111111]">
                      Auto-counted
                    </span>
                    <span className="text-[#555555]">Private &amp; purged</span>
                  </div>
                </div>
              </div>

              {/* Center real upload card */}
              <div className="md:col-span-2 lg:col-span-6 order-1 lg:order-2">
                <PrintUploadCard initialRates={rates} />
              </div>

              {/* Right floating card */}
              <div className="md:col-span-1 lg:col-span-3 order-3 flex justify-center lg:justify-start">
                <div className="glass-card w-full max-w-full sm:max-w-[340px] lg:max-w-[260px] rounded-[24px] p-5 lg:translate-y-8">
                  <div className="flex items-center justify-between mb-3">
                    <span className="text-xs font-medium uppercase tracking-[0.12em] text-[#555555]">
                      Instant Checkout
                    </span>
                    <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#111111] text-[#f4f3ef]">
                      <ShieldCheck className="h-3.5 w-3.5" />
                    </span>
                  </div>
                  <h2 className="font-serif text-2xl text-[#111111]">
                    Pay your way
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-[#555555]">
                    Pay seamlessly with UPI, debit/credit cards, or netbanking
                    via Cashfree.
                  </p>
                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {["UPI", "Cards", "Netbanking"].map((method) => (
                      <span
                        key={method}
                        className="inline-flex items-center gap-1 rounded-full bg-white/90 border border-black/[0.08] px-2.5 py-1 text-[11px] font-medium text-[#111111]"
                      >
                        <Check className="h-3 w-3" />
                        {method}
                      </span>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4 Step Cards */}
        <section id="steps" className="py-16 sm:py-24 px-4 sm:px-6 border-t border-black/[0.08]">
          <div className="mx-auto max-w-6xl">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
              <div>
                <p className="text-xs font-medium uppercase tracking-[0.14em] text-[#555555]">
                  How PrintKaro Works
                </p>
                <h2 className="mt-2 font-serif text-4xl sm:text-5xl text-[#111111]">
                  Four steps to <span className="italic">fresh ink.</span>
                </h2>
              </div>
              <p className="text-sm text-[#555555] max-w-sm">
                Every print job is verified by webhook and automatically purged
                from storage once printed.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
              {STEPS.map((step) => {
                const Icon = step.icon;
                return (
                  <div
                    key={step.num}
                    className="rounded-[24px] bg-white border border-black/[0.08] p-6 shadow-[0_14px_35px_-24px_rgba(0,0,0,0.16)] flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-6">
                        <span className="text-xs font-medium tracking-[0.14em] text-[#555555]">
                          {step.num}
                        </span>
                        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[#f4f3ef] border border-black/[0.06] text-[#111111]">
                          <Icon className="h-4 w-4" />
                        </span>
                      </div>
                      <h3 className="font-serif text-3xl text-[#111111]">
                        {step.title}
                      </h3>
                      <p className="mt-2.5 text-sm leading-relaxed text-[#555555]">
                        {step.description}
                      </p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="border-t border-black/[0.08] py-8 px-4 sm:px-6">
        <div className="mx-auto max-w-6xl flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#555555]">
          <div className="flex items-center gap-2 text-[#111111] font-medium">
            <span>PrintKaro</span>
            <span className="text-[#555555] font-normal">
              · Automated Print Shop
            </span>
          </div>
          <p className="text-center">
            Uploaded PDFs are kept private and deleted automatically after
            printing or within 24 hours.
          </p>
          <div className="flex items-center gap-4">
            <a href="#upload-card" className="hover:text-[#111111] transition">
              Print now
            </a>
            <Link href="/admin" className="hover:text-[#111111] transition">
              Shop Admin
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}
