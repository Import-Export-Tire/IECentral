"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Button from "@/components/ui/Button";
import Warning from "@/components/ui/Warning";
import {
  VAULT_IDLE_COUNTDOWN_SEC,
  VAULT_IDLE_LOCK_ANIM_MS,
  VAULT_IDLE_WARN_MS,
  VAULT_UNLOCK_MS,
} from "@/lib/vault/session";

export const VAULT_IDLE_MS = VAULT_UNLOCK_MS;
export { VAULT_IDLE_COUNTDOWN_SEC, VAULT_IDLE_LOCK_ANIM_MS, VAULT_IDLE_WARN_MS };

/** Localhost Idle button only. Pretend 4:27 idle, then a 5s countdown. */
const TEST_IDLE_ELAPSED_MS = (4 * 60 + 27) * 1000;
const TEST_COUNTDOWN_SEC = 5;

const ACTIVITY = ["pointerdown", "keydown", "mousemove", "scroll", "touchstart", "wheel"] as const;

export function useVaultIdle(enabled: boolean, onExpire: () => void, onHardActivity?: () => void) {
  const [warning, setWarning] = useState(false);
  const [remain, setRemain] = useState(VAULT_IDLE_COUNTDOWN_SEC);
  const last = useRef(Date.now());
  const expired = useRef(false);
  const testArmed = useRef(false);
  const tickRef = useRef<() => void>(() => {});
  const countdownSec = useRef(VAULT_IDLE_COUNTDOWN_SEC);
  const expireMs = useRef(VAULT_IDLE_MS);
  const warningRef = useRef(false);
  const onExpireRef = useRef(onExpire);
  const onHardActivityRef = useRef(onHardActivity);
  onExpireRef.current = onExpire;
  onHardActivityRef.current = onHardActivity;
  warningRef.current = warning;

  const resetLiveTimer = useCallback(() => {
    testArmed.current = false;
    countdownSec.current = VAULT_IDLE_COUNTDOWN_SEC;
    expireMs.current = VAULT_IDLE_MS;
    last.current = Date.now();
    setWarning(false);
    setRemain(VAULT_IDLE_COUNTDOWN_SEC);
  }, []);

  const stay = useCallback(() => {
    if (expired.current) return;
    resetLiveTimer();
  }, [resetLiveTimer]);

  useEffect(() => {
    expired.current = false;
    resetLiveTimer();
    if (!enabled) return;

    const bump = (hard: boolean) => {
      if (expired.current) return;
      if (!hard && (warningRef.current || testArmed.current)) return;
      resetLiveTimer();
      if (hard) onHardActivityRef.current?.();
    };

    const onSoft = () => bump(false);
    const onHard = () => bump(true);

    const tick = () => {
      if (expired.current) return;
      const expire = expireMs.current;
      const warnAt = expire - countdownSec.current * 1000;
      const elapsed = Date.now() - last.current;
      if (elapsed >= expire) {
        expired.current = true;
        setRemain(0);
        setWarning(true);
        onExpireRef.current();
        return;
      }
      if (elapsed >= warnAt) {
        const left = Math.max(1, Math.ceil((expire - elapsed) / 1000));
        setWarning(true);
        setRemain(left);
        return;
      }
      setWarning(false);
      setRemain(countdownSec.current);
    };
    tickRef.current = tick;

    for (const name of ACTIVITY) {
      const fn = name === "mousemove" || name === "scroll" || name === "wheel" ? onSoft : onHard;
      window.addEventListener(name, fn, { passive: true });
    }
    document.addEventListener("visibilitychange", tick);

    tick();
    const id = window.setInterval(tick, 250);

    return () => {
      window.clearInterval(id);
      for (const name of ACTIVITY) {
        const fn = name === "mousemove" || name === "scroll" || name === "wheel" ? onSoft : onHard;
        window.removeEventListener(name, fn);
      }
      document.removeEventListener("visibilitychange", tick);
    };
  }, [enabled, resetLiveTimer]);

  const armTest = useCallback(() => {
    if (expired.current) return;
    testArmed.current = true;
    countdownSec.current = TEST_COUNTDOWN_SEC;
    expireMs.current = VAULT_IDLE_WARN_MS + TEST_COUNTDOWN_SEC * 1000;
    last.current = Date.now() - TEST_IDLE_ELAPSED_MS;
    setWarning(false);
    setRemain(TEST_COUNTDOWN_SEC);
    tickRef.current();
  }, []);

  return { warning, remain, stay, armTest };
}

export function IdleLockDialog({
  remain,
  locking,
  onStay,
}: {
  remain: number;
  locking: boolean;
  onStay: () => void;
}) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (locking) return;
    function onKey(ev: KeyboardEvent) {
      if (ev.key === "Escape") onStay();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [locking, onStay]);

  if (!mounted) return null;

  const seconds = locking ? 0 : remain;
  const secondWord = seconds === 1 ? "second" : "seconds";

  return createPortal(
    <div
      className={`vault-ui vault-idle-scrim${locking ? " is-locking" : ""}`}
      onClick={locking ? undefined : onStay}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="vault-idle-title"
        className={`theme-card vault-idle-card${locking ? " is-locking" : ""}`}
        onClick={(ev) => ev.stopPropagation()}
      >
        <h2 id="vault-idle-title" className="text-base font-semibold theme-text-primary">
          {locking ? "Closing vault" : "Inactivity"}
        </h2>
        <div className="mt-3">
          <Warning>
            {locking
              ? "Closing the vault because of inactivity, for your security."
              : `The vault will automatically close in ${seconds} ${secondWord} due to inactivity, for your security.`}
          </Warning>
        </div>
        <p className="vault-idle-count" aria-live="polite">
          {seconds}
        </p>
        {locking ? null : (
          <div className="mt-3 flex justify-center">
            <Button type="button" onClick={onStay}>
              Stay unlocked
            </Button>
          </div>
        )}
      </div>
    </div>,
    document.body,
  );
}
