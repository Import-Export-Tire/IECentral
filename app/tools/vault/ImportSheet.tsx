"use client";

import { DragEvent, useMemo, useRef, useState } from "react";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import Warning from "@/components/ui/Warning";
import HelpTip from "@/components/ui/HelpTip";
import {
  IMPORT_SOURCES,
  friendlyParseError,
  friendlySource,
  sourceById,
  type ImportKind,
  type ImportRow,
  type ImportSource,
} from "@/lib/vault/import";
import { hostOf } from "@/lib/vault/model";
import { VaultSelect } from "./Fields";

export type ImportPreview = {
  source: string;
  rows: ImportRow[];
  team: number;
  exists: number;
  fileName: string;
};

function siteLabel(row: ImportRow) {
  return hostOf(row.url) || row.title || "Saved password";
}

function Steps({ source }: { source: ImportSource }) {
  return (
    <ol className="mt-3 space-y-2.5">
      {source.steps.map((step, index) => (
        <li key={step} className="flex items-center gap-3 text-sm theme-text-secondary">
          <span
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold"
            style={{
              background: "color-mix(in srgb, var(--accent-primary) 14%, transparent)",
              color: "var(--accent-primary)",
            }}
          >
            {index + 1}
          </span>
          <span>{step}</span>
        </li>
      ))}
    </ol>
  );
}

export default function ImportSheet({
  preview,
  message,
  busy,
  onFile,
  onConfirm,
  onClear,
}: {
  preview: ImportPreview | null;
  message: string;
  busy: "reading" | "saving" | null;
  onFile: (file: File, sourceId: string) => void;
  onConfirm: () => void;
  onClear: () => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const [kind, setKind] = useState<"all" | ImportKind>("all");
  const [sourceId, setSourceId] = useState("");
  const selected = sourceById(sourceId);
  const error = message && !preview ? friendlyParseError(message, selected?.label || "") : "";
  const origin = preview ? friendlySource(preview.source) : selected?.label || "";
  const visible = useMemo(
    () => IMPORT_SOURCES.filter((source) => kind === "all" || source.kind === kind),
    [kind],
  );
  const browsers = IMPORT_SOURCES.filter((source) => source.kind === "browser");
  const managers = IMPORT_SOURCES.filter((source) => source.kind === "manager");

  function pickSource(id: string) {
    setSourceId(id);
    if (preview) onClear();
  }

  function takeFile(file?: File) {
    if (!file || busy || !sourceId) return;
    onFile(file, sourceId);
    if (inputRef.current) inputRef.current.value = "";
  }

  function onDrop(ev: DragEvent<HTMLLabelElement>) {
    ev.preventDefault();
    setOver(false);
    takeFile(ev.dataTransfer.files?.[0]);
  }

  return (
    <div className="space-y-4">
      <Card>
        <h2 className="text-lg font-semibold theme-text-primary">Import passwords</h2>
        <p className="mt-1 text-sm theme-text-secondary">
          Pick a browser or password app below. Then drop the file it saved to add them to your personal passwords.
        </p>
      </Card>

      {preview ? (
        <Card>
          {preview.rows.length ? (
            <>
              <h3 className="text-base font-semibold theme-text-primary">
                Ready to add {preview.rows.length} password{preview.rows.length === 1 ? "" : "s"}
                {origin ? ` from ${origin}` : ""}
              </h3>
              <p className="mt-1 text-sm theme-text-secondary">
                They go in your Personal list. Company logins already in Password Vault are left alone.
              </p>
              <ul className="vault-import-list mt-3">
                {preview.rows.slice(0, 12).map((row, index) => (
                  <li key={`${row.url}-${row.username}-${index}`}>
                    <span className="font-medium theme-text-primary truncate">{siteLabel(row)}</span>
                    {row.username ? (
                      <span className="theme-text-tertiary truncate">{row.username}</span>
                    ) : null}
                  </li>
                ))}
              </ul>
              {preview.rows.length > 12 ? (
                <p className="mt-2 text-sm theme-text-tertiary">
                  And {preview.rows.length - 12} more. Passwords stay hidden.
                </p>
              ) : (
                <p className="mt-2 text-sm theme-text-tertiary">Passwords stay hidden.</p>
              )}
            </>
          ) : (
            <>
              <h3 className="text-base font-semibold theme-text-primary">Nothing new to add</h3>
              <p className="mt-1 text-sm theme-text-secondary">
                We read {preview.fileName || "your file"}. Everything in it is already in Password Vault,
                or it belongs to a company login.
              </p>
            </>
          )}
          {preview.exists || preview.team ? (
            <p className="mt-3 text-sm theme-text-secondary">
              {preview.exists ? `Skipping ${preview.exists} you already have. ` : ""}
              {preview.team
                ? `Leaving ${preview.team} company login${preview.team === 1 ? "" : "s"} alone.`
                : ""}
            </p>
          ) : null}
          <div className="mt-4 flex flex-wrap gap-2">
            {preview.rows.length ? (
              <Button variant="primary" onClick={onConfirm} disabled={!!busy} className="min-h-11 px-5">
                {busy === "saving" ? "Saving…" : "Add to Password Vault"}
              </Button>
            ) : null}
            <Button onClick={onClear} disabled={!!busy}>
              Choose a different file
            </Button>
          </div>
        </Card>
      ) : (
        <>
          <Card>
            <div className="vault-import-head">
              <div className="vault-tabs" role="tablist" aria-label="Import source type">
                {(
                  [
                    ["all", "All"],
                    ["browser", "Browsers"],
                    ["manager", "Password apps"],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={kind === id}
                    className={kind === id ? "is-on" : ""}
                    onClick={() => setKind(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <HelpTip label="About import sources" title="Where they come from">
                Pick the browser or password app that currently has the logins. That only changes
                the steps. Drop the file it downloads — CSV for most, JSON from Bitwarden if it is
                not encrypted.
              </HelpTip>
            </div>

            <div className="mt-4">
              <div className="vault-field-label">
                <span>Importing from</span>
                <HelpTip label="About this list" title="Importing from">
                  Every major browser and password app we can read is here. Choose the one you
                  exported from, then drop that same file.
                </HelpTip>
              </div>
              <VaultSelect
                className="mt-1"
                value={sourceId}
                aria-label="Importing from"
                onChange={pickSource}
              >
                <option value="">Choose a browser or password app</option>
                <optgroup label="Browsers">
                  {browsers.map((source) => (
                    <option key={source.id} value={source.id}>
                      {source.label}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Password apps">
                  {managers.map((source) => (
                    <option key={source.id} value={source.id}>
                      {source.label}
                    </option>
                  ))}
                </optgroup>
              </VaultSelect>
            </div>

            <div className="vault-import-grid mt-4">
              {visible.map((source) => (
                <button
                  key={source.id}
                  type="button"
                  className={`vault-import-pick ${sourceId === source.id ? "is-on" : ""}`}
                  aria-pressed={sourceId === source.id}
                  onClick={() => pickSource(source.id)}
                >
                  <span className="block truncate text-sm font-semibold theme-text-primary">{source.label}</span>
                  <span className="mt-0.5 block truncate text-xs theme-text-tertiary">{source.files}</span>
                </button>
              ))}
            </div>
          </Card>

          {selected ? (
            <Card>
              <h3 className="text-base font-semibold theme-text-primary">{selected.label}</h3>
              <p className="mt-1 text-sm theme-text-secondary">
                {selected.files} · {selected.hint}
              </p>
              <Steps source={selected} />
              <label
                className={`vault-drop mt-4 block cursor-pointer ${over ? "is-over" : ""} ${busy ? "is-busy" : ""}`}
                onDragEnter={(ev) => {
                  ev.preventDefault();
                  setOver(true);
                }}
                onDragOver={(ev) => {
                  ev.preventDefault();
                  setOver(true);
                }}
                onDragLeave={() => setOver(false)}
                onDrop={onDrop}
              >
                <input
                  ref={inputRef}
                  type="file"
                  accept=".csv,.json,.tsv,.txt,text/csv,application/json"
                  className="sr-only"
                  disabled={!!busy}
                  onChange={(e) => takeFile(e.target.files?.[0])}
                />
                <p className="text-base font-semibold theme-text-primary">
                  {busy === "reading"
                    ? "Reading your file…"
                    : busy === "saving"
                      ? "Saving to Password Vault…"
                      : over
                        ? "Drop it here"
                        : `Drop the ${selected.label} file here`}
                </p>
                <p className="mt-1 text-sm theme-text-secondary">
                  {busy
                    ? "Please wait."
                    : `Use the ${selected.files} it saved. Do not convert it first. Or tap this box to find it.`}
                </p>
              </label>
              {error ? (
                <div className="mt-3">
                  <Warning>{error}</Warning>
                </div>
              ) : null}
            </Card>
          ) : error ? (
            <Warning>{error}</Warning>
          ) : null}
        </>
      )}
    </div>
  );
}
