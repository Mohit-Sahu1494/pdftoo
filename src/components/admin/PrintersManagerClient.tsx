"use client";

import { useState } from "react";
import {
  Plus,
  RefreshCw,
  Pencil,
  Trash2,
  Check,
  X,
  AlertCircle,
  Printer,
  PauseCircle,
  PlayCircle,
} from "lucide-react";
import { formatIstDateTime } from "@/lib/timezone";

export interface PrinterDetailRow {
  id: string;
  name: string;
  capability: "bw" | "color" | "both";
  paperSize: string;
  description: string;
  isActive: boolean;
  lastSeenAt: string;
  printingCount: number;
  printedTodayCount: number;
  failedCount: number;
  activeJobCode: string | null;
}

const CAPABILITY_LABEL: Record<
  PrinterDetailRow["capability"],
  { title: string; rule: string }
> = {
  bw: {
    title: "B/W only",
    rule: "Prints only Black & White PDFs",
  },
  color: {
    title: "Color only",
    rule: "Prints only Color PDFs",
  },
  both: {
    title: "B/W & Color",
    rule: "Prints both B/W and Color PDFs",
  },
};

export function PrintersManagerClient({
  initialPrinters,
}: {
  initialPrinters: PrinterDetailRow[];
}) {
  const [printers, setPrinters] = useState<PrinterDetailRow[]>(initialPrinters);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Add printer form state
  const [showAddForm, setShowAddForm] = useState(initialPrinters.length === 0);
  const [newId, setNewId] = useState("");
  const [newName, setNewName] = useState("");
  const [newCapability, setNewCapability] = useState<"bw" | "color" | "both">(
    "bw"
  );
  const [newPaperSize, setNewPaperSize] = useState("A4");
  const [newDescription, setNewDescription] = useState("");
  const [savingNew, setSavingNew] = useState(false);

  // Edit state
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState("");
  const [editCapability, setEditCapability] = useState<"bw" | "color" | "both">(
    "both"
  );
  const [editPaperSize, setEditPaperSize] = useState("A4");
  const [editDescription, setEditDescription] = useState("");
  const [savingEdit, setSavingEdit] = useState(false);

  const refreshPrinters = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/printers", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setPrinters(data.printers || []);
      }
    } finally {
      setLoading(false);
    }
  };

  const handleAddPrinter = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSavingNew(true);
    try {
      const res = await fetch("/api/admin/printers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: newId.trim(),
          name: newName.trim(),
          capability: newCapability,
          paperSize: newPaperSize.trim() || "A4",
          description: newDescription.trim(),
          isActive: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not add printer.");
        return;
      }

      setNewId("");
      setNewName("");
      setNewCapability("bw");
      setNewPaperSize("A4");
      setNewDescription("");
      setShowAddForm(false);
      await refreshPrinters();
    } catch {
      setError("Network error while adding printer.");
    } finally {
      setSavingNew(false);
    }
  };

  const startEdit = (p: PrinterDetailRow) => {
    setError(null);
    setEditingId(p.id);
    setEditName(p.name);
    setEditCapability(p.capability);
    setEditPaperSize(p.paperSize || "A4");
    setEditDescription(p.description || "");
  };

  const handleSaveEdit = async (id: string) => {
    setError(null);
    setSavingEdit(true);
    try {
      const res = await fetch(`/api/admin/printers/${encodeURIComponent(id)}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName.trim(),
          capability: editCapability,
          paperSize: editPaperSize.trim() || "A4",
          description: editDescription.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Could not update printer.");
        return;
      }
      setEditingId(null);
      await refreshPrinters();
    } catch {
      setError("Network error while updating printer.");
    } finally {
      setSavingEdit(false);
    }
  };

  const handleToggleActive = async (p: PrinterDetailRow) => {
    setError(null);
    try {
      const res = await fetch(
        `/api/admin/printers/${encodeURIComponent(p.id)}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ isActive: !p.isActive }),
        }
      );
      if (res.ok) {
        await refreshPrinters();
      }
    } catch {
      setError("Could not update printer status.");
    }
  };

  const handleDelete = async (id: string) => {
    setError(null);
    try {
      const res = await fetch(`/api/admin/printers/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      if (res.ok) {
        await refreshPrinters();
      }
    } catch {
      setError("Could not remove printer.");
    }
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#555555]">
            Printer Routing &amp; Capabilities
          </p>
          <h1 className="mt-1 font-serif text-4xl sm:text-5xl text-[#111111] leading-none">
            Shop <span className="italic">printers.</span>
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void refreshPrinters()}
            className="inline-flex items-center gap-2 rounded-full border border-black/[0.08] bg-white px-4 py-2 text-xs font-medium text-[#111111] hover:bg-white/75 transition"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
            />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-full bg-[#111111] px-4 py-2 text-xs font-medium text-[#f4f3ef] hover:bg-black/85 transition"
          >
            {showAddForm ? <X className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
            {showAddForm ? "Close" : "Add printer"}
          </button>
        </div>
      </div>

      {/* Routing Rules Summary */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        {(["bw", "color", "both"] as const).map((cap) => (
          <div
            key={cap}
            className="rounded-[20px] bg-white border border-black/[0.08] px-4 py-3.5 flex items-center justify-between gap-3"
          >
            <div>
              <p className="text-xs font-semibold text-[#111111]">
                {CAPABILITY_LABEL[cap].title}
              </p>
              <p className="text-[11px] text-[#555555]">
                {CAPABILITY_LABEL[cap].rule}
              </p>
            </div>
            <span className="rounded-full bg-[#f4f3ef] border border-black/[0.06] px-2.5 py-0.5 text-[10px] font-semibold uppercase text-[#111111]">
              {cap}
            </span>
          </div>
        ))}
      </div>

      {error && (
        <div className="flex items-center gap-2 rounded-2xl border border-black/15 bg-white px-4 py-3 text-xs text-[#111111]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Add Printer Form */}
      {showAddForm && (
        <form
          onSubmit={handleAddPrinter}
          className="rounded-[24px] paper-card p-5 sm:p-7 space-y-5"
        >
          <div>
            <h2 className="font-serif text-2xl text-[#111111]">
              Add new <span className="italic">printer.</span>
            </h2>
            <p className="text-xs text-[#555555]">
              Set the Printer ID to match <code className="font-mono">PRINTER_ID</code>{" "}
              (or <code className="font-mono">PRINTERS</code>) in{" "}
              <code className="font-mono">print-agent/.env</code>.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div>
              <label
                htmlFor="newPrinterId"
                className="block text-xs font-medium text-[#555555] mb-1.5"
              >
                Printer ID (Agent key)
              </label>
              <input
                id="newPrinterId"
                type="text"
                required
                value={newId}
                onChange={(e) => setNewId(e.target.value)}
                placeholder="e.g. hp-bw-1"
                className="w-full rounded-2xl border border-black/[0.1] bg-[#f4f3ef]/60 px-4 py-2.5 text-sm text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="newPrinterName"
                className="block text-xs font-medium text-[#555555] mb-1.5"
              >
                Display / Windows Printer Name
              </label>
              <input
                id="newPrinterName"
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. HP LaserJet Pro M126"
                className="w-full rounded-2xl border border-black/[0.1] bg-[#f4f3ef]/60 px-4 py-2.5 text-sm text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
              />
            </div>

            <div>
              <label
                htmlFor="newPaperSize"
                className="block text-xs font-medium text-[#555555] mb-1.5"
              >
                Paper Size / Tray
              </label>
              <input
                id="newPaperSize"
                type="text"
                value={newPaperSize}
                onChange={(e) => setNewPaperSize(e.target.value)}
                placeholder="e.g. A4 (80gsm)"
                className="w-full rounded-2xl border border-black/[0.1] bg-[#f4f3ef]/60 px-4 py-2.5 text-sm text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
            <div>
              <span className="block text-xs font-medium text-[#555555] mb-2">
                What should this printer print?
              </span>
              <div className="grid grid-cols-3 gap-1.5 rounded-full bg-[#f4f3ef] p-1 border border-black/[0.06]">
                {(["bw", "color", "both"] as const).map((cap) => (
                  <button
                    key={cap}
                    type="button"
                    onClick={() => setNewCapability(cap)}
                    className={`rounded-full py-2 px-2 text-xs font-medium transition ${
                      newCapability === cap
                        ? "bg-[#111111] text-[#f4f3ef]"
                        : "text-[#555555] hover:text-[#111111]"
                    }`}
                  >
                    {CAPABILITY_LABEL[cap].title}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label
                htmlFor="newDescription"
                className="block text-xs font-medium text-[#555555] mb-1.5"
              >
                Details / Notes (what to print here)
              </label>
              <input
                id="newDescription"
                type="text"
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="e.g. Assignments, notes, and text-only B/W PDFs on Counter 1"
                className="w-full rounded-2xl border border-black/[0.1] bg-[#f4f3ef]/60 px-4 py-2.5 text-sm text-[#111111] focus:border-[#111111] focus:bg-white focus:outline-none"
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button
              type="submit"
              disabled={savingNew}
              className="rounded-full bg-[#111111] px-6 py-2.5 text-xs sm:text-sm font-medium text-[#f4f3ef] hover:bg-black/85 disabled:opacity-50 transition"
            >
              {savingNew ? "Saving..." : "Save printer"}
            </button>
          </div>
        </form>
      )}

      {/* Printers List */}
      {printers.length === 0 ? (
        <div className="rounded-[24px] paper-card p-10 text-center">
          <Printer className="mx-auto h-7 w-7 text-[#555555] mb-3" />
          <p className="font-serif text-2xl text-[#111111]">
            No printers configured yet.
          </p>
          <p className="mt-1 text-xs text-[#555555]">
            Add a printer above or start the Print Agent to auto-register your
            shop printers.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {printers.map((p) => {
            const isEditing = editingId === p.id;
            const capMeta = CAPABILITY_LABEL[p.capability];

            return (
              <div
                key={p.id}
                className="rounded-[24px] paper-card p-5 sm:p-6 flex flex-col justify-between gap-4"
              >
                {isEditing ? (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-semibold text-[#555555]">
                        ID: {p.id}
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="text-xs text-[#555555] hover:text-[#111111]"
                      >
                        Cancel
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        placeholder="Printer name"
                        className="rounded-2xl border border-black/[0.1] bg-[#f4f3ef]/60 px-3.5 py-2 text-sm focus:border-[#111111] focus:bg-white focus:outline-none"
                      />
                      <input
                        type="text"
                        value={editPaperSize}
                        onChange={(e) => setEditPaperSize(e.target.value)}
                        placeholder="Paper size (e.g. A4)"
                        className="rounded-2xl border border-black/[0.1] bg-[#f4f3ef]/60 px-3.5 py-2 text-sm focus:border-[#111111] focus:bg-white focus:outline-none"
                      />
                    </div>

                    <div className="grid grid-cols-3 gap-1.5 rounded-full bg-[#f4f3ef] p-1 border border-black/[0.06]">
                      {(["bw", "color", "both"] as const).map((cap) => (
                        <button
                          key={cap}
                          type="button"
                          onClick={() => setEditCapability(cap)}
                          className={`rounded-full py-1.5 text-xs font-medium transition ${
                            editCapability === cap
                              ? "bg-[#111111] text-[#f4f3ef]"
                              : "text-[#555555] hover:text-[#111111]"
                          }`}
                        >
                          {CAPABILITY_LABEL[cap].title}
                        </button>
                      ))}
                    </div>

                    <input
                      type="text"
                      value={editDescription}
                      onChange={(e) => setEditDescription(e.target.value)}
                      placeholder="Details / what this printer prints"
                      className="w-full rounded-2xl border border-black/[0.1] bg-[#f4f3ef]/60 px-3.5 py-2 text-xs focus:border-[#111111] focus:bg-white focus:outline-none"
                    />

                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={savingEdit}
                        onClick={() => void handleSaveEdit(p.id)}
                        className="inline-flex items-center gap-1.5 rounded-full bg-[#111111] px-4 py-1.5 text-xs font-medium text-[#f4f3ef]"
                      >
                        <Check className="h-3.5 w-3.5" />
                        {savingEdit ? "Saving..." : "Save changes"}
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <div>
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="font-serif text-2xl text-[#111111] truncate">
                            {p.name}
                          </h3>
                          <p className="font-mono text-[11px] text-[#555555]">
                            PRINTER_ID: {p.id} · Paper: {p.paperSize || "A4"}
                          </p>
                        </div>

                        <div className="flex items-center gap-1.5">
                          <span className="rounded-full bg-[#111111] text-[#f4f3ef] px-3 py-1 text-[11px] font-medium">
                            {capMeta.title}
                          </span>
                          <span
                            className={`rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                              p.isActive
                                ? "border-black/15 bg-white text-[#111111]"
                                : "border-black/10 bg-[#f4f3ef] text-[#555555]"
                            }`}
                          >
                            {p.isActive ? "Active" : "Paused"}
                          </span>
                        </div>
                      </div>

                      <div className="mt-4 rounded-2xl bg-[#f4f3ef]/75 border border-black/[0.06] px-4 py-3 text-xs space-y-1">
                        <p className="font-medium text-[#111111]">
                          What prints here: {capMeta.rule}
                        </p>
                        {p.description ? (
                          <p className="text-[#555555]">{p.description}</p>
                        ) : (
                          <p className="text-[#555555]/75">
                            No extra notes added yet. Click Edit to add tray or
                            usage notes.
                          </p>
                        )}
                      </div>
                    </div>

                    <div className="pt-3 border-t border-black/[0.08] flex flex-wrap items-center justify-between gap-3 text-xs">
                      <div className="flex flex-wrap items-center gap-3 text-[#555555]">
                        <span>
                          {p.activeJobCode
                            ? `Printing ${p.activeJobCode}`
                            : "Idle"}
                        </span>
                        <span>·</span>
                        <span>{p.printedTodayCount} printed today</span>
                        {p.failedCount > 0 && (
                          <>
                            <span>·</span>
                            <span className="font-semibold text-[#111111]">
                              {p.failedCount} failed
                            </span>
                          </>
                        )}
                      </div>

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleToggleActive(p)}
                          title={p.isActive ? "Pause printer" : "Resume printer"}
                          className="inline-flex items-center gap-1 rounded-full border border-black/[0.08] bg-white px-3 py-1 text-[11px] font-medium text-[#111111] hover:bg-[#f4f3ef] transition"
                        >
                          {p.isActive ? (
                            <>
                              <PauseCircle className="h-3 w-3" />
                              Pause
                            </>
                          ) : (
                            <>
                              <PlayCircle className="h-3 w-3" />
                              Resume
                            </>
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => startEdit(p)}
                          className="inline-flex items-center gap-1 rounded-full border border-black/[0.08] bg-white px-3 py-1 text-[11px] font-medium text-[#111111] hover:bg-[#f4f3ef] transition"
                        >
                          <Pencil className="h-3 w-3" />
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleDelete(p.id)}
                          aria-label={`Delete ${p.name}`}
                          className="inline-flex items-center justify-center rounded-full border border-black/[0.08] bg-white p-1.5 text-[#555555] hover:text-[#111111] hover:bg-[#f4f3ef] transition"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    <p className="text-[10px] text-[#555555]">
                      Last agent heartbeat: {formatIstDateTime(p.lastSeenAt)} IST
                    </p>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
