"use client";

import React, { useCallback, useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { load, type Cashfree } from "@cashfreepayments/cashfree-js";
import {
  FileText,
  UploadCloud,
  Minus,
  Plus,
  X,
  Loader2,
  ArrowRight,
  AlertCircle,
  RotateCcw,
} from "lucide-react";
import { formatPageRanges, parsePageRange } from "@/lib/page-range";
import { formatRupees } from "@/lib/pricing";

export interface StoreRates {
  bwRatePaise: number;
  colorRatePaise: number;
  maxFileMb: number;
}

interface UploadedFileMeta {
  fileKey: string;
  originalName: string;
  totalPages: number;
  sizeBytes: number;
  pageMode: "all" | "custom";
  pageRangeInput: string;
}

interface PendingOrderDraft {
  orderId: string;
  pickupCode: string;
  paymentSessionId: string;
  cashfreeMode: "sandbox" | "production";
  amountPaise: number;
}

const MAX_FILES_PER_ORDER = 10;
const MAX_VISUAL_PAGE_CHIPS = 24;
const DRAFT_STORAGE_KEY = "pk_upload_draft_v3";
const PENDING_ORDER_KEY = "pk_pending_order_v1";

function evaluateFileSelection(file: UploadedFileMeta): {
  selectedPages: number;
  selectedSet: Set<number>;
  normalizedRange: string;
  rangeError: string | null;
} {
  if (file.pageMode === "all" || file.totalPages === 1) {
    return {
      selectedPages: file.totalPages,
      selectedSet: new Set(
        Array.from({ length: file.totalPages }, (_, i) => i + 1)
      ),
      normalizedRange: "all",
      rangeError: null,
    };
  }
  try {
    const parsed = parsePageRange(file.pageRangeInput, file.totalPages);
    return {
      selectedPages: parsed.count,
      selectedSet: new Set(parsed.pages),
      normalizedRange: parsed.normalized,
      rangeError: null,
    };
  } catch (err) {
    return {
      selectedPages: 0,
      selectedSet: new Set<number>(),
      normalizedRange: "all",
      rangeError: err instanceof Error ? err.message : "Invalid page range.",
    };
  }
}

export function PrintUploadCard({ initialRates }: { initialRates: StoreRates }) {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cashfreeRef = useRef<Cashfree | null>(null);

  const [rates] = useState<StoreRates>(initialRates);
  const [uploadedFiles, setUploadedFiles] = useState<UploadedFileMeta[]>([]);
  const [color, setColor] = useState(false);
  const [copies, setCopies] = useState(1);
  const [isDragging, setIsDragging] = useState(false);
  const [uploadProgress, setUploadProgress] = useState<{
    done: number;
    total: number;
  } | null>(null);
  const [creatingOrder, setCreatingOrder] = useState(false);
  const [pendingOrder, setPendingOrder] = useState<PendingOrderDraft | null>(
    null
  );
  const [error, setError] = useState<string | null>(null);

  const uploading = uploadProgress !== null;

  const getCashfreeSdk = useCallback(
    async (mode: "sandbox" | "production") => {
      if (cashfreeRef.current) return cashfreeRef.current;
      const sdk = await load({ mode });
      cashfreeRef.current = sdk;
      return sdk;
    },
    []
  );

  // Restore uploaded PDFs + interrupted payment on accidental refresh
  useEffect(() => {
    let active = true;

    Promise.resolve().then(() => {
      if (!active) return;
      try {
        const savedDraft = sessionStorage.getItem(DRAFT_STORAGE_KEY);
        if (savedDraft) {
          const parsed = JSON.parse(savedDraft) as {
            uploadedFiles?: Array<
              Partial<UploadedFileMeta> & { pages?: number }
            >;
            color?: boolean;
            copies?: number;
          };
          if (Array.isArray(parsed.uploadedFiles)) {
            setUploadedFiles(
              parsed.uploadedFiles
                .filter((f) => f && f.fileKey)
                .slice(0, MAX_FILES_PER_ORDER)
                .map((f) => ({
                  fileKey: f.fileKey!,
                  originalName: f.originalName || "document.pdf",
                  totalPages: Number(f.totalPages ?? f.pages ?? 1),
                  sizeBytes: Number(f.sizeBytes ?? 0),
                  pageMode: f.pageMode === "custom" ? "custom" : "all",
                  pageRangeInput: f.pageRangeInput || "",
                }))
            );
          }
          if (typeof parsed.color === "boolean") setColor(parsed.color);
          if (
            typeof parsed.copies === "number" &&
            parsed.copies >= 1 &&
            parsed.copies <= 100
          ) {
            setCopies(parsed.copies);
          }
        }

        const savedPending = sessionStorage.getItem(PENDING_ORDER_KEY);
        if (savedPending) {
          const pending = JSON.parse(savedPending) as PendingOrderDraft;
          if (pending?.orderId && pending?.paymentSessionId) {
            setPendingOrder(pending);
            fetch(`/api/orders/${pending.orderId}`, { cache: "no-store" })
              .then((res) => (res.ok ? res.json() : null))
              .then((data) => {
                if (!active || !data?.order) return;
                if (data.order.status !== "pending_payment") {
                  sessionStorage.removeItem(PENDING_ORDER_KEY);
                  sessionStorage.removeItem(DRAFT_STORAGE_KEY);
                  router.push(`/order/${pending.orderId}`);
                }
              })
              .catch(() => {});
          }
        }
      } catch {
        // Ignore storage parsing errors
      }
    });

    return () => {
      active = false;
    };
  }, [router]);

  useEffect(() => {
    try {
      if (uploadedFiles.length > 0) {
        sessionStorage.setItem(
          DRAFT_STORAGE_KEY,
          JSON.stringify({ uploadedFiles, color, copies })
        );
      } else {
        sessionStorage.removeItem(DRAFT_STORAGE_KEY);
      }
    } catch {
      // Ignore storage quota issues
    }
  }, [uploadedFiles, color, copies]);

  useEffect(() => {
    if (uploadedFiles.length === 0) return;
    const mode =
      process.env.NEXT_PUBLIC_CASHFREE_MODE === "production"
        ? "production"
        : "sandbox";
    void getCashfreeSdk(mode).catch(() => {});
  }, [uploadedFiles.length, getCashfreeSdk]);

  useEffect(() => {
    if (!creatingOrder) return;
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [creatingOrder]);

  const handleFiles = useCallback(
    async (fileList: FileList | File[]) => {
      setError(null);
      const incoming = Array.from(fileList);
      if (incoming.length === 0) return;

      const slotsLeft = MAX_FILES_PER_ORDER - uploadedFiles.length;
      if (slotsLeft <= 0) {
        setError(`Maximum ${MAX_FILES_PER_ORDER} PDFs allowed per order.`);
        return;
      }

      const selected = incoming.slice(0, slotsLeft);
      if (incoming.length > slotsLeft) {
        setError(
          `Only ${slotsLeft} more PDF(s) can be added (limit ${MAX_FILES_PER_ORDER} per order).`
        );
      }

      const maxBytes = rates.maxFileMb * 1024 * 1024;
      const validFiles: File[] = [];

      for (const file of selected) {
        const isPdf =
          file.type === "application/pdf" ||
          file.name.toLowerCase().endsWith(".pdf");
        if (!isPdf) {
          setError(`"${file.name}" is not a PDF file.`);
          continue;
        }
        if (file.size > maxBytes) {
          setError(`"${file.name}" exceeds the ${rates.maxFileMb} MB limit.`);
          continue;
        }
        validFiles.push(file);
      }

      if (validFiles.length === 0) return;

      setUploadProgress({ done: 0, total: validFiles.length });
      const newlyUploaded: UploadedFileMeta[] = [];

      try {
        for (let i = 0; i < validFiles.length; i++) {
          const file = validFiles[i];
          const formData = new FormData();
          formData.append("file", file);

          const res = await fetch("/api/upload", {
            method: "POST",
            body: formData,
          });
          const rawText = await res.text();
          let data: {
            error?: string;
            fileKey?: string;
            originalName?: string;
            pages?: number;
            sizeBytes?: number;
          } = {};
          try {
            data = JSON.parse(rawText);
          } catch {
            // Non-JSON response (e.g. 413/502)
          }
          if (!res.ok || !data.fileKey || !data.pages) {
            setError(
              data.error ||
                `Failed to upload "${file.name}" (HTTP ${res.status}).`
            );
          } else {
            newlyUploaded.push({
              fileKey: data.fileKey,
              originalName: data.originalName || file.name,
              totalPages: data.pages,
              sizeBytes: data.sizeBytes ?? file.size,
              pageMode: "all",
              pageRangeInput: `1-${data.pages}`,
            });
          }
          setUploadProgress({ done: i + 1, total: validFiles.length });
        }

        if (newlyUploaded.length > 0) {
          sessionStorage.removeItem(PENDING_ORDER_KEY);
          setPendingOrder(null);
          setUploadedFiles((prev) =>
            [...prev, ...newlyUploaded].slice(0, MAX_FILES_PER_ORDER)
          );
        }
      } catch {
        setError("Network error while uploading PDFs. Please try again.");
      } finally {
        setUploadProgress(null);
        if (fileInputRef.current) {
          fileInputRef.current.value = "";
        }
      }
    },
    [rates.maxFileMb, uploadedFiles.length]
  );

  const onDrop = useCallback(
    (e: React.DragEvent<HTMLDivElement>) => {
      e.preventDefault();
      setIsDragging(false);
      if (e.dataTransfer.files?.length) {
        void handleFiles(e.dataTransfer.files);
      }
    },
    [handleFiles]
  );

  const updateFile = (
    index: number,
    patch: Partial<Pick<UploadedFileMeta, "pageMode" | "pageRangeInput">>
  ) => {
    setUploadedFiles((prev) =>
      prev.map((item, idx) => (idx === index ? { ...item, ...patch } : item))
    );
    sessionStorage.removeItem(PENDING_ORDER_KEY);
    setPendingOrder(null);
    setError(null);
  };

  const applyOddOrEven = (index: number, totalPages: number, parity: "odd" | "even") => {
    const pages: number[] = [];
    for (let p = 1; p <= totalPages; p++) {
      if (parity === "odd" && p % 2 === 1) pages.push(p);
      if (parity === "even" && p % 2 === 0) pages.push(p);
    }
    updateFile(index, {
      pageMode: "custom",
      pageRangeInput: formatPageRanges(pages),
    });
  };

  const toggleSinglePageChip = (
    index: number,
    file: UploadedFileMeta,
    currentSet: Set<number>,
    pageNum: number
  ) => {
    const next = new Set(currentSet);
    if (next.has(pageNum)) {
      if (next.size <= 1) return; // Keep at least 1 page selected
      next.delete(pageNum);
    } else {
      next.add(pageNum);
    }
    const sorted = Array.from(next).sort((a, b) => a - b);
    if (sorted.length === file.totalPages) {
      updateFile(index, {
        pageMode: "all",
        pageRangeInput: `1-${file.totalPages}`,
      });
    } else {
      updateFile(index, {
        pageMode: "custom",
        pageRangeInput: formatPageRanges(sorted),
      });
    }
  };

  const launchCashfreeCheckout = useCallback(
    async (orderDraft: PendingOrderDraft) => {
      setCreatingOrder(true);
      setError(null);

      try {
        const cashfree = await getCashfreeSdk(orderDraft.cashfreeMode);
        const result = await cashfree.checkout({
          paymentSessionId: orderDraft.paymentSessionId,
          redirectTarget: "_modal",
        });

        if (result?.error) {
          setCreatingOrder(false);
          setError(
            result.error.message ||
              "Payment window was closed. You can resume payment below."
          );
          return;
        }

        router.push(`/order/${orderDraft.orderId}`);
      } catch {
        setCreatingOrder(false);
        setError("Could not open Cashfree checkout. Please try again.");
      }
    },
    [getCashfreeSdk, router]
  );

  const evaluatedFiles = uploadedFiles.map((f) => ({
    file: f,
    ...evaluateFileSelection(f),
  }));
  const hasInvalidPageSelection = evaluatedFiles.some(
    (e) => e.rangeError !== null
  );
  const totalSelectedPages = evaluatedFiles.reduce(
    (sum, e) => sum + e.selectedPages,
    0
  );

  const activeRatePaise = color ? rates.colorRatePaise : rates.bwRatePaise;
  const totalAmountPaise = totalSelectedPages * activeRatePaise * copies;

  const handlePayAndPrint = async () => {
    if (uploadedFiles.length === 0) {
      setError("Please upload at least 1 PDF document.");
      return;
    }

    const firstInvalid = evaluatedFiles.find((e) => e.rangeError !== null);
    if (firstInvalid) {
      setError(
        `${firstInvalid.file.originalName}: ${firstInvalid.rangeError}`
      );
      return;
    }

    if (pendingOrder && pendingOrder.amountPaise === totalAmountPaise) {
      await launchCashfreeCheckout(pendingOrder);
      return;
    }

    setError(null);
    setCreatingOrder(true);

    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          files: evaluatedFiles.map((e) => ({
            fileKey: e.file.fileKey,
            originalName: e.file.originalName,
            totalPages: e.file.totalPages,
            pageRange: e.normalizedRange,
          })),
          copies,
          color,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Unable to create order.");
        setCreatingOrder(false);
        return;
      }

      const draft: PendingOrderDraft = {
        orderId: data.orderId,
        pickupCode: data.pickupCode,
        paymentSessionId: data.paymentSessionId,
        cashfreeMode:
          data.cashfreeMode === "production" ? "production" : "sandbox",
        amountPaise: data.amountPaise,
      };

      sessionStorage.setItem(PENDING_ORDER_KEY, JSON.stringify(draft));
      setPendingOrder(draft);

      await launchCashfreeCheckout(draft);
    } catch {
      setError("Could not start checkout. Please try again.");
      setCreatingOrder(false);
    }
  };

  const removeFile = (index: number) => {
    setUploadedFiles((prev) => prev.filter((_, i) => i !== index));
    sessionStorage.removeItem(PENDING_ORDER_KEY);
    setPendingOrder(null);
    setError(null);
  };

  const discardPendingOrder = () => {
    setPendingOrder(null);
    setError(null);
    try {
      sessionStorage.removeItem(PENDING_ORDER_KEY);
    } catch {
      // Ignore storage issues
    }
  };

  return (
    <div id="upload-card" className="relative mx-auto w-full max-w-[480px]">
      {/* Two tilted paper sheets behind the upload card */}
      <div
        aria-hidden="true"
        className="pointer-events-none hidden sm:block absolute inset-0 -rotate-3 translate-y-1.5 rounded-[26px] bg-white/80 border border-black/[0.08] shadow-[0_18px_40px_-24px_rgba(0,0,0,0.18)]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none hidden sm:block absolute inset-0 rotate-2 translate-y-1 rounded-[26px] bg-[#faf9f5] border border-black/[0.08] shadow-[0_18px_40px_-24px_rgba(0,0,0,0.15)]"
      />

      {/* Main center card */}
      <div className="relative rounded-[24px] sm:rounded-[26px] paper-card p-4 sm:p-7">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <span className="text-[11px] sm:text-xs font-medium uppercase tracking-[0.14em] text-[#555555]">
            Instant Print Order
          </span>
          <span className="rounded-full bg-[#f4f3ef] border border-black/[0.07] px-2.5 py-0.5 text-[11px] font-medium text-[#555555]">
            Up to {MAX_FILES_PER_ORDER} PDFs · {rates.maxFileMb} MB
          </span>
        </div>

        {/* Recovery banner if page was reloaded during payment */}
        {pendingOrder && (
          <div className="mb-4 rounded-2xl border border-black/15 bg-[#f4f3ef] p-3.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-[#111111]">
                Pending payment · {pendingOrder.pickupCode}
              </span>
              <button
                type="button"
                onClick={discardPendingOrder}
                className="text-[11px] text-[#555555] underline hover:text-[#111111]"
              >
                New order
              </button>
            </div>
            <p className="mt-1 text-[#555555]">
              Session saved ({formatRupees(pendingOrder.amountPaise)}). Resume
              checkout or check status.
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void launchCashfreeCheckout(pendingOrder)}
                disabled={creatingOrder}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#111111] px-3.5 py-1.5 text-[11px] font-medium text-[#f4f3ef] hover:bg-black/85 transition"
              >
                <RotateCcw className="h-3 w-3" />
                Resume Payment
              </button>
              <button
                type="button"
                onClick={() => router.push(`/order/${pendingOrder.orderId}`)}
                className="rounded-full border border-black/15 bg-white px-3.5 py-1.5 text-[11px] font-medium text-[#111111] hover:bg-white/70 transition"
              >
                Check Status
              </button>
            </div>
          </div>
        )}

        <input
          ref={fileInputRef}
          type="file"
          multiple
          accept="application/pdf,.pdf"
          className="hidden"
          onChange={(e) => {
            if (e.target.files?.length) {
              void handleFiles(e.target.files);
            }
          }}
        />

        {/* Drop zone */}
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={onDrop}
          onClick={() =>
            !uploading &&
            uploadedFiles.length < MAX_FILES_PER_ORDER &&
            fileInputRef.current?.click()
          }
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          className={`group cursor-pointer rounded-[20px] sm:rounded-[22px] border border-dashed text-center transition ${
            uploadedFiles.length === 0 ? "p-6 sm:p-7" : "p-3.5 sm:p-4"
          } ${
            isDragging
              ? "border-[#111111] bg-[#f4f3ef]"
              : "border-black/20 bg-[#f4f3ef]/60 hover:bg-[#f4f3ef] hover:border-black/35"
          }`}
        >
          <div
            className={`mx-auto flex items-center justify-center rounded-full bg-white border border-black/[0.08] shadow-xs group-hover:scale-105 transition ${
              uploadedFiles.length === 0 ? "mb-3 h-11 w-11" : "mb-1.5 h-8 w-8"
            }`}
          >
            {uploading ? (
              <Loader2 className="h-4 w-4 animate-spin text-[#111111]" />
            ) : (
              <UploadCloud className="h-4 w-4 text-[#111111]" />
            )}
          </div>
          <p className="text-sm font-medium text-[#111111]">
            {uploading
              ? `Counting pages (${uploadProgress.done}/${uploadProgress.total})...`
              : uploadedFiles.length === 0
                ? "Drop up to 10 PDFs here"
                : uploadedFiles.length < MAX_FILES_PER_ORDER
                  ? `Add more PDFs (${uploadedFiles.length}/${MAX_FILES_PER_ORDER})`
                  : `Maximum ${MAX_FILES_PER_ORDER} PDFs added`}
          </p>
          {uploadedFiles.length === 0 && (
            <p className="mt-1 text-xs text-[#555555]">
              {uploading
                ? "Uploading securely & analyzing pages"
                : "Select multiple PDFs or add one by one"}
            </p>
          )}
        </div>

        {/* Uploaded files list with visual page picker */}
        {evaluatedFiles.length > 0 && (
          <div className="mt-3 max-h-[340px] overflow-y-auto space-y-3 pr-0.5">
            {evaluatedFiles.map(
              (
                {
                  file,
                  selectedPages,
                  selectedSet,
                  normalizedRange,
                  rangeError,
                },
                idx
              ) => {
                const showChips = file.totalPages <= MAX_VISUAL_PAGE_CHIPS;
                return (
                  <div
                    key={`${file.fileKey}-${idx}`}
                    className="rounded-2xl border border-black/[0.08] bg-[#f4f3ef]/75 p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-xl bg-[#111111] text-[11px] font-semibold text-[#f4f3ef]">
                          {idx + 1}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-xs font-medium text-[#111111] flex items-center gap-1.5">
                            <FileText className="h-3 w-3 shrink-0 text-[#555555]" />
                            <span className="truncate">
                              {file.originalName}
                            </span>
                          </p>
                          <p className="text-[11px] text-[#555555]">
                            {rangeError
                              ? `${file.totalPages} total pages`
                              : file.pageMode === "custom"
                                ? `Printing ${selectedPages}/${file.totalPages} pages (${normalizedRange})`
                                : `${file.totalPages} ${
                                    file.totalPages === 1 ? "page" : "pages"
                                  } · All`}
                            {file.sizeBytes > 0
                              ? ` · ${(file.sizeBytes / (1024 * 1024)).toFixed(
                                  2
                                )} MB`
                              : ""}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeFile(idx)}
                        aria-label={`Remove ${file.originalName}`}
                        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-black/[0.08] bg-white text-[#555555] hover:text-[#111111] transition"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {/* Interactive page selector */}
                    {file.totalPages > 1 && (
                      <div className="pt-2 border-t border-black/[0.06] space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-medium text-[#555555]">
                            Which pages to print?
                          </span>
                          <div className="inline-flex flex-wrap rounded-full bg-white p-0.5 border border-black/[0.08]">
                            <button
                              type="button"
                              onClick={() =>
                                updateFile(idx, {
                                  pageMode: "all",
                                  pageRangeInput: `1-${file.totalPages}`,
                                })
                              }
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition ${
                                file.pageMode === "all"
                                  ? "bg-[#111111] text-[#f4f3ef]"
                                  : "text-[#555555] hover:text-[#111111]"
                              }`}
                            >
                              All
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                applyOddOrEven(idx, file.totalPages, "odd")
                              }
                              className="rounded-full px-2 py-0.5 text-[11px] font-medium text-[#555555] hover:text-[#111111] transition"
                            >
                              Odd
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                applyOddOrEven(idx, file.totalPages, "even")
                              }
                              className="rounded-full px-2 py-0.5 text-[11px] font-medium text-[#555555] hover:text-[#111111] transition"
                            >
                              Even
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                updateFile(idx, {
                                  pageMode: "custom",
                                  pageRangeInput:
                                    file.pageRangeInput ||
                                    `1-${file.totalPages}`,
                                })
                              }
                              className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium transition ${
                                file.pageMode === "custom"
                                  ? "bg-[#111111] text-[#f4f3ef]"
                                  : "text-[#555555] hover:text-[#111111]"
                              }`}
                            >
                              Custom
                            </button>
                          </div>
                        </div>

                        {/* Tappable page number chips for PDFs up to 24 pages */}
                        {showChips && (
                          <div className="flex flex-wrap gap-1">
                            {Array.from(
                              { length: file.totalPages },
                              (_, i) => i + 1
                            ).map((pageNum) => {
                              const isSelected = selectedSet.has(pageNum);
                              return (
                                <button
                                  key={pageNum}
                                  type="button"
                                  onClick={() =>
                                    toggleSinglePageChip(
                                      idx,
                                      file,
                                      selectedSet,
                                      pageNum
                                    )
                                  }
                                  aria-label={`Toggle page ${pageNum}`}
                                  aria-pressed={isSelected}
                                  className={`h-6 min-w-[26px] px-1.5 rounded-lg text-[11px] font-medium tabular-nums transition border ${
                                    isSelected
                                      ? "bg-[#111111] text-[#f4f3ef] border-[#111111]"
                                      : "bg-white text-[#555555] border-black/[0.08] hover:border-black/30"
                                  }`}
                                >
                                  {pageNum}
                                </button>
                              );
                            })}
                          </div>
                        )}

                        {file.pageMode === "custom" && (
                          <div>
                            <input
                              type="text"
                              value={file.pageRangeInput}
                              onChange={(e) =>
                                updateFile(idx, {
                                  pageRangeInput: e.target.value,
                                })
                              }
                              placeholder={`e.g. 1-3, 5 (max ${file.totalPages})`}
                              aria-label={`Select pages for ${file.originalName}`}
                              className={`w-full rounded-xl border bg-white px-3 py-1.5 text-xs text-[#111111] placeholder:text-[#555555]/60 focus:outline-none ${
                                rangeError
                                  ? "border-[#111111]"
                                  : "border-black/[0.1] focus:border-[#111111]"
                              }`}
                            />
                            {rangeError && (
                              <p className="mt-1 text-[11px] font-medium text-[#111111]">
                                {rangeError}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              }
            )}
          </div>
        )}

        {/* Color vs B/W toggle */}
        <div className="mt-4 sm:mt-5">
          <label className="block text-xs font-medium text-[#555555] mb-2">
            Print Mode
          </label>
          <div className="grid grid-cols-2 gap-1.5 rounded-full bg-[#f4f3ef] p-1 border border-black/[0.06]">
            <button
              type="button"
              onClick={() => setColor(false)}
              className={`rounded-full py-2 px-2.5 text-xs sm:text-sm font-medium transition ${
                !color
                  ? "bg-[#111111] text-[#f4f3ef] shadow-xs"
                  : "text-[#555555] hover:text-[#111111]"
              }`}
            >
              B/W · {formatRupees(rates.bwRatePaise)}/pg
            </button>
            <button
              type="button"
              onClick={() => setColor(true)}
              className={`rounded-full py-2 px-2.5 text-xs sm:text-sm font-medium transition ${
                color
                  ? "bg-[#111111] text-[#f4f3ef] shadow-xs"
                  : "text-[#555555] hover:text-[#111111]"
              }`}
            >
              Color · {formatRupees(rates.colorRatePaise)}/pg
            </button>
          </div>
        </div>

        {/* Copies stepper */}
        <div className="mt-4 flex items-center justify-between rounded-[18px] sm:rounded-[20px] border border-black/[0.08] bg-[#f4f3ef]/50 px-3.5 sm:px-4 py-2.5">
          <div>
            <span className="text-sm font-medium text-[#111111]">Copies</span>
            <p className="text-[11px] sm:text-xs text-[#555555]">
              Sets of selected pages
            </p>
          </div>
          <div className="flex items-center gap-1.5 sm:gap-2">
            <button
              type="button"
              onClick={() => setCopies((c) => Math.max(1, c - 1))}
              disabled={copies <= 1}
              aria-label="Decrease copies"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-black/[0.08] bg-white text-[#111111] disabled:opacity-40 hover:bg-[#f4f3ef] transition"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <input
              type="number"
              min={1}
              max={100}
              value={copies}
              onChange={(e) => {
                const val = Number.parseInt(e.target.value, 10);
                if (Number.isFinite(val)) {
                  setCopies(Math.min(100, Math.max(1, val)));
                }
              }}
              aria-label="Number of copies"
              className="w-10 sm:w-12 text-center bg-transparent text-sm font-semibold text-[#111111] focus:outline-none"
            />
            <button
              type="button"
              onClick={() => setCopies((c) => Math.min(100, c + 1))}
              disabled={copies >= 100}
              aria-label="Increase copies"
              className="flex h-8 w-8 items-center justify-center rounded-full border border-black/[0.08] bg-white text-[#111111] disabled:opacity-40 hover:bg-[#f4f3ef] transition"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        {/* Price summary */}
        <div className="mt-4 flex items-center justify-between gap-2 border-t border-black/[0.08] pt-4">
          <div className="min-w-0">
            <p className="text-xs text-[#555555]">Price summary</p>
            <p className="text-xs sm:text-sm font-medium text-[#111111] truncate">
              {uploadedFiles.length > 0
                ? `${totalSelectedPages} ${
                    totalSelectedPages === 1 ? "page" : "pages"
                  } (${uploadedFiles.length} ${
                    uploadedFiles.length === 1 ? "file" : "files"
                  }) × ${formatRupees(activeRatePaise)}${
                    copies > 1 ? ` × ${copies}` : ""
                  }`
                : `pages × ${formatRupees(activeRatePaise)}`}
            </p>
          </div>
          <div className="text-right shrink-0">
            <span className="text-2xl font-semibold tracking-tight text-[#111111]">
              {uploadedFiles.length > 0 ? formatRupees(totalAmountPaise) : "₹0"}
            </span>
          </div>
        </div>

        {error && (
          <div className="mt-4 flex items-start gap-2 rounded-2xl border border-black/15 bg-[#f4f3ef] px-3.5 py-2.5 text-xs text-[#111111]">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <button
          type="button"
          onClick={handlePayAndPrint}
          disabled={
            uploadedFiles.length === 0 ||
            uploading ||
            creatingOrder ||
            hasInvalidPageSelection ||
            totalSelectedPages < 1
          }
          className="mt-5 w-full flex items-center justify-center gap-2 rounded-full bg-[#111111] px-6 py-3.5 text-sm font-medium text-[#f4f3ef] hover:bg-black/85 disabled:opacity-45 disabled:cursor-not-allowed transition shadow-[0_12px_24px_-12px_rgba(0,0,0,0.45)]"
        >
          {creatingOrder ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              Opening Cashfree...
            </>
          ) : (
            <>
              Pay &amp; Print
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </button>
      </div>
    </div>
  );
}
