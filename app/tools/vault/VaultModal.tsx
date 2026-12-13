"use client";

import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Button from "@/components/ui/Button";

export default function VaultModal({
  title,
  titleAction,
  ok,
  okVariant = "primary",
  wide,
  children,
  onCancel,
  onOk,
}: {
  title: string;
  titleAction?: ReactNode;
  ok?: string;
  okVariant?: "primary" | "danger";
  wide?: boolean;
  children: ReactNode;
  onCancel: () => void;
  onOk?: () => void;
}) {
  useEffect(() => {
    function onKey(ev: KeyboardEvent) {
      if (ev.key === "Escape") onCancel();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onCancel]);

  return createPortal(
    <div
      className="vault-ui fixed inset-0 z-[80] flex items-start justify-center px-4 pt-[12vh]"
      style={{ background: "rgba(0,0,0,0.45)" }}
      onClick={onCancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="vault-modal-title"
        className={`theme-card w-full rounded-[20px] border px-5 py-5 ${wide ? "max-w-[42rem]" : "max-w-[26rem]"}`}
        style={{ boxShadow: "var(--shadow-ios-lg)" }}
        onClick={(ev) => ev.stopPropagation()}
      >
        <div className="flex items-center gap-2">
          <h2 id="vault-modal-title" className="min-w-0 flex-1 text-base font-semibold theme-text-primary">
            {title}
          </h2>
          {titleAction}
        </div>
        <div className="mt-3">{children}</div>
        <div className="mt-4 flex justify-end gap-2">
          <Button type="button" onClick={onCancel}>
            Cancel
          </Button>
          {ok ? (
            <Button type="button" variant={okVariant} onClick={onOk}>
              {ok}
            </Button>
          ) : null}
        </div>
      </div>
    </div>,
    document.body,
  );
}
