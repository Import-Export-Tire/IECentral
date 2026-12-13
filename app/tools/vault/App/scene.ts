"use client";

import { useEffect, useState } from "react";
import type { VaultScene } from "./types";

export const VAULT_SCENE_OUT_MS = 360;
export const VAULT_OPEN_HOLD_MS = 780;
export const VAULT_CLOSE_HOLD_MS = 1200;

export function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function useVaultScene(next: VaultScene) {
  const [shown, setShown] = useState(next);
  const [leaving, setLeaving] = useState(false);

  useEffect(() => {
    if (next === shown) {
      setLeaving(false);
      return;
    }
    // Lock should land on Enter Code immediately. Fade only when opening the vault.
    if (next === "unlock" || next === "setup" || shown === "boot" || prefersReducedMotion()) {
      setShown(next);
      setLeaving(false);
      return;
    }
    setLeaving(true);
    const t = window.setTimeout(() => {
      setShown(next);
      setLeaving(false);
    }, VAULT_SCENE_OUT_MS);
    return () => window.clearTimeout(t);
  }, [next, shown]);

  return { shown, leaving };
}
