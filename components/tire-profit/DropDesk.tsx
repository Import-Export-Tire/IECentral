"use client";

import { useState } from "react";
import Card from "@/components/ui/Card";
import type { AddedFile, DropSlot } from "@/lib/tire-profit/Services/integrate";

const SECTIONS: { slot: DropSlot; title: string; detail: string }[] = [
  {
    slot: "oea",
    title: "Sales",
    detail: "An OEA07V file. Sell and buy land on the activity date.",
  },
  {
    slot: "fedex",
    title: "Shipping",
    detail: "A FedEx detailed bill. Charges land on the ship date.",
  },
  {
    slot: "fees",
    title: "Fees",
    detail: "Accounting’s posted rec for Amazon, Walmart, or eBay.",
  },
  {
    slot: "claims",
    title: "Claims",
    detail: "A FedEx claims file. Paid claims are added back.",
  },
];

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function spanLabel(from: string | null, to: string | null): string {
  if (!from || !to) return "";
  const [fromYear, fromMonth, fromDay] = from.split("-");
  const [toYear, toMonth, toDay] = to.split("-");
  const start = `${MONTHS[Number(fromMonth) - 1]} ${Number(fromDay)}`;
  const end = `${MONTHS[Number(toMonth) - 1]} ${Number(toDay)}`;
  if (from === to) return `${start}, ${fromYear}`;
  if (fromYear === toYear) return `${start} – ${end}, ${fromYear}`;
  return `${start}, ${fromYear} – ${end}, ${toYear}`;
}

function FileGlyph() {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden>
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M14 3H7.5A1.5 1.5 0 0 0 6 4.5v15A1.5 1.5 0 0 0 7.5 21h9a1.5 1.5 0 0 0 1.5-1.5V8L14 3z" />
      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.75} d="M14 3v5h5" />
    </svg>
  );
}

function AddedFileRow({ file, onRemove }: { file: AddedFile; onRemove: () => void }) {
  const when = spanLabel(file.from, file.to);
  const rows = file.rows ? `${file.rows.toLocaleString("en-US")} rows` : "";
  return (
    <li className="flex items-center gap-3 rounded-2xl bg-[var(--bg-primary)] px-3 py-2.5">
      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[var(--bg-secondary)] theme-text-tertiary">
        <FileGlyph />
      </span>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium theme-text-primary" title={file.name}>
          {file.name}
        </p>
        <p className="mt-0.5 text-xs theme-text-tertiary">{[when, rows].filter(Boolean).join(" · ")}</p>
      </div>
      <button
        type="button"
        onClick={onRemove}
        className="h-8 shrink-0 rounded-full bg-[var(--bg-tertiary)] px-3 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
      >
        Remove
      </button>
    </li>
  );
}

function DropZone({
  title,
  busy,
  onFiles,
}: {
  title: string;
  busy: boolean;
  onFiles: (files: File[]) => void;
}) {
  const [over, setOver] = useState(false);
  return (
    <label
      className={`flex min-h-[7.5rem] flex-1 cursor-pointer flex-col items-center justify-center rounded-2xl border border-dashed px-4 py-5 text-center transition-colors ${
        over
          ? "border-[var(--accent-primary)] bg-[var(--accent-primary)]/5"
          : "border-[var(--border-secondary)] bg-[var(--bg-primary)] hover:bg-[var(--bg-hover)]"
      }`}
      onDragOver={(event) => {
        event.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault();
        setOver(false);
        const files = Array.from(event.dataTransfer.files || []);
        if (files.length) onFiles(files);
      }}
    >
      <input
        type="file"
        accept=".csv,.txt,.xlsx,.xls"
        multiple
        className="hidden"
        onChange={(event) => {
          const files = Array.from(event.target.files || []);
          if (files.length) onFiles(files);
          event.target.value = "";
        }}
      />
      <p className="text-sm font-medium theme-text-primary">
        {busy ? "Reading…" : (
          <>
            <span className="sm:hidden">Tap to add a {title.toLowerCase()} file</span>
            <span className="hidden sm:inline">Drop a {title.toLowerCase()} file</span>
          </>
        )}
      </p>
      <p className="mt-1 text-xs theme-text-tertiary">CSV or Excel. You can add more than one.</p>
    </label>
  );
}

export default function DropDesk({
  files,
  onChange,
  onOpenProfit,
}: {
  files: AddedFile[];
  onChange: (files: AddedFile[]) => void;
  onOpenProfit: () => void;
}) {
  const [busy, setBusy] = useState<DropSlot | "">("");
  const [errors, setErrors] = useState<Record<DropSlot, string>>({ oea: "", fedex: "", fees: "", claims: "" });

  async function take(slot: DropSlot, incoming: File[]) {
    setBusy(slot);
    setErrors((prev) => ({ ...prev, [slot]: "" }));
    let next = files;
    const problems: string[] = [];
    for (const file of incoming) {
      try {
        const body = new FormData();
        body.set("slot", slot);
        body.set("file", file);
        const response = await fetch("/api/tire-profit/additions", { method: "POST", body });
        const payload = (await response.json()) as { files?: AddedFile[]; error?: string };
        if (!response.ok || !payload.files) throw new Error(payload.error || "Couldn't add that file.");
        next = payload.files;
      } catch (error) {
        problems.push(error instanceof Error ? error.message : String(error));
      }
    }
    onChange(next);
    if (problems.length) setErrors((prev) => ({ ...prev, [slot]: problems[0] }));
    setBusy("");
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto sm:overflow-hidden">
      <div className="mx-auto flex min-h-0 w-full max-w-5xl flex-1 flex-col gap-4 px-1 pb-[max(1rem,env(safe-area-inset-bottom))] sm:px-2">
        <div className="shrink-0 text-center">
          <h2 className="text-lg font-semibold theme-text-primary">Add files to the history</h2>
          {files.length ? (
            <div className="mt-3 inline-flex max-w-full flex-wrap items-center justify-center gap-2 rounded-2xl border theme-border-secondary bg-[var(--bg-secondary)] px-3 py-2">
              <p className="text-sm font-medium theme-text-primary">
                {files.length === 1 ? "1 file added" : `${files.length} files added`}
              </p>
              <span className="hidden text-xs theme-text-tertiary sm:inline">Included with the rest of the history.</span>
              <button
                type="button"
                onClick={onOpenProfit}
                className="h-8 shrink-0 rounded-full bg-[var(--bg-tertiary)] px-3 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
              >
                See it in Profit
              </button>
            </div>
          ) : null}
        </div>

        <div className="grid min-h-0 flex-1 grid-cols-1 gap-4 auto-rows-auto sm:auto-rows-fr sm:grid-cols-2">
          {SECTIONS.map((section) => {
            const added = files.filter((file) => file.slot === section.slot);
            return (
              <Card
                key={section.slot}
                padding="sm"
                className="flex h-full min-h-0 flex-col overflow-hidden rounded-2xl border theme-border-secondary bg-[var(--bg-secondary)]"
              >
                <div className="shrink-0">
                  <h3 className="text-base font-semibold theme-text-primary">{section.title}</h3>
                  <p className="mt-0.5 text-sm theme-text-secondary">{section.detail}</p>
                </div>
                {added.length ? (
                  <ul className="mt-3 max-h-28 shrink-0 space-y-2 overflow-y-auto sm:max-h-32">
                    {added.map((file) => (
                      <AddedFileRow
                        key={file.id}
                        file={file}
                        onRemove={async () => {
                          const response = await fetch(`/api/tire-profit/additions?id=${encodeURIComponent(file.id)}`, {
                            method: "DELETE",
                          });
                          const payload = (await response.json()) as { files?: AddedFile[] };
                          onChange(payload.files || files.filter((item) => item.id !== file.id));
                        }}
                      />
                    ))}
                  </ul>
                ) : null}
                <div className="mt-3 flex min-h-0 flex-1 flex-col">
                  <DropZone title={section.title} busy={busy === section.slot} onFiles={(list) => take(section.slot, list)} />
                </div>
                {errors[section.slot] ? <p className="mt-2 shrink-0 text-sm text-red-500">{errors[section.slot]}</p> : null}
              </Card>
            );
          })}
        </div>
      </div>
    </div>
  );
}
