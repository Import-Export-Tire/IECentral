"use client";

import { useEffect, useState } from "react";
import { useConvex } from "convex/react";
import { QRCodeSVG } from "qrcode.react";
import Button from "@/components/ui/Button";
import Callout from "@/components/ui/Callout";
import Warning from "@/components/ui/Warning";
import Card from "@/components/ui/Card";
import SectionHeader from "@/components/ui/SectionHeader";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { withVaultSession } from "@/lib/vault/deviceSession";
import { newSecret, otpauthUri, prettySecret } from "@/lib/vault/totp";
import HelpTip from "@/components/ui/HelpTip";
import { VAULT_PLACEHOLDERS, VaultField, VaultSectionChevron, VaultSelect } from "./Fields";

type AuditEntry = {
  id: string;
  actorName: string;
  action: string;
  loginTitle: string;
  targetName: string;
  summary: string;
  createdAt: number;
};

type EnrolledPerson = {
  id: Id<"users">;
  name: string;
  email: string;
  isYou: boolean;
  codesLocked?: boolean;
};

function convexMissing(err: unknown) {
  const message = err instanceof Error ? err.message : "";
  return /Could not find|does not exist|Unknown function|not found/i.test(message);
}

function SetupKey({ secret, uri }: { secret: string; uri: string }) {
  const [showKey, setShowKey] = useState(false);
  return (
    <div>
      <div className="flex justify-center">
        <div className="vault-qr rounded-[20px] p-5">
          <QRCodeSVG value={uri} size={168} level="M" bgColor="#ffffff" fgColor="#111111" />
        </div>
      </div>
      <button
        type="button"
        className="mt-3 text-sm font-medium"
        style={{ color: "var(--accent-primary)" }}
        onClick={() => setShowKey((on) => !on)}
      >
        {showKey ? "Hide setup key" : "Can’t scan?"}
      </button>
      {showKey ? (
        <p className="mt-2 rounded-[12px] px-3 py-2 font-mono text-xs tracking-[0.16em] theme-text-primary" style={{ background: "var(--input-bg)" }}>
          {prettySecret(secret)}
        </p>
      ) : null}
    </div>
  );
}

function ResetPanel({
  people,
  onReset,
  onLockAll,
}: {
  people: EnrolledPerson[];
  onReset: (targetUserId: Id<"users">) => Promise<string>;
  onLockAll: (targetUserId: Id<"users">) => Promise<string>;
}) {
  const [targetId, setTargetId] = useState("");
  const [confirmName, setConfirmName] = useState("");
  const [busy, setBusy] = useState<"reset" | "lock" | "">("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const target = people.find((person) => person.id === targetId) ?? null;
  const nameOk = !!target && confirmName.trim().toLowerCase() === target.name.trim().toLowerCase();

  async function submitReset() {
    if (!target || !nameOk) return;
    setBusy("reset");
    setError("");
    setMessage("");
    try {
      const name = await onReset(target.id);
      setMessage(`Authenticator reset for ${name}. They will set it up again the next time they open Password Vault.`);
      setTargetId("");
      setConfirmName("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reset that authenticator.");
    } finally {
      setBusy("");
    }
  }

  async function submitLock() {
    if (!target || !nameOk) return;
    setBusy("lock");
    setError("");
    setMessage("");
    try {
      const name = await onLockAll(target.id);
      setMessage(`Locked every browser for ${name}. Their authenticator still works. They enter a code on the next open.`);
      setTargetId("");
      setConfirmName("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not lock those browsers.");
    } finally {
      setBusy("");
    }
  }

  return (
    <Card>
      <div className="flex items-center gap-2">
        <h2 className="min-w-0 truncate text-[17px] font-semibold leading-tight theme-text-primary">
          Lost phone or stolen laptop
        </h2>
        <HelpTip label="About lost phone or stolen laptop" title="Lost phone or stolen laptop">
          Lock browsers signs them out everywhere and keeps their authenticator — use that when a laptop is gone and
          they still have their phone. Reset authenticator is for a lost phone, a deleted app, or too many wrong codes.
          They scan a new QR the next time they open Password Vault. Neither action shows their passwords.
        </HelpTip>
      </div>
      <p className="mt-1 text-sm theme-text-secondary">
        Pick the person, then lock their browsers or reset their authenticator. This does not show passwords.
      </p>
      {people.length === 0 ? (
        <Callout className="mt-3" tone="info">
          No authenticators are set up yet.
        </Callout>
      ) : (
        <div className="vault-field-stack mt-3">
          <VaultField
            label="Person"
            help="Anyone with Password Vault who already set up an authenticator. Locking yours signs this browser out. Resetting yours means you scan a new QR on the next open."
          >
            <VaultSelect
              className="w-full min-w-0"
              value={targetId}
              aria-label="Person"
              onChange={(id) => {
                setTargetId(id);
                setConfirmName("");
                setError("");
                setMessage("");
              }}
            >
              <option value="">Choose a person…</option>
              {people.map((person) => (
                <option key={person.id} value={person.id}>
                  {`${person.name}${person.isYou ? " (you)" : ""}${person.codesLocked ? " · locked" : ""}${person.email ? ` · ${person.email}` : ""}`}
                </option>
              ))}
            </VaultSelect>
          </VaultField>
          {target ? (
            <VaultField
              label={`Type ${target.name} to confirm`}
              help="This stops accidental resets and mass locks. Type the name exactly as shown."
            >
              <input
                className="theme-input"
                value={confirmName}
                onChange={(e) => setConfirmName(e.target.value)}
                placeholder={VAULT_PLACEHOLDERS.name}
                aria-label={`Type ${target.name} to confirm`}
              />
            </VaultField>
          ) : null}
          {error ? <Warning>{error}</Warning> : null}
          {message ? <Callout tone="success">{message}</Callout> : null}
          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" variant="inverse" disabled={!nameOk || !!busy} onClick={() => void submitLock()}>
              {busy === "lock"
                ? "Locking…"
                : target?.isYou
                  ? "Lock your browsers"
                  : "Lock their browsers"}
            </Button>
            <Button type="button" variant="danger" disabled={!nameOk || !!busy} onClick={() => void submitReset()}>
              {busy === "reset"
                ? "Resetting…"
                : target?.isYou
                  ? "Reset your authenticator"
                  : "Reset their authenticator"}
            </Button>
          </div>
        </div>
      )}
    </Card>
  );
}

function SecurityLog({
  userId,
  sessionToken,
  unlocked,
}: {
  userId?: Id<"users">;
  sessionToken?: string;
  unlocked: boolean;
}) {
  const convex = useConvex();
  const [open, setOpen] = useState(false);
  const [entries, setEntries] = useState<AuditEntry[]>([]);

  useEffect(() => {
    if (!userId || !unlocked) {
      setEntries([]);
      return;
    }
    const watch = convex.watchQuery(
      api.vault.auditLog,
      withVaultSession({ userId }, sessionToken || ""),
    );
    const apply = () => {
      try {
        const next = watch.localQueryResult() as AuditEntry[] | undefined;
        if (next === undefined) return;
        setEntries(next);
      } catch {
        /* keep the last log while Convex refreshes */
      }
    };
    apply();
    return watch.onUpdate(apply);
  }, [convex, userId, sessionToken, unlocked]);

  if (entries.length === 0) return null;
  const count = entries.length;
  const toggle = () => setOpen((on) => !on);

  return (
    <Card>
      <div className="flex items-center gap-3">
        <button
          type="button"
          className="vault-section-toggle min-w-0 flex-1"
          aria-expanded={open}
          onClick={toggle}
        >
          <span className="min-w-0 text-left">
            <span className="block truncate text-[17px] font-semibold theme-text-primary leading-tight">Security log</span>
            <span className="mt-0.5 block truncate text-xs theme-text-tertiary">
              {count} {count === 1 ? "event" : "events"}
            </span>
          </span>
        </button>
        <div className="vault-section-actions">
          <VaultSectionChevron open={open} onToggle={toggle} />
        </div>
      </div>
      <div className={`vault-section-body${open ? " is-open" : ""}`} inert={!open || undefined}>
        <div className="vault-section-body-inner">
          <p className="mt-3 text-sm theme-text-secondary">
            Unlocks, failed unlocks, opening or showing a General or Shared password, locking every browser,
            authenticator resets, and Admin/None changes. Personal passwords are not logged here.
          </p>
          <div className="vault-log-entries mt-4">
            {entries.map((entry) => (
              <p key={entry.id} className="text-sm theme-text-secondary">
                <span className="font-medium theme-text-primary">{entry.actorName}</span>
                {" · "}
                {entry.summary}
                <span className="block text-xs theme-text-tertiary">{new Date(entry.createdAt).toLocaleString()}</span>
              </p>
            ))}
          </div>
        </div>
      </div>
    </Card>
  );
}

export default function AuthSheet({
  account,
  canReset,
  enrolled,
  onReset,
  onLockAll,
  onReveal,
  onReplace,
  userId,
  sessionToken,
  unlocked,
  isAdmin,
}: {
  account: string;
  canReset: boolean;
  enrolled: EnrolledPerson[] | undefined;
  onReset: (targetUserId: Id<"users">) => Promise<string>;
  onLockAll: (targetUserId?: Id<"users">) => Promise<string>;
  onReveal: (code: string) => Promise<{ secret: string; uri: string }>;
  onReplace: (currentCode: string, secret: string, code: string) => Promise<void>;
  userId?: Id<"users">;
  sessionToken?: string;
  unlocked?: boolean;
  isAdmin?: boolean;
}) {
  const [panel, setPanel] = useState<"home" | "add" | "replace">("home");
  const [currentCode, setCurrentCode] = useState("");
  const [newCode, setNewCode] = useState("");
  const [setup, setSetup] = useState<{ secret: string; uri: string } | null>(null);
  const [replaceSecret, setReplaceSecret] = useState<{ secret: string; uri: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [lockBusy, setLockBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState("");
  const [lockError, setLockError] = useState("");
  const [lockDone, setLockDone] = useState("");

  function resetWizard() {
    setPanel("home");
    setCurrentCode("");
    setNewCode("");
    setSetup(null);
    setReplaceSecret(null);
    setError("");
    setDone("");
  }

  async function reveal() {
    setBusy(true);
    setError("");
    try {
      const next = await onReveal(currentCode);
      setSetup(next);
    } catch (err) {
      setError(
        convexMissing(err)
          ? "Showing the QR needs a Password Vault publish. Until then, use your authenticator’s own transfer, or have a Password Vault admin reset you from this page."
          : err instanceof Error
            ? err.message
            : "Could not show the setup code.",
      );
    } finally {
      setBusy(false);
    }
  }

  function startReplace() {
    setError("");
    const secret = newSecret();
    setReplaceSecret({ secret, uri: otpauthUri(secret, account) });
  }

  async function confirmReplace() {
    if (!replaceSecret) return;
    setBusy(true);
    setError("");
    try {
      await onReplace(currentCode, replaceSecret.secret, newCode);
      setDone("This authenticator is now the one that unlocks Password Vault. Old apps will stop working.");
      setPanel("home");
      setCurrentCode("");
      setNewCode("");
      setReplaceSecret(null);
    } catch (err) {
      setError(
        convexMissing(err)
          ? "Replacing in place needs a Password Vault publish. A Password Vault admin can reset your authenticator below, then you set up a new one on the next open."
          : err instanceof Error
            ? err.message
            : "Could not replace that authenticator.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-4">
      <Card>
        <h2 className="text-lg font-semibold theme-text-primary">Authenticator</h2>
        <p className="mt-1 text-sm theme-text-secondary">
          Password Vault unlocks with a six-digit code from an authenticator app on your phone.
        </p>
      </Card>
      {done ? <Callout tone="success">{done}</Callout> : null}

      {panel === "add" ? (
        <Card>
          <SectionHeader title="Add another authenticator" />
          <p className="text-sm theme-text-secondary -mt-2">
            Same Password Vault login, another phone or app. Codes from either one will unlock. Enter a live code
            from the app you already have, then scan the QR with the new one.
          </p>
          {setup ? (
            <div className="mt-4 space-y-3">
              <SetupKey secret={setup.secret} uri={setup.uri} />
              <p className="text-sm theme-text-secondary">Scan it, then you can leave this page. Do not send the key in email or chat.</p>
              <Button type="button" onClick={resetWizard}>
                Done
              </Button>
            </div>
          ) : (
            <div className="vault-field-stack mt-4">
              <VaultField
                label="Current code"
                help="Open the authenticator that already unlocks Password Vault and type the six digits showing now."
              >
                <input
                  className="theme-input"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={currentCode}
                  placeholder={VAULT_PLACEHOLDERS.code}
                  onChange={(e) => setCurrentCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  aria-label="Current authenticator code"
                />
              </VaultField>
              {error ? <Warning>{error}</Warning> : null}
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant="primary"
                  disabled={busy || currentCode.length !== 6}
                  onClick={() => void reveal()}
                >
                  {busy ? "Checking…" : "Show setup"}
                </Button>
                <Button type="button" onClick={resetWizard}>
                  Cancel
                </Button>
              </div>
            </div>
          )}
        </Card>
      ) : null}

      {panel === "replace" ? (
        <Card>
          <SectionHeader title="Replace authenticator" />
          <p className="text-sm theme-text-secondary -mt-2">
            This makes a new key. The old app will stop unlocking Password Vault after you finish.
          </p>
          <div className="vault-field-stack mt-4">
            <VaultField
              label="Current code"
              help="Prove you still have the old app before we switch keys."
            >
              <input
                className="theme-input"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={currentCode}
                placeholder={VAULT_PLACEHOLDERS.code}
                onChange={(e) => setCurrentCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                aria-label="Current authenticator code"
              />
            </VaultField>
            {replaceSecret ? (
              <>
                <SetupKey secret={replaceSecret.secret} uri={replaceSecret.uri} />
                <VaultField
                  label="New code"
                  help="Scan the QR with the new app, then type the six digits it shows."
                >
                  <input
                    className="theme-input"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={newCode}
                    placeholder={VAULT_PLACEHOLDERS.code}
                    onChange={(e) => setNewCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    aria-label="New authenticator code"
                  />
                </VaultField>
              </>
            ) : null}
            {error ? <Warning>{error}</Warning> : null}
            <div className="flex flex-wrap gap-2">
              {!replaceSecret ? (
                <Button
                  type="button"
                  variant="primary"
                  disabled={busy || currentCode.length !== 6}
                  onClick={startReplace}
                >
                  Continue
                </Button>
              ) : (
                <Button
                  type="button"
                  variant="primary"
                  disabled={busy || currentCode.length !== 6 || newCode.length !== 6}
                  onClick={() => void confirmReplace()}
                >
                  {busy ? "Saving…" : "Use this authenticator"}
                </Button>
              )}
              <Button type="button" onClick={resetWizard}>
                Cancel
              </Button>
            </div>
          </div>
        </Card>
      ) : null}

      {panel === "home" ? (
        <Card>
          <SectionHeader title="Your authenticator" />
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="primary" onClick={() => setPanel("add")}>
              Add another app
            </Button>
            <Button type="button" onClick={() => setPanel("replace")}>
              Replace authenticator
            </Button>
          </div>
        </Card>
      ) : null}

      {panel === "home" ? (
        <Card>
          <SectionHeader title="Lock every browser" />
          <Warning className="-mt-2" title="Stolen laptop or left a session open?">
            This does not reset your authenticator. Every unlocked browser has to enter a code again. Use this if a
            laptop is gone and your phone is still in your pocket.
          </Warning>
          {lockError ? <Warning className="mt-4">{lockError}</Warning> : null}
          {lockDone ? <Callout className="mt-4" tone="success">{lockDone}</Callout> : null}
          <div className="mt-4">
            <Button
              type="button"
              variant="inverse"
              disabled={lockBusy}
              onClick={() => {
                setLockBusy(true);
                setLockError("");
                setLockDone("");
                void onLockAll()
                  .then(() => {
                    setLockDone("Every browser is locked. Unlock again on the one you still have.");
                  })
                  .catch((err) => {
                    setLockError(
                      convexMissing(err)
                        ? "Locking every browser needs a Password Vault publish."
                        : err instanceof Error
                          ? err.message
                          : "Could not lock those browsers.",
                    );
                  })
                  .finally(() => setLockBusy(false));
              }}
            >
              {lockBusy ? "Locking…" : "Lock every browser"}
            </Button>
          </div>
        </Card>
      ) : null}

      {canReset && enrolled && panel === "home" ? (
        <ResetPanel people={enrolled} onReset={onReset} onLockAll={(id) => onLockAll(id)} />
      ) : null}
      {isAdmin && panel === "home" ? (
        <SecurityLog userId={userId} sessionToken={sessionToken} unlocked={!!unlocked} />
      ) : null}
    </div>
  );
}
