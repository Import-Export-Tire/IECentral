"use client";

import { ReactNode, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

export default function HelpTip({
  label,
  title,
  children,
}: {
  label: string;
  title?: string;
  children: ReactNode;
}) {
  const id = useId();
  const btnRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [pinned, setPinned] = useState(false);
  const [pos, setPos] = useState({ top: 0, left: 0, flip: false });

  function place() {
    const el = btnRef.current;
    if (!el) return;
    const r = el.getBoundingClientRect();
    const width = 268;
    const left = Math.max(12, Math.min(r.left, window.innerWidth - width - 12));
    const top = r.bottom + 8;
    const flip = top + 140 > window.innerHeight;
    setPos({ top: flip ? r.top - 8 : top, left, flip });
  }

  useLayoutEffect(() => {
    if (open) place();
  }, [open]);

  useEffect(() => {
    if (!pinned) return;
    function onPointer(ev: PointerEvent) {
      const t = ev.target as Node | null;
      if (btnRef.current?.contains(t)) return;
      if (t && (t as HTMLElement).closest?.(".ui-helptip-panel")) return;
      setPinned(false);
      setOpen(false);
    }
    document.addEventListener("pointerdown", onPointer);
    return () => document.removeEventListener("pointerdown", onPointer);
  }, [pinned]);

  function show() {
    place();
    setOpen(true);
  }

  function hide() {
    if (pinned) return;
    setOpen(false);
  }

  return (
    <>
      <button
        ref={btnRef}
        type="button"
        className="ui-helptip"
        aria-label={label}
        aria-expanded={open}
        aria-describedby={open ? id : undefined}
        onMouseEnter={show}
        onMouseLeave={hide}
        onFocus={show}
        onBlur={hide}
        onClick={(ev) => {
          ev.preventDefault();
          ev.stopPropagation();
          if (pinned) {
            setPinned(false);
            setOpen(false);
          } else {
            setPinned(true);
            show();
          }
        }}
        onMouseDown={(ev) => ev.stopPropagation()}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
          <path
            d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
      {open && typeof document !== "undefined"
        ? createPortal(
            <div
              id={id}
              role="tooltip"
              className="ui-helptip-panel"
              style={{
                top: pos.top,
                left: pos.left,
                transform: pos.flip ? "translateY(-100%)" : undefined,
              }}
            >
              {title ? <p className="ui-helptip-title">{title}</p> : null}
              <div className="ui-helptip-body">{children}</div>
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
