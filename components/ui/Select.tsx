"use client";

import {
  Children,
  CSSProperties,
  isValidElement,
  KeyboardEvent,
  ReactNode,
  SelectHTMLAttributes,
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { OverlayScrollTrack, useOverlayThumb } from "./overlayScroll";

type Option = {
  value: string;
  label: ReactNode;
  disabled?: boolean;
};

function nodeText(node: ReactNode): string {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(nodeText).join("");
  if (isValidElement<{ children?: ReactNode }>(node)) return nodeText(node.props.children);
  return "";
}

function readOptions(children: ReactNode): Option[] {
  const out: Option[] = [];
  Children.forEach(children, (child) => {
    if (!isValidElement<{ value?: string | number; disabled?: boolean; children?: ReactNode }>(child)) return;
    if (child.type !== "option") return;
    const value = child.props.value == null ? nodeText(child.props.children) : String(child.props.value);
    out.push({
      value,
      label: child.props.children,
      disabled: Boolean(child.props.disabled),
    });
  });
  return out;
}

type Props = {
  value: string;
  onChange: (value: string) => void;
  children: ReactNode;
  className?: string;
} & Omit<SelectHTMLAttributes<HTMLSelectElement>, "value" | "onChange" | "className">;

export default function Select({
  value,
  onChange,
  children,
  className = "",
  disabled,
  id,
  name,
  "aria-label": ariaLabel,
  "aria-labelledby": ariaLabelledBy,
}: Props) {
  const options = useMemo(() => readOptions(children), [children]);
  const selected = options.find((option) => option.value === value) ?? options[0];
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(value);
  const [menuBox, setMenuBox] = useState<CSSProperties>({});
  const [mounted, setMounted] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const { thumb, syncThumb } = useOverlayThumb(listRef);
  const listId = useId();
  const optionId = (next: string) => `${listId}-${next.replace(/[^a-zA-Z0-9_-]/g, "_")}`;

  useEffect(() => setMounted(true), []);

  const placeMenu = useCallback(() => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const width = Math.min(Math.max(rect.width, 320), window.innerWidth - 16);
    const maxH = Math.min(288, window.innerHeight * 0.5);
    const gap = 6;
    const below = window.innerHeight - rect.bottom - gap;
    const above = rect.top - gap;
    const openUp = below < 160 && above > below;
    const left = Math.min(rect.left, Math.max(8, window.innerWidth - width - 8));
    setMenuBox({
      position: "fixed",
      left: Math.max(8, left),
      width,
      maxHeight: maxH,
      top: openUp ? undefined : rect.bottom + gap,
      bottom: openUp ? window.innerHeight - rect.top + gap : undefined,
      zIndex: 90,
    });
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    placeMenu();
    setActive(value);
  }, [open, placeMenu, value]);

  useLayoutEffect(() => {
    if (!open) return;
    syncThumb();
  }, [open, options.length, menuBox, syncThumb]);

  useEffect(() => {
    if (!open) return;
    const onWin = () => placeMenu();
    window.addEventListener("resize", onWin);
    window.addEventListener("scroll", onWin, true);
    return () => {
      window.removeEventListener("resize", onWin);
      window.removeEventListener("scroll", onWin, true);
    };
  }, [open, placeMenu]);

  useEffect(() => {
    if (!open) return;
    const onDoc = (event: MouseEvent) => {
      const target = event.target as Node;
      if (rootRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    listRef.current?.focus();
    const node = listRef.current?.querySelector<HTMLElement>(`[data-value="${CSS.escape(active)}"]`);
    node?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  const pick = (next: string) => {
    onChange(next);
    setOpen(false);
    triggerRef.current?.focus();
  };

  const move = (delta: number) => {
    const enabled = options.filter((option) => !option.disabled);
    if (!enabled.length) return;
    const index = Math.max(0, enabled.findIndex((option) => option.value === active));
    setActive(enabled[(index + delta + enabled.length) % enabled.length].value);
  };

  const onTriggerKey = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (disabled) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp" || event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      setOpen(true);
    }
  };

  const onMenuKey = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
      return;
    }
    if (event.key === "ArrowDown") {
      event.preventDefault();
      move(1);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      move(-1);
    } else if (event.key === "Home") {
      event.preventDefault();
      const first = options.find((option) => !option.disabled);
      if (first) setActive(first.value);
    } else if (event.key === "End") {
      event.preventDefault();
      const last = [...options].reverse().find((option) => !option.disabled);
      if (last) setActive(last.value);
    } else if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      const option = options.find((item) => item.value === active && !item.disabled);
      if (option) pick(option.value);
    } else if (event.key === "Tab") {
      setOpen(false);
    }
  };

  return (
    <div ref={rootRef} className={`ui-select${open ? " is-open" : ""} ${className}`.trim()}>
      {name ? <input type="hidden" name={name} value={value} /> : null}
      <button
        ref={triggerRef}
        type="button"
        id={id}
        disabled={disabled}
        className="ui-select-trigger"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        aria-controls={open ? listId : undefined}
        onClick={() => !disabled && setOpen((next) => !next)}
        onKeyDown={onTriggerKey}
      >
        <span className="ui-select-value">{selected?.label ?? ""}</span>
        <span className="ui-select-chevron" aria-hidden />
      </button>
      {mounted && open
        ? createPortal(
            <div ref={menuRef} className="ui-select-menu" style={menuBox}>
              <div
                ref={listRef}
                className="ui-select-menu-list ui-scroll ui-scroll-overlay"
                role="listbox"
                id={listId}
                tabIndex={-1}
                aria-activedescendant={optionId(active)}
                onKeyDown={onMenuKey}
                onScroll={syncThumb}
              >
                {options.map((option) => {
                  const on = option.value === value;
                  const isActive = option.value === active;
                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="option"
                      id={optionId(option.value)}
                      data-value={option.value}
                      className={`ui-select-option${on ? " is-on" : ""}${isActive ? " is-active" : ""}`}
                      aria-selected={on}
                      disabled={option.disabled}
                      onMouseEnter={() => setActive(option.value)}
                      onClick={() => !option.disabled && pick(option.value)}
                    >
                      <span className="ui-select-option-label">{option.label}</span>
                      {on ? (
                        <svg className="ui-select-check" width="16" height="16" viewBox="0 0 24 24" fill="none" aria-hidden>
                          <path d="M5 12.5l4.5 4.5L19 7.5" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                      ) : null}
                    </button>
                  );
                })}
              </div>
              <OverlayScrollTrack viewRef={listRef} thumb={thumb} />
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
