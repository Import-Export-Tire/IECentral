"use client";

import {
  ButtonHTMLAttributes,
  Children,
  isValidElement,
  ReactNode,
  SelectHTMLAttributes,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import Button from "@/components/ui/Button";
import HelpTip from "@/components/ui/HelpTip";
import { useScrollOnExpand } from "./scroll";

export const VAULT_PLACEHOLDERS = {
  name: "Name",
  username: "name@example.com",
  password: "Password",
  website: "https://example.com",
  notes: "Notes",
  search: "Search",
  searchPeople: "Search people",
  code: "000000",
} as const;

/** Chrome ignores autocomplete=off on login-looking fields. Copy and paste still work. */
export const VAULT_NO_FILL = {
  autoComplete: "off",
  autoCorrect: "off",
  spellCheck: false,
  "data-1p-ignore": "true",
  "data-lpignore": "true",
  "data-bwignore": "true",
  "data-form-type": "other",
} as const;

export function VaultSearch({
  value,
  onChange,
  placeholder,
  className,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  className?: string;
}) {
  return (
    <div className={`vault-search relative min-w-0 flex-1 ${className ?? ""}`.trim()}>
      <svg
        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2"
        width="16"
        height="16"
        fill="none"
        stroke="currentColor"
        viewBox="0 0 24 24"
        aria-hidden
        style={{ color: "var(--text-tertiary)" }}
      >
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z"
        />
      </svg>
      <input
        type="text"
        className="theme-input"
        value={value}
        placeholder={placeholder}
        {...VAULT_NO_FILL}
        onChange={(e) => onChange(e.target.value)}
        style={{ paddingLeft: "2.55rem", paddingRight: value ? "2.4rem" : "0.95rem" }}
      />
      {value ? (
        <button type="button" className="vault-search-clear" aria-label="Clear search" onClick={() => onChange("")}>
          <svg width="10" height="10" viewBox="0 0 24 24" fill="none" aria-hidden>
            <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
          </svg>
        </button>
      ) : null}
    </div>
  );
}

type SelectChoice = { value: string; label: string; group?: string };

function flattenSelectChoices(nodes: ReactNode, group?: string): SelectChoice[] {
  const out: SelectChoice[] = [];
  Children.forEach(nodes, (child) => {
    if (!isValidElement(child)) return;
    const props = child.props as { label?: string; value?: string | number; children?: ReactNode };
    if (child.type === "optgroup") {
      out.push(...flattenSelectChoices(props.children, String(props.label ?? "")));
      return;
    }
    if (child.type === "option") {
      const label =
        typeof props.children === "string" || typeof props.children === "number"
          ? String(props.children)
          : Children.toArray(props.children)
              .map((part) => (typeof part === "string" || typeof part === "number" ? String(part) : ""))
              .join("");
      out.push({ value: String(props.value ?? ""), label, group });
    }
  });
  return out;
}

export function VaultSelect({
  value,
  onChange,
  children,
  className,
  size = "md",
  ...rest
}: {
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
  className?: string;
  size?: "sm" | "md";
} & Omit<SelectHTMLAttributes<HTMLSelectElement>, "value" | "onChange" | "className" | "size">) {
  const listId = useId();
  const wrapRef = useRef<HTMLDivElement>(null);
  const btnRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0, width: 0 });
  const choices = flattenSelectChoices(children);
  const selected = choices.find((choice) => choice.value === value);
  const label = selected?.label || "Choose…";

  function place() {
    const el = btnRef.current;
    const menu = menuRef.current;
    if (!el) return;
    const box = el.getBoundingClientRect();
    const gap = 6;
    const width = box.width;
    if (menu) menu.style.width = `${width}px`;
    const menuH = menu?.getBoundingClientRect().height || 0;
    const spaceBelow = window.innerHeight - box.bottom - gap;
    const spaceAbove = box.top - gap;
    const flip = menuH > 0 && spaceBelow < menuH && spaceAbove > spaceBelow;
    const top = flip ? Math.max(8, box.top - menuH - gap) : box.bottom + gap;
    const maxLeft = Math.max(8, window.innerWidth - width - 8);
    setPos({
      top,
      left: Math.min(Math.max(8, box.left), maxLeft),
      width,
    });
  }

  useLayoutEffect(() => {
    if (!open) return;
    place();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onDoc(ev: MouseEvent) {
      const node = ev.target as Node;
      if (wrapRef.current?.contains(node)) return;
      if ((ev.target as HTMLElement | null)?.closest?.(".vault-select-menu")) return;
      setOpen(false);
    }
    function onKey(ev: KeyboardEvent) {
      if (ev.key === "Escape") setOpen(false);
    }
    document.addEventListener("mousedown", onDoc);
    window.addEventListener("keydown", onKey);
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [open]);

  const groups: { name: string; items: SelectChoice[] }[] = [];
  for (const choice of choices) {
    const name = choice.group || "";
    const last = groups[groups.length - 1];
    if (last && last.name === name) last.items.push(choice);
    else groups.push({ name, items: [choice] });
  }

  return (
    <div
      ref={wrapRef}
      className={`vault-select relative block${size === "sm" ? " is-sm" : ""}${className ? ` ${className}` : ""}`}
    >
      <button
        ref={btnRef}
        type="button"
        className="theme-input vault-select-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        aria-label={rest["aria-label"]}
        disabled={rest.disabled}
        id={rest.id}
        onClick={() => setOpen((on) => !on)}
      >
        <span className={`min-w-0 flex-1 truncate text-left${value ? "" : " theme-text-tertiary"}`}>{label}</span>
        <span className="vault-select-chevron" aria-hidden />
      </button>
      {open
        ? createPortal(
            <div
              ref={menuRef}
              id={listId}
              role="listbox"
              aria-label={rest["aria-label"]}
              className="vault-select-menu"
              style={{ top: pos.top, left: pos.left, width: pos.width }}
            >
              {groups.map((group) => (
                <div key={group.name || "default"}>
                  {group.name ? <p className="ui-section-label px-2 pt-2 pb-1">{group.name}</p> : null}
                  {group.items.map((choice) => (
                    <button
                      key={`${group.name}-${choice.value}`}
                      type="button"
                      role="option"
                      aria-selected={choice.value === value}
                      className={`vault-select-option${choice.value === value ? " is-on" : ""}`}
                      onClick={() => {
                        onChange(choice.value);
                        setOpen(false);
                      }}
                    >
                      {choice.label}
                    </button>
                  ))}
                </div>
              ))}
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}

export function VaultIconBtn({
  label,
  children,
  danger,
  className,
  ...rest
}: {
  label: string;
  danger?: boolean;
  children: ReactNode;
} & Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children" | "aria-label">) {
  return (
    <button
      type="button"
      className={`vault-tool-btn${danger ? " is-danger" : ""}${className ? ` ${className}` : ""}`}
      aria-label={label}
      title={label}
      {...rest}
    >
      {children}
    </button>
  );
}

export function VaultField({
  label,
  help,
  children,
}: {
  label: string;
  help: string;
  children: ReactNode;
}) {
  return (
    <div className="vault-field">
      <div className="vault-field-label">
        <span>{label}</span>
        <HelpTip label={`About ${label}`} title={label}>
          {help}
        </HelpTip>
      </div>
      <div className="vault-field-control">{children}</div>
    </div>
  );
}

const NOTES_MIN_PX = 44;
const NOTES_MAX_PX = 192;

/** One-line notes field. Grows with the text, up to a few extra lines. */
export function VaultNotes({
  value,
  onChange,
  readOnly,
  placeholder,
  label,
}: {
  value: string;
  onChange?: (value: string) => void;
  readOnly?: boolean;
  placeholder: string;
  label: string;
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
      readOnly={readOnly}
      placeholder={placeholder}
      aria-label={label}
      {...VAULT_NO_FILL}
      onChange={(e) => onChange?.(e.target.value)}
    />
  );
}

export function IconCopy() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
      <rect
        x="9"
        y="9"
        width="11"
        height="11"
        rx="2"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <path
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M7 15H6a2 2 0 01-2-2V6a2 2 0 012-2h7a2 2 0 012 2v1"
      />
    </svg>
  );
}

export function IconEye({ off }: { off?: boolean }) {
  if (off) {
    return (
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
        <path
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M13.875 18.825A10.05 10.05 0 0112 19c-4.478 0-8.268-2.943-9.543-7a9.97 9.97 0 011.563-3.029m5.858.908a3 3 0 114.243 4.243M9.878 9.878l4.242 4.242M9.88 9.88l-3.29-3.29m7.532 7.532l3.29 3.29M3 3l3.59 3.59m0 0A9.953 9.953 0 0112 5c4.478 0 8.268 2.943 9.543 7a10.025 10.025 0 01-4.132 5.411m0 0L21 21"
        />
      </svg>
    );
  }
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"
      />
      <path
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z"
      />
    </svg>
  );
}

export function IconEdit() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M4 20l1.4-5.1L16.6 3.7a2.2 2.2 0 013.1 3.1L8.6 17.9 4 20z"
      />
      <path
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        d="M13.2 6.3l4.5 4.5"
      />
    </svg>
  );
}

export function IconTrash() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        d="M4 7h16"
      />
      <path
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M9 7V5a1.5 1.5 0 011.5-1.5h3A1.5 1.5 0 0115 5v2"
      />
      <path
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M6.5 7l.9 12.2A2 2 0 009.4 21h5.2a2 2 0 002-1.8L17.5 7"
      />
      <path
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        d="M10 11v6M14 11v6"
      />
    </svg>
  );
}

export function IconOpen() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14"
      />
    </svg>
  );
}

export function IconPlus() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M12 5v14M5 12h14"
      />
    </svg>
  );
}

export function IconMinus() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M5 12h14"
      />
    </svg>
  );
}

export function VaultStepper({
  minusLabel,
  plusLabel,
  minusDisabled,
  plusDisabled,
  hideMinus,
  onMinus,
  onPlus,
}: {
  minusLabel: string;
  plusLabel: string;
  minusDisabled?: boolean;
  plusDisabled?: boolean;
  hideMinus?: boolean;
  onMinus: () => void;
  onPlus: () => void;
}) {
  return (
    <div className="vault-stepper">
      {hideMinus ? null : (
        <button
          type="button"
          className="vault-tab-add"
          aria-label={minusLabel}
          title={minusLabel}
          disabled={minusDisabled}
          onClick={onMinus}
        >
          <IconMinus />
        </button>
      )}
      <button
        type="button"
        className="vault-tab-add"
        aria-label={plusLabel}
        title={plusLabel}
        disabled={plusDisabled}
        onClick={onPlus}
      >
        <IconPlus />
      </button>
    </div>
  );
}

export function IconGenerate() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15"
      />
    </svg>
  );
}

export function FavoriteHeart({ on, onToggle }: { on: boolean; onToggle: () => void }) {
  const [pop, setPop] = useState(false);

  return (
    <button
      type="button"
      className={`vault-heart${on ? " is-on" : ""}${pop ? " is-pop" : ""}`}
      aria-label={on ? "Remove from favorites" : "Add to favorites"}
      aria-pressed={on}
      title={on ? "Remove from favorites" : "Add to favorites"}
      onMouseDown={(ev) => ev.stopPropagation()}
      onClick={(ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        setPop(false);
        window.requestAnimationFrame(() => setPop(true));
        onToggle();
      }}
      onAnimationEnd={() => setPop(false)}
    >
      <svg className="vault-heart-icon" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
        <path
          fill="currentColor"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
          d="M21 8.25c0-2.485-2.099-4.5-4.688-4.5-1.935 0-3.597 1.126-4.312 2.733C11.285 4.876 9.623 3.75 7.688 3.75 5.1 3.75 3 5.765 3 8.25c0 7.22 9 12 9 12s9-4.78 9-12z"
        />
      </svg>
    </button>
  );
}

export const VAULT_ROW_FOLD_MS = 420;
export const VAULT_SWAP_MS = 220;

export function vaultRowFoldMs() {
  if (typeof window === "undefined") return VAULT_ROW_FOLD_MS;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : VAULT_ROW_FOLD_MS;
}

export function vaultSwapMs() {
  if (typeof window === "undefined") return VAULT_SWAP_MS;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches ? 0 : VAULT_SWAP_MS;
}

/** Crossfade a title or button when its id changes. */
export function VaultSwap({
  id,
  children,
  className = "",
  align = "start",
}: {
  id: string;
  children: ReactNode;
  className?: string;
  align?: "start" | "end";
}) {
  const prevId = useRef(id);
  const prevChildren = useRef(children);
  const [outgoing, setOutgoing] = useState<{ id: string; children: ReactNode } | null>(null);

  if (prevId.current !== id) {
    setOutgoing({ id: prevId.current, children: prevChildren.current });
    prevId.current = id;
  }
  prevChildren.current = children;

  useEffect(() => {
    if (!outgoing) return;
    const ms = vaultSwapMs();
    if (ms === 0) {
      setOutgoing(null);
      return;
    }
    const t = window.setTimeout(() => setOutgoing(null), ms);
    return () => window.clearTimeout(t);
  }, [outgoing]);

  return (
    <span className={`vault-swap${align === "end" ? " is-end" : ""} ${className}`.trim()}>
      {outgoing ? (
        <span key={outgoing.id} className="vault-swap-item is-out" aria-hidden>
          {outgoing.children}
        </span>
      ) : null}
      <span key={id} className={`vault-swap-item${outgoing ? " is-in" : ""}`}>
        {children}
      </span>
    </span>
  );
}

/** Keep a composer row mounted so it can fold shut like an existing login. */
export function useMountAfterClose(open: boolean) {
  const [mounted, setMounted] = useState(open);
  const skip = useRef(false);

  useEffect(() => {
    if (open) {
      skip.current = false;
      setMounted(true);
      return;
    }
    if (skip.current) {
      skip.current = false;
      setMounted(false);
      return;
    }
    const ms = vaultRowFoldMs();
    if (ms === 0) {
      setMounted(false);
      return;
    }
    const t = window.setTimeout(() => setMounted(false), ms);
    return () => window.clearTimeout(t);
  }, [open]);

  return {
    mounted: open || mounted,
    skipExit: () => {
      skip.current = true;
    },
  };
}

export function VaultSectionChevron({
  open,
  onToggle,
}: {
  open: boolean;
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      className="vault-row-chevron-hit"
      aria-label={open ? "Collapse" : "Expand"}
      onClick={(ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        onToggle();
      }}
    >
      <span className={`vault-row-chevron${open ? " is-open" : ""}`} aria-hidden />
    </button>
  );
}

export function VaultRow({
  title,
  meta,
  badge,
  favorite,
  open,
  rowId,
  onToggle,
  onRemove,
  children,
}: {
  title: string;
  meta: string;
  badge?: string;
  favorite?: { on: boolean; onToggle: () => void };
  open: boolean;
  rowId?: string;
  onToggle: () => void;
  onRemove?: () => void;
  children: ReactNode;
}) {
  const [shown, setShown] = useState(false);
  const [fold, setFold] = useState(false);
  const wrapRef = useScrollOnExpand<HTMLDivElement>(open);

  useEffect(() => {
    if (open) {
      setShown(true);
      const frame = window.requestAnimationFrame(() => setFold(true));
      return () => window.cancelAnimationFrame(frame);
    }
    setFold(false);
    const t = window.setTimeout(() => setShown(false), 320);
    return () => window.clearTimeout(t);
  }, [open]);

  return (
    <div
      ref={wrapRef}
      className={`vault-row-wrap${fold ? " is-open" : ""}`}
      data-vault-row={rowId || undefined}
    >
      <div className="vault-row">
        <button type="button" className="vault-row-main" aria-expanded={fold} onClick={onToggle}>
          <span className="vault-row-copy">
            <span className="vault-row-title">{title}</span>
            {meta ? <span className="vault-row-meta">{meta}</span> : null}
          </span>
        </button>
        {badge ? <span className="vault-row-badge">{badge}</span> : null}
        {onRemove ? (
          <Button
            type="button"
            variant="danger"
            size="sm"
            aria-label={`Delete ${title}`}
            onMouseDown={(ev) => ev.stopPropagation()}
            onClick={(ev) => {
              ev.preventDefault();
              ev.stopPropagation();
              onRemove();
            }}
          >
            Delete
          </Button>
        ) : null}
        <div className="vault-row-end">
          {favorite ? <FavoriteHeart on={favorite.on} onToggle={favorite.onToggle} /> : null}
          <button type="button" className="vault-row-chevron-hit" aria-label={fold ? "Collapse" : "Expand"} onClick={onToggle}>
            <span className="vault-row-chevron" aria-hidden />
          </button>
        </div>
      </div>
      <div className={`vault-section-body${fold ? " is-open" : ""}`}>
        <div className="vault-section-body-inner">
          {shown ? <div className="vault-row-detail">{children}</div> : null}
        </div>
      </div>
    </div>
  );
}
