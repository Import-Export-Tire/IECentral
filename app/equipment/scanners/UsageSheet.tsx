"use client";

import {
  Component,
  PointerEvent,
  ReactNode,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import type { UsageActionStats, UsagePeriod, UsagePersonRollup, UsageSummary, UsageTap } from "@/lib/scanners/usage";
import {
  controlFor,
  demoUsageSummary,
  displayPersonName,
  formatTapAt,
  formatUsageAgo,
  hasUsageWindows,
  periodSnapshot,
  USAGE_DEMO,
  USAGE_PERIODS,
  type UsageKind,
} from "@/lib/scanners/usage";
import { UsagePreview } from "./UsagePreview";

class UsageQueryGate extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    if (this.state.failed) return this.props.fallback;
    return this.props.children;
  }
}

function UsageLoadError() {
  return <p className="usage-empty">Usage could not load. Close this sheet and open it again.</p>;
}

function hintFromPerson(person: UsagePersonRollup, action: UsagePersonRollup["actions"][number]): UsageActionStats {
  const control = controlFor(action.action);
  return {
    action: control.action,
    label: control.label,
    hint: control.hint,
    scene: control.scene,
    kind: control.kind,
    total: action.count,
    failTotal: 0,
    lastAt: person.lastAt,
    people: [
      {
        name: displayPersonName(person.email, person.name),
        email: person.email,
        count: action.count,
        lastAt: person.lastAt,
      },
    ],
  };
}

function ActionHint({
  person,
  row,
  onHint,
}: {
  person: UsagePersonRollup;
  row: UsagePersonRollup["actions"][number];
  onHint: (row: UsageActionStats) => void;
}) {
  return (
    <button
      type="button"
      className="usage-q"
      aria-label={`Where is ${row.label}?`}
      onClick={() => onHint(hintFromPerson(person, row))}
    >
      ?
    </button>
  );
}

function tapMenuStyle(anchor: DOMRect) {
  const gutter = 12;
  const width = Math.min(Math.max(anchor.width, 240), window.innerWidth - gutter * 2);
  const maxHeight = Math.min(window.innerHeight * 0.42, 320);
  let left = anchor.left;
  if (left + width > window.innerWidth - gutter) left = window.innerWidth - gutter - width;
  if (left < gutter) left = gutter;
  const below = window.innerHeight - anchor.bottom - gutter;
  const above = anchor.top - gutter;
  const placeBelow = below >= 120 || below >= above;
  const top = placeBelow
    ? Math.min(anchor.bottom + 6, window.innerHeight - gutter - 80)
    : Math.max(gutter, anchor.top - 6 - maxHeight);
  return {
    top,
    left,
    width,
    maxHeight: placeBelow ? Math.min(maxHeight, Math.max(120, below - 6)) : Math.min(maxHeight, Math.max(120, above - 6)),
  };
}

function TapTimesMenu({
  label,
  taps,
  anchor,
  onClose,
}: {
  label: string;
  taps: UsageTap[];
  anchor: DOMRect;
  onClose: () => void;
}) {
  const style = tapMenuStyle(anchor);
  const host = typeof document !== "undefined" ? document.querySelector(".sf-usage") : null;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      onClose();
    };
    const body = document.querySelector(".usage-sheet-body");
    body?.addEventListener("scroll", onClose, { passive: true });
    window.addEventListener("resize", onClose);
    document.addEventListener("keydown", onKey, true);
    return () => {
      body?.removeEventListener("scroll", onClose);
      window.removeEventListener("resize", onClose);
      document.removeEventListener("keydown", onKey, true);
    };
  }, [onClose]);
  if (!host) return null;
  return createPortal(
    <>
      <div className="usage-tap-scrim" onClick={onClose} />
      <div
        className="usage-tap-pop"
        style={{
          top: style.top,
          left: style.left,
          width: style.width,
          maxHeight: style.maxHeight,
        }}
        role="dialog"
        aria-label={`${label} times`}
      >
        <ul className="usage-tap-times">
          {taps.map((tap, i) => (
            <li key={`${tap.at}-${i}`}>
              <time dateTime={new Date(tap.at).toISOString()}>{formatTapAt(tap.at)}</time>
              {tap.name ? <span>{tap.name}</span> : null}
            </li>
          ))}
        </ul>
      </div>
    </>,
    host,
  );
}

const PERIOD_ORDER: UsagePeriod[] = ["all", "d7", "d30"];

const SECTION_TITLES: Record<"work" | "fail" | "other" | "login", string> = {
  work: "Jobs",
  fail: "Didn't save",
  other: "Looked at",
  login: "Signed in",
};

function actionLabel(action: UsagePersonRollup["actions"][number]["action"], fallback: string) {
  if (action === "filter_all") return "All filter";
  if (action === "filter_assigned") return "Assigned filter";
  if (action === "filter_unassigned") return "Unassigned filter";
  return fallback;
}

function personSections(person: UsagePersonRollup) {
  const buckets: Record<"work" | "fail" | "other" | "login", UsagePersonRollup["actions"]> = {
    work: [],
    fail: [],
    other: [],
    login: [],
  };
  for (const row of person.actions ?? []) {
    if (row.count <= 0) continue;
    const kind: UsageKind = controlFor(row.action).kind;
    if (kind === "work") buckets.work.push(row);
    else if (kind === "fail") buckets.fail.push(row);
    else if (kind === "login") buckets.login.push(row);
    else if (kind !== "chrome") buckets.other.push(row);
  }
  return (["work", "fail", "other", "login"] as const)
    .filter((id) => buckets[id].length > 0)
    .map((id) => ({ id, title: SECTION_TITLES[id], actions: buckets[id] }));
}

function PersonCard({
  person,
  now,
  open,
  onToggle,
  onHint,
}: {
  person: UsagePersonRollup;
  now: number;
  open: boolean;
  onToggle: () => void;
  onHint: (row: UsageActionStats) => void;
}) {
  const name = displayPersonName(person.email, person.name);
  const jobs = person.workCount > 0;
  const loginOnly = !jobs && person.failCount === 0 && (person.actions ?? []).every((row) => row.action === "login");
  const loginCount = (person.actions ?? []).find((row) => row.action === "login")?.count ?? person.clickCount;
  const count = jobs ? person.workCount : loginOnly ? loginCount : person.clickCount;
  const unit = jobs
    ? (count === 1 ? "job" : "jobs")
    : loginOnly
      ? (count === 1 ? "login" : "logins")
      : (count === 1 ? "click" : "clicks");
  const sections = personSections(person);
  const peak = Math.max(1, ...sections.flatMap((section) => section.actions.map((row) => row.count)));
  const [tapMenu, setTapMenu] = useState<{
    action: string;
    label: string;
    taps: UsageTap[];
    rect: DOMRect;
  } | null>(null);
  const closeTaps = () => setTapMenu(null);
  const showHint = (row: UsageActionStats) => {
    closeTaps();
    onHint(row);
  };
  return (
    <article className={`usage-card${open ? " is-open" : ""}`}>
      <button
        type="button"
        className="usage-card-head"
        aria-expanded={open}
        onClick={() => {
          closeTaps();
          onToggle();
        }}
      >
        <span className="usage-card-who">
          <span className="usage-card-name">{name}</span>
          <span className="usage-card-meta">
            {formatUsageAgo(person.lastAt, now)}
            {person.failCount > 0 ? (
              <em>{` · ${person.failCount} didn't save`}</em>
            ) : null}
          </span>
        </span>
        <span className={`usage-card-count${jobs ? "" : " is-quiet"}`}>
          <strong>{count}</strong>
          <span>{unit}</span>
        </span>
        <svg className="usage-card-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
        </svg>
      </button>
      {open ? (
        <div className="usage-card-body">
          {sections.map((section) => (
            <section key={section.id} className={`usage-card-section${section.id === "fail" ? " is-bad" : ""}`}>
              <h4>{section.title}</h4>
              <ul className="usage-bars">
                {section.actions.map((row) => {
                  const taps = (row.taps ?? []).filter((tap) => tap.at > 0);
                  const width = Math.max(8, Math.round((row.count / peak) * 100));
                  return (
                    <li key={row.action}>
                      <button
                        type="button"
                        className={`usage-bar-hit${taps.length > 0 ? "" : " is-plain"}`}
                        aria-expanded={taps.length > 0 ? tapMenu?.action === row.action : undefined}
                        onClick={(e) => {
                          if (taps.length === 0) return;
                          const box = (e.currentTarget.closest("li") as HTMLElement | null) ?? e.currentTarget;
                          if (tapMenu?.action === row.action) closeTaps();
                          else setTapMenu({ action: row.action, label: row.label, taps, rect: box.getBoundingClientRect() });
                        }}
                      >
                        <span className="usage-bar-label">{actionLabel(row.action, row.label)}</span>
                        <span className="usage-meter" aria-hidden="true">
                          <i style={{ width: `${width}%` }} />
                        </span>
                        <strong>{row.count}</strong>
                      </button>
                      <ActionHint person={person} row={row} onHint={showHint} />
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
          {tapMenu ? (
            <TapTimesMenu
              label={tapMenu.label}
              taps={tapMenu.taps}
              anchor={tapMenu.rect}
              onClose={closeTaps}
            />
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

function SheetHead({
  onClose,
  children,
}: {
  onClose: () => void;
  children?: ReactNode;
}) {
  return (
    <header className="usage-sheet-head">
      <div className="usage-sheet-head-inner">
        <h2>Usage</h2>
        <div className="usage-head-filters">{children}</div>
        <button type="button" className="usage-done" onClick={onClose}>
          Done
        </button>
      </div>
    </header>
  );
}

function UsageFilters({
  period,
  onPeriod,
}: {
  period: UsagePeriod;
  onPeriod: (value: UsagePeriod) => void;
}) {
  return (
    <div className="usage-periods" role="tablist" aria-label="Time range">
      {PERIOD_ORDER.map((id) => {
        const meta = USAGE_PERIODS.find((item) => item.id === id)!;
        return (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={period === id}
            className={`usage-period${period === id ? " is-on" : ""}`}
            onClick={() => onPeriod(id)}
          >
            {id === "all" ? "All time" : meta.label}
          </button>
        );
      })}
    </div>
  );
}

function UsageBody({
  stats,
  userId,
  onHint,
  onClose,
}: {
  stats: UsageSummary;
  userId: Id<"users">;
  onHint: (row: UsageActionStats) => void;
  onClose: () => void;
}) {
  const windows = hasUsageWindows(stats);
  const [period, setPeriod] = useState<UsagePeriod>("all");
  const [openKey, setOpenKey] = useState<string | null>(null);
  const now = Date.now();
  const snap = useMemo(
    () => periodSnapshot(stats, windows ? period : "all"),
    [stats, period, windows],
  );
  const people = snap.people.filter((person) => person.clickCount > 0);
  const wipe = useMutation(api.scannerFleetUsage.wipe);
  const [clearing, setClearing] = useState(false);
  const activeKey = openKey && people.some((person) => (person.email || person.name) === openKey)
    ? openKey
    : null;

  return (
    <>
      <SheetHead onClose={onClose}>
        <UsageFilters period={windows ? period : "all"} onPeriod={setPeriod} />
      </SheetHead>
      <div className="usage-sheet-body">
        {people.length === 0 ? (
          <p className="usage-empty">No Scanner Fleet activity yet.</p>
        ) : (
          <div className="usage-board">
            <div className="usage-totals">
              <div>
                <strong>{snap.workCount}</strong>
                <span>{snap.workCount === 1 ? "Job" : "Jobs"}</span>
              </div>
              <div>
                <strong>{people.length}</strong>
                <span>{people.length === 1 ? "Person" : "People"}</span>
              </div>
              <div className={snap.failCount > 0 ? "is-bad" : ""}>
                <strong>{snap.failCount}</strong>
                <span>Didn't save</span>
              </div>
            </div>
            <div className="usage-list">
              {people.map((person) => {
                const key = person.email || person.name;
                return (
                  <PersonCard
                    key={key}
                    person={person}
                    now={now}
                    open={key === activeKey}
                    onToggle={() => setOpenKey(key === activeKey ? null : key)}
                    onHint={onHint}
                  />
                );
              })}
            </div>
          </div>
        )}
        {USAGE_DEMO ? null : (
          <button
            type="button"
            className="usage-clear"
            disabled={clearing}
            onClick={async () => {
              if (!window.confirm("Delete all Scanner Fleet usage clicks? This cannot be undone.")) return;
              setClearing(true);
              try {
                await wipe({ requestingUserId: userId });
              } finally {
                setClearing(false);
              }
            }}
          >
            {clearing ? "Clearing…" : "Clear tracking"}
          </button>
        )}
      </div>
    </>
  );
}

function UsageStats({
  userId,
  onHint,
  onClose,
}: {
  userId: Id<"users">;
  onHint: (row: UsageActionStats) => void;
  onClose: () => void;
}) {
  const live = useQuery(api.scannerFleetUsage.listStats, { requestingUserId: userId });
  const demo = useMemo(() => (USAGE_DEMO ? demoUsageSummary() : null), []);
  const stats = USAGE_DEMO && live ? demo : live;
  if (stats === undefined) {
    return (
      <>
        <SheetHead onClose={onClose} />
        <div className="usage-sheet-body">
          <p className="usage-empty">Loading…</p>
        </div>
      </>
    );
  }
  if (stats === null) {
    return (
      <>
        <SheetHead onClose={onClose} />
        <div className="usage-sheet-body">
          <p className="usage-empty">Usage is not available on this account.</p>
        </div>
      </>
    );
  }
  return <UsageBody stats={stats} userId={userId} onHint={onHint} onClose={onClose} />;
}

const SHEET_EASE = "cubic-bezier(0.32, 0.72, 0, 1)";
const SHEET_IN_MS = 560;
const SHEET_OUT_MS = 500;

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function rubberY(delta: number) {
  if (delta >= 0) return delta;
  const over = -delta;
  return -(over * 220) / (over + 220);
}

function motionMs(distance: number, velocity: number, min: number, max: number) {
  const speed = Math.max(0.28, Math.abs(velocity));
  return Math.min(max, Math.max(min, distance / speed));
}

export function UsageSheet({
  open,
  userId,
  onClose,
}: {
  open: boolean;
  userId?: Id<"users">;
  onClose: () => void;
}) {
  const [hint, setHint] = useState<UsageActionStats | null>(null);
  const [enlarged, setEnlarged] = useState<UsageActionStats | null>(null);
  const [mounted, setMounted] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const scrimRef = useRef<HTMLDivElement>(null);
  const yRef = useRef(0);
  const startY = useRef(0);
  const startX = useRef(0);
  const lastY = useRef(0);
  const lastT = useRef(0);
  const velocity = useRef(0);
  const dragging = useRef(false);
  const pending = useRef<"handle" | "body" | null>(null);
  const closing = useRef(false);
  const reduced = useRef(false);
  const closeTimer = useRef(0);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const clearInline = () => {
    const sheet = sheetRef.current;
    const scrim = scrimRef.current;
    if (sheet) {
      sheet.style.transform = "";
      sheet.style.transition = "";
    }
    if (scrim) {
      scrim.style.opacity = "";
      scrim.style.transition = "";
    }
  };

  const applyY = (y: number) => {
    yRef.current = y;
    const sheet = sheetRef.current;
    const scrim = scrimRef.current;
    if (sheet) sheet.style.transform = `translate3d(0, ${y}px, 0)`;
    const height = sheet?.getBoundingClientRect()?.height || 1;
    if (scrim) scrim.style.opacity = String(Math.max(0, Math.min(1, 1 - Math.max(0, y) / height)));
  };

  const finishClose = () => {
    window.clearTimeout(closeTimer.current);
    closing.current = false;
    pending.current = null;
    yRef.current = 0;
    velocity.current = 0;
    clearInline();
    setMounted(false);
  };

  const animateOff = (fromY: number, flick: number, notify: boolean) => {
    if (closing.current) return;
    const sheet = sheetRef.current;
    const scrim = scrimRef.current;
    const root = rootRef.current;
    if (!sheet) {
      closing.current = true;
      if (notify) onCloseRef.current();
      finishClose();
      return;
    }
    const height = sheet.getBoundingClientRect().height || window.innerHeight * 0.9;
    const ms = reduced.current ? 1 : motionMs(Math.max(height - fromY, 120), Math.max(flick, 0.35), 380, SHEET_OUT_MS);
    closing.current = true;
    pending.current = null;
    dragging.current = false;
    root?.classList.remove("is-dragging", "is-open");
    root?.classList.add("is-closing");
    if (sheet) {
      sheet.style.transition = `transform ${ms}ms ${SHEET_EASE}`;
      sheet.style.transform = `translate3d(0, ${Math.round(height + 48)}px, 0)`;
    }
    if (scrim) {
      scrim.style.transition = `opacity ${ms}ms ${SHEET_EASE}`;
      scrim.style.opacity = "0";
    }
    window.clearTimeout(closeTimer.current);
    closeTimer.current = window.setTimeout(finishClose, ms + 48);
    if (notify) onCloseRef.current();
  };

  const snapHome = (fromY: number, flick: number) => {
    const sheet = sheetRef.current;
    const scrim = scrimRef.current;
    const root = rootRef.current;
    const ms = reduced.current ? 1 : motionMs(Math.abs(fromY) + 40, Math.max(Math.abs(flick), 0.35), 380, SHEET_IN_MS);
    root?.classList.remove("is-dragging");
    if (sheet) sheet.style.transition = `transform ${ms}ms ${SHEET_EASE}`;
    if (scrim) scrim.style.transition = `opacity ${ms}ms ${SHEET_EASE}`;
    applyY(0);
    window.setTimeout(() => {
      if (dragging.current || closing.current) return;
      clearInline();
      root?.classList.add("is-open");
    }, ms + 32);
  };

  useLayoutEffect(() => {
    if (open) {
      window.clearTimeout(closeTimer.current);
      reduced.current = prefersReducedMotion();
      closing.current = false;
      pending.current = null;
      dragging.current = false;
      yRef.current = 0;
      clearInline();
      rootRef.current?.classList.remove("is-closing", "is-dragging");
      setMounted(true);
      return;
    }
    if (!mounted || closing.current) return;
    setHint(null);
    setEnlarged(null);
    animateOff(yRef.current, 0.45, false);
  }, [open, mounted]);

  useEffect(() => {
    if (!mounted) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mounted]);

  useEffect(() => {
    if (!mounted || !open || closing.current) return;
    const id = requestAnimationFrame(() => {
      requestAnimationFrame(() => rootRef.current?.classList.add("is-open"));
    });
    return () => cancelAnimationFrame(id);
  }, [mounted, open]);

  const beginDrag = (clientY: number, target: HTMLDivElement, pointerId: number) => {
    dragging.current = true;
    pending.current = null;
    startY.current = clientY - yRef.current;
    lastY.current = clientY;
    lastT.current = performance.now();
    velocity.current = 0;
    rootRef.current?.classList.add("is-dragging");
    const sheet = sheetRef.current;
    const scrim = scrimRef.current;
    if (sheet) sheet.style.transition = "none";
    if (scrim) scrim.style.transition = "none";
    try {
      target.setPointerCapture(pointerId);
    } catch {
      /* already captured or unsupported */
    }
  };

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (closing.current || hint || enlarged) return;
    if ((e.target as HTMLElement).closest(".usage-done, .usage-head-filters, .usage-clear, .usage-actions, .usage-tap-pop, .usage-tap-scrim, a, button, select, input, textarea")) {
      return;
    }
    const onHandle = !!(e.target as HTMLElement).closest(".usage-grabber, .usage-sheet-head");
    const body = sheetRef.current?.querySelector(".usage-sheet-body") as HTMLElement | null;
    startY.current = e.clientY;
    startX.current = e.clientX;
    lastY.current = e.clientY;
    lastT.current = performance.now();
    velocity.current = 0;
    if (onHandle) {
      beginDrag(e.clientY, e.currentTarget, e.pointerId);
      return;
    }
    if (body && body.scrollTop > 0) return;
    pending.current = "body";
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (closing.current) return;
    if (pending.current === "body" && !dragging.current) {
      const dy = e.clientY - startY.current;
      const dx = e.clientX - startX.current;
      if (dy < -10) {
        pending.current = null;
        return;
      }
      if (dy > 10 && Math.abs(dy) > Math.abs(dx) * 0.6) {
        beginDrag(startY.current, e.currentTarget, e.pointerId);
        applyY(rubberY(e.clientY - startY.current));
      } else {
        return;
      }
    }
    if (!dragging.current) return;
    const now = performance.now();
    const dy = e.clientY - lastY.current;
    const dt = now - lastT.current;
    if (dt > 0) {
      const sample = dy / Math.max(dt, 8);
      velocity.current = Math.max(-3.2, Math.min(3.2, sample));
    }
    lastY.current = e.clientY;
    lastT.current = now;
    applyY(rubberY(e.clientY - startY.current));
  };
  const onPointerUp = () => {
    pending.current = null;
    if (!dragging.current) return;
    dragging.current = false;
    if (performance.now() - lastT.current > 80) velocity.current = 0;
    const y = yRef.current;
    const flick = velocity.current;
    const dismiss = y > 130 || (flick > 1.15 && y > 48);
    if (dismiss) animateOff(y, flick, true);
    else snapHome(y, flick);
  };

  useEffect(() => () => window.clearTimeout(closeTimer.current), []);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (enlarged) {
        setEnlarged(null);
        return;
      }
      if (hint) {
        setHint(null);
        return;
      }
      onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, enlarged, hint, onClose]);

  if (!mounted || typeof document === "undefined") return null;

  return createPortal(
    <div
      ref={rootRef}
      className={`sf-usage${reduced.current ? " is-static" : ""}`}
    >
      <div ref={scrimRef} className="usage-scrim" onClick={() => !closing.current && onClose()} />
      <div
        ref={sheetRef}
        className="usage-sheet"
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        role="dialog"
        aria-modal="true"
        aria-label="Scanner Fleet usage"
      >
        <div className="usage-grabber" aria-hidden="true" />
        <UsageQueryGate
          fallback={
            <>
              <SheetHead onClose={onClose} />
              <div className="usage-sheet-body">
                <UsageLoadError />
              </div>
            </>
          }
        >
          {userId ? (
            <UsageStats userId={userId} onHint={setHint} onClose={onClose} />
          ) : (
            <>
              <SheetHead onClose={onClose} />
              <div className="usage-sheet-body">
                <p className="usage-empty">Sign in to view usage.</p>
              </div>
            </>
          )}
        </UsageQueryGate>
      </div>

      {hint ? (
        <div
          className="usage-hint-scrim"
          onClick={() => {
            setHint(null);
            setEnlarged(null);
          }}
        >
          <div className="usage-hint-card" onClick={(e) => e.stopPropagation()}>
            <div className="usage-hint-top">
              <h3>{hint.label}</h3>
              <p>{hint.hint}</p>
            </div>
            {hint.people.length > 0 ? (
              <ul className="usage-people">
                {hint.people.map((p) => (
                  <li key={p.email || p.name}>
                    <span>
                      {displayPersonName(p.email, p.name)}
                      {p.email ? <em>{p.email}</em> : null}
                    </span>
                    <strong>{p.count}</strong>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="usage-empty" style={{ padding: "0 0 .6rem" }}>No clicks yet.</p>
            )}
            <button
              type="button"
              className="usage-shot-btn"
              onClick={() => setEnlarged(hint)}
              aria-label="Enlarge screenshot"
            >
              <UsagePreview scene={hint.scene} action={hint.action} />
            </button>
            <p className="usage-hint-foot">Tap the picture to enlarge. Tap outside to close.</p>
          </div>
        </div>
      ) : null}

      {enlarged ? (
        <div className="usage-zoom-scrim" onClick={() => setEnlarged(null)}>
          <div className="usage-zoom-card" onClick={(e) => e.stopPropagation()}>
            <UsagePreview scene={enlarged.scene} action={enlarged.action} large />
          </div>
        </div>
      ) : null}
    </div>,
    document.body,
  );
}
