"use client";

import {
  ReactNode,
  SelectHTMLAttributes,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import Button from "@/components/ui/Button";
import Select from "@/components/ui/Select";

// MARK: - Search / select / field

export function InvSearch({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  return (
    <div className={`inv-search${value ? " is-filled" : ""}`}>
      <svg width="16" height="16" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
      </svg>
      <input
        type="search"
        className="theme-input"
        value={value}
        placeholder={placeholder}
        autoComplete="off"
        spellCheck={false}
        onChange={(event) => onChange(event.target.value)}
      />
      {value ? (
        <button type="button" className="inv-search-clear" aria-label="Clear search" onClick={() => onChange("")}>
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" aria-hidden>
            <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          </svg>
        </button>
      ) : null}
    </div>
  );
}

export function InvSelect({
  className = "",
  ...rest
}: {
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
  className?: string;
} & Omit<SelectHTMLAttributes<HTMLSelectElement>, "value" | "onChange" | "className">) {
  return <Select className={`inv-select ${className}`.trim()} {...rest} />;
}

export function InvField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="inv-field">
      <span className="inv-field-label">{label}</span>
      {children}
    </label>
  );
}

export function InvChevron({ open = false }: { open?: boolean }) {
  return <span className={`inv-chevron${open ? " is-open" : ""}`} aria-hidden />;
}

// MARK: - Tabular counts

const FIGURE = "\u2007";

export function InvQty({ n, digits = 2 }: { n: number; digits?: number }) {
  const s = String(Math.trunc(n));
  return (
    <span className="inv-qty">
      {FIGURE.repeat(Math.max(0, digits - s.length))}
      {s}
    </span>
  );
}

export function InvStat({ n, label, digits }: { n: number; label: string; digits: number }) {
  return (
    <span className="inv-stat">
      <InvQty n={n} digits={digits} />
      <span>{label}</span>
    </span>
  );
}

export function InvDot({ slack = 0 }: { slack?: number }) {
  const pad = FIGURE.repeat(slack);
  return (
    <span className="inv-stat-dot" aria-hidden>
      {pad}·{pad}
    </span>
  );
}

// MARK: - Notes

const NOTES_MIN_PX = 44;
const NOTES_MAX_PX = 192;

export function InvNotes({
  value,
  onChange,
  disabled,
  placeholder = "Anything you want to remember about this asset.",
}: {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
}) {
  const ref = useRef<HTMLTextAreaElement>(null);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const fit = () => {
      el.style.height = "0px";
      el.style.overflowY = "hidden";
      const raw = el.scrollHeight;
      el.style.height = `${Math.min(NOTES_MAX_PX, Math.max(NOTES_MIN_PX, raw))}px`;
      el.style.overflowY = raw > NOTES_MAX_PX ? "auto" : "hidden";
    };
    fit();
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, [value]);

  return (
    <textarea
      ref={ref}
      className="theme-input"
      rows={1}
      value={value}
      disabled={disabled}
      placeholder={placeholder}
      aria-label="Notes"
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

// MARK: - Toast / confirm

export function InvToast({
  kind,
  text,
  onDone,
}: {
  kind: "ok" | "bad";
  text: string;
  onDone: () => void;
}) {
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    const hide = window.setTimeout(() => setLeaving(true), 2400);
    const done = window.setTimeout(onDone, 2750);
    return () => {
      window.clearTimeout(hide);
      window.clearTimeout(done);
    };
    // Restart only when a new toast is shown.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text, kind]);

  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="inv-toast-host" role="status">
      <div className={`inv-toast inv-toast-${kind}${leaving ? " is-out" : ""}`}>
        <span className="inv-toast-ico">
          {kind === "ok" ? (
            <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden>
              <path fill="currentColor" d="M9.15 16.35 4.8 12l1.4-1.4 2.95 2.95 7.05-7.05 1.4 1.4z" />
            </svg>
          ) : (
            <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden>
              <path fill="currentColor" d="m12 10.6 4.9-4.9 1.4 1.4-4.9 4.9 4.9 4.9-1.4 1.4-4.9-4.9-4.9 4.9-1.4-1.4 4.9-4.9-4.9-4.9 1.4-1.4z" />
            </svg>
          )}
        </span>
        <span>{text}</span>
      </div>
    </div>,
    document.body,
  );
}

export function InvConfirm({
  title,
  ok = "Save",
  busy = false,
  children,
  onCancel,
  onOk,
}: {
  title: string;
  ok?: string;
  busy?: boolean;
  children: ReactNode;
  onCancel: () => void;
  onOk: () => void;
}) {
  useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape" && !busy) onCancel();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [busy, onCancel]);

  if (typeof document === "undefined") return null;
  return createPortal(
    <div className="inv-overlay" onClick={busy ? undefined : onCancel} role="presentation">
      <div
        className="inv-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="inv-dialog-title"
        onClick={(event) => event.stopPropagation()}
      >
        <h2 id="inv-dialog-title" className="inv-dialog-title">{title}</h2>
        <div className="inv-dialog-body">{children}</div>
        <div className="inv-dialog-actions">
          <Button type="button" variant="secondary" onClick={onCancel} disabled={busy}>Cancel</Button>
          <Button type="button" variant="primary" onClick={onOk} disabled={busy}>
            {busy ? "Saving…" : ok}
          </Button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
