"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";

export type VaultToastTone = "success" | "error";

type ShowVaultToast = (msg: string, tone?: VaultToastTone) => void;

const VaultToastContext = createContext<ShowVaultToast>(() => {});

export function useVaultToast() {
  return useContext(VaultToastContext);
}

export function VaultToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<{ msg: string; tone: VaultToastTone } | null>(null);
  const [mounted, setMounted] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(() => {
    setMounted(true);
    return () => {
      if (timer.current) window.clearTimeout(timer.current);
    };
  }, []);

  const showToast = useCallback<ShowVaultToast>((msg, tone = "success") => {
    setToast({ msg, tone });
    if (timer.current) window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToast(null), 2800);
  }, []);

  return (
    <VaultToastContext.Provider value={showToast}>
      {children}
      {mounted && toast
        ? createPortal(
            <div
              role="status"
              className={`vault-ui vault-toast ${toast.tone === "error" ? "ui-callout-red" : "ui-callout-green"}`}
            >
              {toast.msg}
            </div>,
            document.body,
          )
        : null}
    </VaultToastContext.Provider>
  );
}
