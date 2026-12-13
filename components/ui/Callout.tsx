import { ReactNode } from "react";

export type CalloutTone = "warning" | "danger" | "success" | "info";

const TONE_CLASS: Record<CalloutTone, string> = {
  warning: "ui-callout-amber",
  danger: "ui-callout-red",
  success: "ui-callout-green",
  info: "ui-callout-blue",
};

function CalloutIcon({ tone }: { tone: CalloutTone }) {
  const common = "h-4 w-4";
  if (tone === "success") {
    return (
      <svg className={common} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
        />
      </svg>
    );
  }
  if (tone === "info") {
    return (
      <svg className={common} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
        <path
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeWidth={2}
          d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
        />
      </svg>
    );
  }
  return (
    <svg className={common} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden>
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth={2}
        d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z"
      />
    </svg>
  );
}

/** Notice used on the dashboard, scanner fleet, and Vault. Same icon + color per tone. */
export default function Callout({
  tone = "info",
  title,
  children,
  className = "",
}: {
  tone?: CalloutTone;
  title?: string;
  children?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`ui-callout ${TONE_CLASS[tone]} ${className}`.trim()} role="status">
      <span className="ui-callout-icon">
        <CalloutIcon tone={tone} />
      </span>
      <div className="min-w-0 flex-1">
        {title ? <p className="ui-callout-title">{title}</p> : null}
        {children ? <div className={`ui-callout-body${title ? " mt-0.5" : ""}`}>{children}</div> : null}
      </div>
    </div>
  );
}
