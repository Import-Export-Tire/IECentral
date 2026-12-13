"use client";

import { FormEvent, ReactNode, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { QRCodeSVG } from "qrcode.react";
import Sidebar, { SidebarMenuButton } from "@/components/Sidebar";
import { useUndockSidebar } from "@/app/sidebar-context";
import { useAppearance } from "@/app/appearance-context";
import { prettySecret } from "@/lib/vault/totp";
import Button from "@/components/ui/Button";
import Warning from "@/components/ui/Warning";
import { VaultTitleMark } from "./VaultIcon";

function shellClass(appearance: string) {
  if (appearance === "pipboy") return "pipboy-theme";
  if (appearance === "amber") return "amber-theme";
  if (appearance === "dracula") return "dracula-theme";
  if (appearance === "jmk") return "jmk-mode";
  return "";
}

function VaultMark() {
  return (
    <div className="mx-auto mb-4 flex justify-center">
      <VaultTitleMark large />
    </div>
  );
}

function OtpBoxes({
  value,
  onChange,
  autoFocus,
  disabled,
}: {
  value: string;
  onChange: (next: string) => void;
  autoFocus?: boolean;
  disabled?: boolean;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const digits = value.replace(/\D/g, "").slice(0, 6);
  const filled = digits.length;

  return (
    <div className="relative mx-auto w-full" onClick={() => { if (!disabled) inputRef.current?.focus(); }}>
      <input
        ref={inputRef}
        value={digits}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
        inputMode="numeric"
        autoComplete="one-time-code"
        autoFocus={autoFocus && !disabled}
        maxLength={6}
        disabled={disabled}
        aria-label="Six digit authenticator code"
        className="absolute inset-0 z-10 cursor-text opacity-0 outline-none"
      />
      <div className="grid grid-cols-6 gap-2">
        {Array.from({ length: 6 }, (_, i) => {
          const active = filled === i || (filled === 6 && i === 5);
          const has = Boolean(digits[i]);
          return (
            <span
              key={i}
              className="flex h-[50px] items-center justify-center rounded-[12px] text-[22px] font-semibold tabular-nums"
              style={{
                background: "var(--input-bg)",
                color: "var(--text-primary)",
                boxShadow: `inset 0 0 0 1.5px ${
                  active || has ? "var(--accent-primary)" : "var(--border-secondary)"
                }`,
              }}
            >
              {digits[i] || ""}
            </span>
          );
        })}
      </div>
    </div>
  );
}

export function AuthShell({ children }: { children: ReactNode }) {
  useUndockSidebar();
  const widthClass = "max-w-[49rem]";
  const padClass = "px-4 sm:px-6 lg:px-8";
  return (
    <div className="vault-ui flex h-screen theme-bg-primary">
      <Sidebar />
      <main className="flex-1 overflow-y-auto theme-bg-primary">
        <header
          className="sticky top-0 z-10 border-b theme-border-secondary bg-[var(--surface-primary)]/80 backdrop-blur-sm"
          style={{ boxShadow: "var(--shadow-ios)" }}
        >
          <div className={`mx-auto flex items-center gap-3 py-3 sm:gap-4 sm:py-4 ${padClass} ${widthClass}`}>
            <SidebarMenuButton />
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <h1 className="min-w-0 truncate text-xl font-bold theme-text-primary sm:text-2xl">Password Vault</h1>
              <VaultTitleMark />
            </div>
          </div>
        </header>
        <div className="flex min-h-[calc(100%-4.5rem)] items-center justify-center px-5 py-12">{children}</div>
      </main>
    </div>
  );
}

function storeHref(apple: string, play: string) {
  if (typeof navigator !== "undefined" && /Android/i.test(navigator.userAgent)) return play;
  return apple;
}

function AuthAppIcon({ id }: { id: "google" | "microsoft" | "authy" | "onepassword" }) {
  if (id === "google") {
    return (
      <svg viewBox="0 0 32 32" className="h-9 w-9" aria-hidden>
        <rect width="32" height="32" rx="8" fill="#F1F3F4" />
        <g transform="translate(6.2 6.2) scale(0.82)">
          <path
            fill="#4285F4"
            d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
          />
          <path
            fill="#34A853"
            d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
          />
          <path
            fill="#FBBC05"
            d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
          />
          <path
            fill="#EA4335"
            d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
          />
        </g>
      </svg>
    );
  }
  if (id === "microsoft") {
    return (
      <svg viewBox="0 0 32 32" className="h-9 w-9" aria-hidden>
        <rect width="32" height="32" rx="8" fill="#0078D4" />
        <path
          d="M16 7.2c-4.2 3.2-6.8 5.9-6.8 9.4 0 3.4 2.6 5.8 6.8 8.2 4.2-2.4 6.8-4.8 6.8-8.2 0-3.5-2.6-6.2-6.8-9.4z"
          fill="#fff"
        />
        <path d="M16 11.1v8.6c-2.7-1.5-4.2-3-4.2-4.9 0-1.8 1.4-3.3 4.2-3.7z" fill="#0078D4" />
        <rect x="16.6" y="13.2" width="2.2" height="2.2" fill="#F35325" />
        <rect x="19.2" y="13.2" width="2.2" height="2.2" fill="#81BC06" />
        <rect x="16.6" y="15.8" width="2.2" height="2.2" fill="#05A6F0" />
        <rect x="19.2" y="15.8" width="2.2" height="2.2" fill="#FFBA08" />
      </svg>
    );
  }
  if (id === "authy") {
    return (
      <svg viewBox="0 0 32 32" className="h-9 w-9" aria-hidden>
        <rect width="32" height="32" rx="8" fill="#EC1C24" />
        <circle cx="16" cy="16" r="8.2" fill="none" stroke="#fff" strokeWidth="1.7" />
        <circle cx="16" cy="16" r="5.1" fill="none" stroke="#fff" strokeWidth="1.7" />
        <path d="M16 9.4v2.6M16 20v2.6M9.4 16h2.6M20 16h2.6" stroke="#fff" strokeWidth="1.7" strokeLinecap="round" />
        <circle cx="16" cy="16" r="1.6" fill="#fff" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 32 32" className="h-9 w-9" aria-hidden>
      <rect width="32" height="32" rx="8" fill="#0572EC" />
      <circle cx="14.2" cy="14.2" r="5.2" fill="none" stroke="#fff" strokeWidth="2.1" />
      <path d="M17.9 17.9l6.2 6.2" stroke="#fff" strokeWidth="2.1" strokeLinecap="round" />
      <path d="M21.8 21.8l2.4-2.4 2.2 2.2-2.4 2.4z" fill="#fff" />
    </svg>
  );
}

const AUTH_APPS = [
  {
    name: "Google Authenticator",
    id: "google" as const,
    apple: "https://apps.apple.com/app/google-authenticator/id388497605",
    play: "https://play.google.com/store/apps/details?id=com.google.android.apps.authenticator2",
  },
  {
    name: "Microsoft Authenticator",
    id: "microsoft" as const,
    apple: "https://apps.apple.com/app/microsoft-authenticator/id983156458",
    play: "https://play.google.com/store/apps/details?id=com.azure.authenticator",
  },
  {
    name: "Authy",
    id: "authy" as const,
    apple: "https://apps.apple.com/app/authy/id494168017",
    play: "https://play.google.com/store/apps/details?id=com.authy.authy",
  },
  {
    name: "1Password",
    id: "onepassword" as const,
    apple: "https://apps.apple.com/app/1password-password-manager/id1511601750",
    play: "https://play.google.com/store/apps/details?id=com.onepassword.android",
  },
];

function HelpDialog({ kind, onClose }: { kind: "setup" | "unlock"; onClose: () => void }) {
  const { appearance } = useAppearance();
  useEffect(() => {
    function onKey(ev: KeyboardEvent) {
      if (ev.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const steps =
    kind === "setup"
      ? [
          { n: "1", title: "Put an app on your phone", body: "Install one of those apps. Open it and add a new account." },
          { n: "2", title: "Scan the square", body: "Point your camera at the code on this page. If it will not scan, tap Can't scan and type the key by hand." },
          { n: "3", title: "Type the 6 numbers", body: "The app shows a code that changes every 30 seconds. Type it here and tap Continue." },
        ]
      : [
          { n: "1", title: "Open the same app", body: "Open the authenticator app and follow its instructions to set up a code." },
          { n: "2", title: "Type the 6 numbers", body: "Type the temporary code you are given. It changes every 30 seconds. That is supposed to happen." },
          { n: "3", title: "If it does not work", body: "Wait for the next code and try that one. Too many wrong codes locks the authenticator until IT resets it." },
        ];

  return createPortal(
    <div
      className="vault-ui fixed inset-0 z-[80] flex items-center justify-center p-6"
      style={{ background: "rgba(0,0,0,0.78)" }}
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="vault-auth-help-title"
        className={`theme-card w-full min-w-0 max-w-[640px] max-h-[90vh] overflow-y-auto rounded-[28px] border px-6 py-6 text-left ${shellClass(appearance)}`}
        style={{ boxShadow: "var(--shadow-ios-lg)", background: "var(--bg-secondary)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full"
              style={{ background: "color-mix(in srgb, var(--accent-primary) 14%, transparent)" }}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" aria-hidden="true">
                <path
                  d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
                  stroke="var(--accent-primary)"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </div>
            <div>
              <p className="text-[13px] font-medium theme-text-tertiary">Password Vault</p>
              <h2 id="vault-auth-help-title" className="text-[24px] font-semibold tracking-[-0.03em] theme-text-primary">
                How this works
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full"
            style={{ background: "var(--input-bg)", color: "var(--text-secondary)" }}
          >
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" aria-hidden="true">
              <path d="M6 6l12 12M18 6L6 18" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        <div className="mt-4 rounded-[16px] px-4 py-3.5" style={{ background: "var(--input-bg)" }}>
          <p className="text-[15px] leading-[1.45] theme-text-primary">
            This is the Password Vault. Work usernames and passwords live here. The app on your phone is a second lock.
            Nobody else can open this without that code, even if they are already in IECentral.
          </p>
        </div>

        <div className="mt-5 grid items-stretch gap-5 sm:grid-cols-2">
          <div className="flex h-full min-h-0 flex-col">
            <h3 className="h-5 text-[13px] font-semibold theme-text-tertiary">Pick an app and put it on your phone.</h3>
            <div className="vault-import-grid mt-2.5 flex-1">
              {AUTH_APPS.map((app) => (
                <a
                  key={app.name}
                  href={storeHref(app.apple, app.play)}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`${app.name}, opens the app store`}
                  className="vault-import-pick no-underline"
                >
                  <span className="flex items-center gap-2.5">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center overflow-hidden rounded-[9px] shadow-sm">
                      <AuthAppIcon id={app.id} />
                    </span>
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-semibold theme-text-primary">{app.name}</span>
                      <span className="mt-0.5 block text-xs theme-text-tertiary">App Store or Play</span>
                    </span>
                  </span>
                </a>
              ))}
            </div>
          </div>

          <div className="flex h-full min-h-0 flex-col">
            <h3 className="h-5 text-[13px] font-semibold theme-text-tertiary">
              {kind === "setup" ? "What to do on this page" : "Each time you open the Password Vault"}
            </h3>
            <div className="mt-2.5 flex min-h-0 flex-1 flex-col gap-2">
              {steps.map((step) => (
                <div
                  key={step.n}
                  className="flex flex-1 items-center gap-3 rounded-[16px] px-3 py-2.5"
                  style={{ background: "var(--input-bg)" }}
                >
                  <span
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12px] font-semibold text-white"
                    style={{ background: "var(--accent-primary)" }}
                  >
                    {step.n}
                  </span>
                  <div className="min-w-0">
                    <p className="text-[14px] font-semibold theme-text-primary">{step.title}</p>
                    <p className="mt-0.5 text-[13px] leading-snug theme-text-secondary">{step.body}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        <Warning className="mt-5" title="Lost the phone or deleted the app?">
          Tell IT. They can reset your authenticator from Auth in the Password Vault, including after too many wrong codes. Do not send vault passwords in email or chat.
        </Warning>

        <Button type="button" variant="primary" className="mt-4 w-full" onClick={onClose}>
          Got it
        </Button>
      </div>
    </div>,
    document.body
  );
}

function Sheet({ children, help }: { children: ReactNode; help: "setup" | "unlock" }) {
  const [open, setOpen] = useState(false);

  return (
    <>
      <div
        className="theme-card relative w-full max-w-[380px] rounded-[24px] border px-7 pb-7 pt-8 text-center"
        style={{ boxShadow: "var(--shadow-ios-lg)" }}
      >
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="How this works"
          title="How this works"
          className="absolute right-4 top-4 flex h-8 w-8 items-center justify-center rounded-full"
          style={{ color: "var(--text-tertiary)" }}
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" aria-hidden="true">
            <path
              d="M8.228 9c.549-1.165 2.03-2 3.772-2 2.21 0 4 1.343 4 3 0 1.4-1.278 2.575-3.006 2.907-.542.104-.994.54-.994 1.093m0 3h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </svg>
        </button>
        {children}
      </div>
      {open ? <HelpDialog kind={help} onClose={() => setOpen(false)} /> : null}
    </>
  );
}

function PrimaryButton({ children, disabled }: { children: ReactNode; disabled?: boolean }) {
  return (
    <button
      type="submit"
      disabled={disabled}
      className="theme-btn-primary mt-5 h-[48px] w-full rounded-[12px] text-[17px] font-semibold transition-colors disabled:opacity-50"
      style={
        disabled
          ? { background: "var(--bg-tertiary)", color: "var(--text-tertiary)" }
          : {
              boxShadow:
                "0 1px 2px color-mix(in srgb, var(--accent-primary) 38%, transparent), 0 6px 14px -4px color-mix(in srgb, var(--accent-primary) 42%, transparent)",
            }
      }
    >
      {children}
    </button>
  );
}

export function UnlockSheet({
  code,
  error,
  locked,
  onCode,
  onSubmit,
  onSkip,
}: {
  code: string;
  error: string;
  locked?: boolean;
  onCode: (next: string) => void;
  onSubmit: () => void;
  onSkip?: () => void;
}) {
  const submitted = useRef("");

  function handle(ev: FormEvent) {
    ev.preventDefault();
    if (locked) return;
    onSubmit();
  }

  useEffect(() => {
    if (locked) return;
    const digits = code.replace(/\D/g, "");
    if (digits.length === 6 && submitted.current !== digits) {
      submitted.current = digits;
      onSubmit();
    }
    if (digits.length < 6) submitted.current = "";
  }, [code, locked, onSubmit]);

  return (
    <Sheet help="unlock">
      <VaultMark />
      <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.03em] theme-text-primary">Unlock vault</h1>
      <p className="mx-auto mt-2 max-w-[260px] text-[15px] leading-snug theme-text-secondary">
        Open your authenticator app and type the six digit code.
      </p>
      <form className="mt-7" onSubmit={handle}>
        <OtpBoxes value={code} onChange={onCode} autoFocus disabled={locked} />
        {locked ? (
          <div className="mt-4 text-left">
            <Warning title="Authenticator locked">{error}</Warning>
          </div>
        ) : error ? (
          <p className="mt-3 text-[13px] font-medium" style={{ color: "var(--accent-danger)" }} role="alert">
            {error}
          </p>
        ) : null}
        <PrimaryButton disabled={locked || code.replace(/\D/g, "").length !== 6}>Unlock</PrimaryButton>
      </form>
      {onSkip && !locked ? <SkipButton onClick={onSkip} /> : null}
    </Sheet>
  );
}

function SkipButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="mt-3 block w-full text-[15px] font-medium"
      style={{ color: "var(--accent-primary)" }}
    >
      Skip authenticator (testing)
    </button>
  );
}

export function SetupSheet({
  secret,
  uri,
  code,
  error,
  onCode,
  onSubmit,
  onSkip,
}: {
  secret: string;
  uri: string;
  code: string;
  error: string;
  onCode: (next: string) => void;
  onSubmit: () => void;
  onSkip?: () => void;
}) {
  const [copied, setCopied] = useState(false);
  const [showKey, setShowKey] = useState(false);

  function handle(ev: FormEvent) {
    ev.preventDefault();
    onSubmit();
  }

  async function copyKey() {
    await navigator.clipboard.writeText(secret.replace(/ /g, ""));
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  }

  return (
    <Sheet help="setup">
      <VaultMark />
      <h1 className="text-[28px] font-semibold leading-tight tracking-[-0.03em] theme-text-primary">
        Set Up Authenticator
      </h1>
      <p className="mx-auto mt-2 text-[15px] leading-snug theme-text-secondary">Scan with your authenticator app.</p>

      <div className="mt-6 flex justify-center">
        <div className="vault-qr rounded-[20px] p-5">
          <QRCodeSVG value={uri} size={168} level="M" bgColor="#ffffff" fgColor="#111111" />
        </div>
      </div>

      <button
        type="button"
        className="mt-3 block w-full text-[15px] font-medium"
        style={{ color: "var(--accent-primary)" }}
        onClick={() => setShowKey((on) => !on)}
      >
        {showKey ? "Hide setup key" : "Can’t scan?"}
      </button>

      {showKey ? (
        <div className="mt-3 overflow-hidden rounded-[14px]" style={{ background: "var(--input-bg)" }}>
          <p className="px-4 pt-3 pb-2 font-mono text-[12px] leading-[1.7] tracking-[0.16em] theme-text-primary">
            {prettySecret(secret)}
          </p>
          <button
            type="button"
            onClick={() => void copyKey()}
            className="w-full border-t py-2.5 text-[15px] font-medium"
            style={{ color: "var(--accent-primary)", borderColor: "var(--border-secondary)" }}
          >
            {copied ? "Copied" : "Copy Key"}
          </button>
        </div>
      ) : null}

      <form className="mt-6" onSubmit={handle}>
        <p className="mb-3 text-[13px] theme-text-tertiary">Then enter the code it shows</p>
        <OtpBoxes value={code} onChange={onCode} autoFocus />
        {error ? (
          <p className="mt-3 text-[13px] font-medium" style={{ color: "var(--accent-danger)" }} role="alert">
            {error}
          </p>
        ) : null}
        <PrimaryButton disabled={code.replace(/\D/g, "").length !== 6}>Continue</PrimaryButton>
      </form>
      {onSkip ? <SkipButton onClick={onSkip} /> : null}
    </Sheet>
  );
}
