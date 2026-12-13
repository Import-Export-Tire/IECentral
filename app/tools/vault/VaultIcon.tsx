"use client";

/** Phosphor-style safe: body, short feet, combination dial on the door. */
export default function VaultIcon({
  size = 24,
  className = "",
  strokeWidth = 1.85,
}: {
  size?: number;
  className?: string;
  strokeWidth?: number;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden
    >
      <rect x="3.5" y="3" width="17" height="16" rx="2" />
      <path d="M7 19v2.15" />
      <path d="M17 19v2.15" />
      <circle cx="12" cy="11" r="3.55" />
      <circle cx="12" cy="11" r="1.15" fill="currentColor" stroke="none" />
    </svg>
  );
}

export function VaultTitleMark({ large = false }: { large?: boolean }) {
  return (
    <span
      className={`flex shrink-0 items-center justify-center ${
        large ? "h-14 w-14 rounded-[16px]" : "h-9 w-9 rounded-[12px]"
      }`}
      style={{
        background: "color-mix(in srgb, var(--accent-primary) 14%, transparent)",
        color: "var(--accent-primary)",
      }}
      aria-hidden
    >
      <VaultIcon size={large ? 30 : 22} />
    </span>
  );
}
