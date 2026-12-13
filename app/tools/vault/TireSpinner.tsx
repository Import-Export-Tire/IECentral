"use client";

import { useId } from "react";

export default function TireSpinner({
  label = "Opening vault…",
}: {
  label?: string;
}) {
  const raw = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const gid = `vault-tire-rubber-${raw || "g"}`;

  return (
    <div className="vault-tire-stage" role="status" aria-live="polite" aria-label={label}>
      <div className="vault-tire-spin" aria-hidden="true">
        <svg className="vault-tire" viewBox="0 0 120 120">
          <defs>
            <radialGradient id={gid} cx="38%" cy="32%" r="70%">
              <stop offset="0%" stopColor="#4a4a4c" />
              <stop offset="42%" stopColor="#2c2c2e" />
              <stop offset="100%" stopColor="#111113" />
            </radialGradient>
          </defs>
          <circle cx="60" cy="60" r="57" fill={`url(#${gid})`} />
          <circle
            cx="60"
            cy="60"
            r="53"
            fill="none"
            stroke="#0b0b0d"
            strokeWidth="7"
            strokeDasharray="5 6"
            strokeLinecap="butt"
          />
          <circle
            cx="60"
            cy="60"
            r="46"
            fill="none"
            stroke="#636366"
            strokeWidth="2.4"
            strokeDasharray="3 7"
          />
          <circle cx="60" cy="60" r="39" fill="#d8d8dc" />
          <circle cx="60" cy="60" r="34" fill="#c7c7cc" />
          <circle cx="60" cy="60" r="23" fill="var(--accent-primary)" />
          <circle cx="60" cy="60" r="8.5" fill="var(--bg-primary)" />
          <circle cx="60" cy="37.5" r="3.4" fill="var(--bg-primary)" />
          <circle cx="81.4" cy="53" r="3.4" fill="var(--bg-primary)" />
          <circle cx="73.2" cy="78.2" r="3.4" fill="var(--bg-primary)" />
          <circle cx="46.8" cy="78.2" r="3.4" fill="var(--bg-primary)" />
          <circle cx="38.6" cy="53" r="3.4" fill="var(--bg-primary)" />
        </svg>
      </div>
      <p className="vault-tire-label">{label}</p>
    </div>
  );
}
