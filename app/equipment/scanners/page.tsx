"use client";

import { FormEvent, useEffect, useMemo, useRef, useState } from "react";
import Protected from "../../protected";
import Sidebar, { MobileHeader } from "@/components/Sidebar";
import { useAuth } from "../../auth-context";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import {
  ageLabel,
  addScannerPlan,
  assignRejectReason,
  canMutateScannerFleet,
  fleetStateLabel,
  fleetStatus,
  isOnScannerBoard,
  matchesFleetSearch,
  fmtDate,
  fmtWhen,
  homeSiteForUser,
  sitesForBoard,
  lockCopy,
  canRemoteSetPin,
  mdmPinFailureMessage,
  PIN_QUEUED_MESSAGE,
  remotePinBlockReason,
  setPinClientReject,
  hasRecordedBootPin,
  bootPinLabel,
  BOARD_REMOVE_REASON,
  boardRemovePinLines,
  LOCK_PIN_HINT,
  BOOT_PIN_HINT,
  type FleetState,
  type ScannerAccessUser,
  type SiteFilter,
} from "@/lib/scanners/fleet";
import { canViewScannerUsage, type ScannerUsageAction } from "@/lib/scanners/usage";
import { UsageSheet } from "./UsageSheet";
import "./fleet.css";

const DOCK_MQ = "(max-width: 1199px)";

type ToastKind = "ok" | "bad";

function prefersReducedMotion() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function Chip({ state }: { state: FleetState }) {
  return (
    <span className={`chip chip-${state}`}>
      <span className="chip-text">{fleetStateLabel(state)}</span>
    </span>
  );
}

function PinHint({ text }: { text: string }) {
  return (
    <button type="button" className="pin-hint" data-tip={text} aria-label={text}>?</button>
  );
}

function PinReadout({
  pin,
  bootPin,
  bootPinUnknown,
  variant,
}: {
  pin?: string | null;
  bootPin?: string | null;
  bootPinUnknown?: boolean | null;
  variant: "fold" | "history";
}) {
  const showBoot = hasRecordedBootPin({ bootPin, bootPinUnknown });
  const boot = bootPinLabel({ bootPin, bootPinUnknown });
  const box = variant === "fold" ? "pin-current" : "pin-now";
  const labelCls = variant === "fold" ? "pin-current-label" : "pin-now-label";
  const codeCls = variant === "fold" ? "pin-current-code" : "pin-now-code";
  return (
    <>
      <div className={`${box}${pin ? "" : " is-empty"}`}>
        <div className={labelCls}>
          {showBoot ? "Lock PIN" : "Current PIN"}
          {showBoot ? <PinHint text={LOCK_PIN_HINT} /> : null}
        </div>
        <div className={codeCls}>{pin || "None"}</div>
      </div>
      {showBoot ? (
        <div className={`${box} is-boot${boot && boot !== "Unknown" ? "" : " is-empty"}`}>
          <div className={labelCls}>
            Boot PIN
            <PinHint text={BOOT_PIN_HINT} />
          </div>
          <div className={codeCls}>{boot}</div>
        </div>
      ) : null}
    </>
  );
}

function ScannerFleetBoard() {
  const { user } = useAuth();
  const accessUser = useMemo<ScannerAccessUser>(() => ({
    role: user?.role,
    managedLocationIds: (user?.managedLocationIds ?? []).map(String),
    permissionOverrides: user?.permissionOverrides,
  }), [user]);
  const locations = useQuery(api.locations.listActiveWarehouses);
  // listSiteCodes ships with this PR. Until Convex has it, listMdmConfigs is live;
  // only locationId + locationCode are used on the board.
  const mdmConfigs = useQuery(api.scannerMdm.listMdmConfigs);
  const siteCodes = useMemo(
    () =>
      (mdmConfigs ?? []).map((c) => ({
        locationId: c.locationId,
        locationCode: c.locationCode,
      })),
    [mdmConfigs],
  );
  const scanners = useQuery(api.equipment.listScanners, {});
  const addScanner = useMutation(api.equipment.createScanner);
  const restoreScanner = useMutation(api.equipment.updateScanner);
  const assignScanner = useMutation(api.equipment.assignScanner);
  const unassignScanner = useMutation(api.equipment.unassignScanner);
  const removeScanner = useMutation(api.equipment.retireEquipment);
  const recordUsage = useMutation(api.scannerFleetUsage.record);

  const [sitePicked, setSitePicked] = useState<SiteFilter | null>(null);
  const [filter, setFilter] = useState<"all" | "unassigned" | "assigned">("all");
  const [q, setQ] = useState("");
  const [openId, setOpenId] = useState<string>("");
  const [freshId, setFreshId] = useState("");
  const [pickedId, setPickedId] = useState("");
  const [pinOpen, setPinOpen] = useState(false);
  const [person, setPerson] = useState("");
  const [assignErr, setAssignErr] = useState("");
  const [pinNew, setPinNew] = useState("");
  const [pinAgain, setPinAgain] = useState("");
  const [pinErr, setPinErr] = useState("");
  const [addOpen, setAddOpen] = useState(false);
  const [newWo, setNewWo] = useState("");
  const [newSerial, setNewSerial] = useState("");
  const [woErr, setWoErr] = useState("");
  const [histOpen, setHistOpen] = useState(false);
  const [delOpen, setDelOpen] = useState(false);
  const [usageOpen, setUsageOpen] = useState(false);
  const [toast, setToast] = useState<{ kind: ToastKind; text: string; out?: boolean } | null>(null);
  const detailRef = useRef<HTMLElement | null>(null);
  const woRef = useRef<HTMLInputElement | null>(null);
  const toastHide = useRef<number>(0);
  const toastClear = useRef<number>(0);

  const warehouses = useMemo(
    () =>
      sitesForBoard({
        locations: locations ?? [],
        configs: siteCodes ?? [],
        scanners: scanners ?? [],
      }),
    [locations, siteCodes, scanners],
  );
  const homeSite = useMemo(
    () => homeSiteForUser(accessUser, warehouses.map((w) => w.locationId)),
    [accessUser, warehouses],
  );
  const site: SiteFilter = sitePicked ?? homeSite;
  const userId = user?._id;
  const isAdmin = user?.role === "admin" || user?.role === "super_admin";
  const showUsage = canViewScannerUsage(user?.email);
  const track = (action: ScannerUsageAction) => {
    if (!userId) return;
    void recordUsage({ action, requestingUserId: userId }).catch(() => {});
  };

  // Desktop and JMK hide the sidebar, so an open has to be counted here.
  const openedFor = useRef<string | null>(null);
  useEffect(() => {
    if (!userId || openedFor.current === userId) return;
    openedFor.current = userId;
    void recordUsage({ action: "nav_scanner_fleet", requestingUserId: userId }).catch(() => {});
  }, [recordUsage, userId]);

  useEffect(() => {
    setSitePicked(null);
  }, [userId]);

  const mutateGate = canMutateScannerFleet({ user: accessUser, site });
  const locked = !mutateGate.ok;
  const lockTitle = lockCopy({ user: accessUser, site });

  const fleet = useMemo(() => {
    const list = (scanners ?? []).filter((s) => isOnScannerBoard(s.status));
    const byId = new Map(warehouses.map((w) => [w.locationId, w]));
    return list
      .map((s) => {
        const warehouse = byId.get(s.locationId);
        const row = s as typeof s & { assignedName?: string | null };
        return {
          ...s,
          site: s.locationId as string,
          siteCode: warehouse?.code ?? null,
          siteLabel: warehouse?.label ?? s.locationName,
          state: fleetStatus(s.status),
          who: row.assignedPersonName || row.assignedName || "",
        };
      })
      .filter((s) =>
        site === "all"
          ? warehouses.some((w) => w.locationId === s.site)
          : s.site === site,
      )
      .sort((a, b) => a.number.localeCompare(b.number, undefined, { numeric: true }));
  }, [scanners, site, warehouses]);

  const shown = useMemo(() => {
    const query = q.trim().toLowerCase();
    return fleet.filter((s) => {
      if (filter !== "all" && s.state !== filter) return false;
      return matchesFleetSearch(s, query);
    });
  }, [fleet, filter, q]);

  const open = shown.find((s) => s._id === openId) ?? shown[0] ?? null;

  useEffect(() => {
    if (open && open._id !== openId) setOpenId(open._id);
    if (!open) setOpenId("");
  }, [open, openId]);

  useEffect(() => {
    if (!open) {
      setPerson("");
      return;
    }
    setPerson(open.state === "assigned" ? open.who : "");
    setAssignErr("");
    setPinErr("");
    setPinNew("");
    setPinAgain("");
  }, [open?._id, open?.state, open?.who]);

  const history = useQuery(
    api.equipment.getEquipmentHistory,
    open && histOpen ? { equipmentType: "scanner", equipmentId: open._id } : "skip",
  );
  const jobs = useQuery(
    api.scannerMdm.listJobsForScanner,
    open ? { scannerId: open._id, limit: 8 } : "skip",
  );
  const pinJobWaiting = Boolean(
    jobs?.some(
      (j) =>
        j.command === "update_pin" &&
        (j.status === "QUEUED" || j.status === "IN_PROGRESS"),
    ),
  );
  const pinRemote = open ? canRemoteSetPin(open) : false;
  const lastPinJob = jobs?.find((j) => j.command === "update_pin");
  const pinJobFailed = Boolean(
    pinRemote && lastPinJob?.status === "FAILED" && !pinJobWaiting,
  );

  const showToast = (kind: ToastKind, text: string) => {
    window.clearTimeout(toastHide.current);
    window.clearTimeout(toastClear.current);
    setToast({ kind, text });
    toastHide.current = window.setTimeout(() => {
      setToast((t) => (t ? { ...t, out: true } : t));
      toastClear.current = window.setTimeout(() => setToast(null), prefersReducedMotion() ? 0 : 360);
    }, kind === "ok" ? 4000 : 2500);
  };

  const syncDock = () => {
    const panel = detailRef.current;
    const root = panel?.closest(".scanner-fleet") as HTMLElement | null;
    if (!root) return;
    const docked = window.matchMedia(DOCK_MQ).matches;
    if (!docked || !panel || panel.hidden) {
      root.style.setProperty("--detail-dock", "0px");
      return;
    }
    root.style.setProperty("--detail-dock", `${Math.ceil(panel.getBoundingClientRect().height)}px`);
  };

  useEffect(() => {
    syncDock();
    const panel = detailRef.current;
    if (!panel || !window.ResizeObserver) return;
    const ro = new ResizeObserver(() => syncDock());
    ro.observe(panel);
    const mq = window.matchMedia(DOCK_MQ);
    mq.addEventListener("change", syncDock);
    window.addEventListener("resize", syncDock);
    return () => {
      ro.disconnect();
      mq.removeEventListener("change", syncDock);
      window.removeEventListener("resize", syncDock);
    };
  }, [open?._id, pinOpen, shown.length]);

  const scrollRowAboveDock = (tr: HTMLElement | null) => {
    if (!window.matchMedia(DOCK_MQ).matches || !tr) return;
    const panel = detailRef.current;
    if (!panel || panel.hidden) return;
    const run = () => {
      syncDock();
      const cells = tr.querySelectorAll("td");
      if (!cells.length) return;
      let bottom = -Infinity;
      cells.forEach((c) => {
        const r = c.getBoundingClientRect();
        if (r.height) bottom = Math.max(bottom, r.bottom);
      });
      if (!Number.isFinite(bottom)) return;
      const overflow = bottom + 18 - panel.getBoundingClientRect().top;
      if (overflow <= 1) return;
      const main = panel.closest("main");
      (main ?? window).scrollBy({
        top: overflow,
        behavior: prefersReducedMotion() ? "auto" : "smooth",
      });
    };
    requestAnimationFrame(() => requestAnimationFrame(run));
  };

  useEffect(() => {
    if (!addOpen) return;
    window.setTimeout(() => woRef.current?.focus(), 80);
  }, [addOpen]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setAddOpen(false);
      setHistOpen(false);
      setDelOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  const errMessage = (err: unknown) => (err instanceof Error ? err.message : "That did not work.");

  const handleAssign = async () => {
    if (!open || !user || locked) return;
    const name = person.trim();
    const blocked = assignRejectReason({ status: open.status, name });
    if (blocked) {
      track("assign_fail");
      setAssignErr(blocked);
      showToast("bad", blocked);
      return;
    }
    try {
      await assignScanner({
        scannerId: open._id,
        assignedName: name,
        userId: user._id,
      });
      track("assign");
      setAssignErr("");
      showToast("ok", `Assigned to ${name}`);
    } catch (err) {
      track("assign_fail");
      const msg = errMessage(err);
      setAssignErr(msg);
      showToast("bad", msg);
    }
  };

  const handleUnassign = async () => {
    if (!open || !user || locked) return;
    try {
      await unassignScanner({ scannerId: open._id, userId: user._id });
      track("unassign");
      showToast("ok", "Unassigned");
    } catch (err) {
      track("unassign_fail");
      showToast("bad", errMessage(err));
    }
  };

  const handleSetPin = async () => {
    if (!open || !user || locked) return;
    setPinOpen(true);
    const blocked = remotePinBlockReason(open);
    if (blocked) {
      track("set_pin_fail");
      setPinErr(blocked);
      showToast("bad", blocked);
      return;
    }
    const reason = setPinClientReject(pinNew.trim(), pinAgain.trim());
    if (reason) {
      track("set_pin_fail");
      setPinErr(reason);
      showToast("bad", reason);
      return;
    }
    setPinErr("");
    try {
      const res = await fetch("/api/scanner-mdm/job", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          thingName: open.iotThingName,
          scannerId: open._id,
          createdBy: user._id,
          command: "update_pin",
          payload: { pin: pinNew.trim() },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        track("set_pin_fail");
        const msg = mdmPinFailureMessage({
          enrolled: true,
          error: typeof data.error === "string" ? data.error : null,
        });
        setPinErr(msg);
        showToast("bad", msg);
        return;
      }
      track("set_pin");
      setPinNew("");
      setPinAgain("");
      showToast("ok", PIN_QUEUED_MESSAGE);
    } catch (err) {
      track("set_pin_fail");
      const msg = mdmPinFailureMessage({ enrolled: true, error: errMessage(err) });
      setPinErr(msg);
      showToast("bad", msg);
    }
  };

  const handleAdd = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!user || locked || site === "all") return;
    const locationId = site as Id<"locations">;
    const wo = newWo.trim().toUpperCase();
    const serial = newSerial.trim();
    const plan = addScannerPlan({
      number: wo,
      serialNumber: serial,
      locationId,
      scanners: scanners ?? [],
      boardLocationIds: warehouses.map((w) => w.locationId),
    });
    if (plan.action === "reject") {
      track("add_fail");
      setWoErr(plan.reason);
      showToast("bad", plan.reason);
      return;
    }
    try {
      let scannerId: Id<"scanners">;
      if (plan.action === "restore") {
        await restoreScanner({
          id: plan.scannerId as Id<"scanners">,
          status: "available",
          locationId,
          requestingUserId: user._id,
        });
        scannerId = plan.scannerId as Id<"scanners">;
      } else {
        scannerId = await addScanner({
          number: plan.number,
          locationId,
          serialNumber: plan.serialNumber,
          requestingUserId: user._id,
        });
      }
      track("add_scanner_save");
      setAddOpen(false);
      setNewWo("");
      setNewSerial("");
      setWoErr("");
      setOpenId(scannerId);
      setFreshId(scannerId);
      window.setTimeout(() => setFreshId(""), 450);
      showToast(
        "ok",
        plan.action === "restore" ? `${plan.number} restored` : `${plan.number} added`,
      );
    } catch (err) {
      track("add_fail");
      const msg = errMessage(err);
      setWoErr(msg);
      showToast("bad", msg);
    }
  };

  const handleDelete = async () => {
    if (!open || !user || locked) return;
    try {
      const number = open.number;
      const pinKept = boardRemovePinLines(open).join(" · ");
      await removeScanner({
        equipmentType: "scanner",
        equipmentId: open._id,
        reason: BOARD_REMOVE_REASON,
        userId: user._id,
      });
      track("delete_confirm");
      setDelOpen(false);
      showToast("ok", `${number} removed. ${pinKept} kept on file.`);
    } catch (err) {
      track("delete_fail");
      showToast("bad", errMessage(err));
    }
  };

  const n = fleet.length;
  const pastPins = (history ?? [])
    .map((row) => row.notes)
    .filter((note): note is string => Boolean(note && /^\d{4,6}$/.test(note)))
    .filter((pin) => pin !== open?.pin);

  return (
    <div className="workspace">
      <div className="page-head">
        <div>
          <h1>
            Scanner Fleet{" "}
            <span className="fleet-count">{n === 1 ? "1 device" : `${n} devices`}</span>
          </h1>
        </div>
        <div className="head-actions">
          {showUsage ? (
            <button
              className="btn btn-usage"
              type="button"
              onClick={() => {
                track("usage_open");
                setUsageOpen(true);
              }}
            >
              Usage
            </button>
          ) : null}
          <button
            className="btn btn-primary"
            type="button"
            disabled={locked}
            title={locked ? lockTitle : ""}
            onClick={() => {
              track("add_scanner_open");
              setNewWo("");
              setNewSerial("");
              setWoErr("");
              setAddOpen(true);
            }}
          >
            Add Scanner
          </button>
        </div>
      </div>

      <div className="board">
        <div className="list-col">
          <div className="toolbar">
            <select
              className="site-select"
              aria-label="Warehouse"
              value={site}
              onChange={(e) => {
                track("warehouse_change");
                setSitePicked(e.target.value as SiteFilter);
                setPinOpen(false);
                setHistOpen(false);
              }}
            >
              {warehouses.map((w) => (
                <option key={w.locationId} value={w.locationId}>{w.label}</option>
              ))}
              <option value="all">All</option>
            </select>
            <div className="search">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg>
              <input
                type="search"
                placeholder="WO, serial, name"
                autoComplete="off"
                value={q}
                onChange={(e) => setQ(e.target.value)}
              />
            </div>
            <div className="filters">
              {(["all", "unassigned", "assigned"] as const).map((f) => (
                <button
                  key={f}
                  className={`filter${filter === f ? " is-on" : ""}`}
                  type="button"
                  onClick={() => {
                    track(f === "all" ? "filter_all" : f === "unassigned" ? "filter_unassigned" : "filter_assigned");
                    setFilter(f);
                  }}
                >
                  {f === "all" ? "All" : f === "unassigned" ? "Unassigned" : "Assigned"}
                </button>
              ))}
            </div>
          </div>
          <div className={`table-wrap${shown.length === 0 ? " is-empty" : ""}`}>
            <table className={site === "all" ? "show-site" : ""}>
              <thead>
                <tr>
                  <th className="gutter" aria-hidden="true"></th>
                  <th className="col-wo">Scanner</th>
                  <th className="gutter gutter-site" aria-hidden="true"></th>
                  <th className="col-site">Location</th>
                  <th className="gutter" aria-hidden="true"></th>
                  <th className="col-who">Assigned to</th>
                  <th className="gutter" aria-hidden="true"></th>
                  <th className="col-status">Status</th>
                  <th className="gutter" aria-hidden="true"></th>
                </tr>
              </thead>
              <tbody>
                {shown.map((s) => (
                  <tr
                    key={s._id}
                    className={`${s._id === open?._id ? " is-on" : ""}${s._id === freshId ? " is-fresh" : ""}${s._id === pickedId ? " is-picked" : ""}`}
                    onClick={(e) => {
                      const tr = e.currentTarget;
                      if (s._id === open?._id) {
                        scrollRowAboveDock(tr);
                        return;
                      }
                      track("row_open");
                      setOpenId(s._id);
                      setPickedId(s._id);
                      setPinOpen(false);
                      window.setTimeout(() => setPickedId(""), 420);
                      window.setTimeout(() => scrollRowAboveDock(tr), 40);
                    }}
                  >
                    <td className="gutter" aria-hidden="true"></td>
                    <td className="wo col-wo" title={s.number}>{s.number}</td>
                    <td className="gutter gutter-site" aria-hidden="true"></td>
                    <td className="col-site">{s.siteCode ?? s.locationName}</td>
                    <td className="gutter" aria-hidden="true"></td>
                    <td className="col-who">
                      {s.state === "assigned" && s.who
                        ? <span className="who-cell" title={s.who}>{s.who}</span>
                        : <span className="empty">—</span>}
                    </td>
                    <td className="gutter" aria-hidden="true"></td>
                    <td className="col-status"><Chip state={s.state} /></td>
                    <td className="gutter" aria-hidden="true"></td>
                  </tr>
                ))}
              </tbody>
            </table>
            <p className="empty-list" hidden={shown.length > 0}>
              {scanners === undefined ? "Loading…" : "No scanners match."}
            </p>
          </div>
        </div>

        <section className="detail" ref={detailRef} hidden={!open}>
          {open && (
            <>
              <div className="detail-head">
                <h2>{open.number}</h2>
                <div className="detail-actions">
                  <button
                    className="btn btn-ghost"
                    type="button"
                    onClick={() => {
                      track("history");
                      setHistOpen(true);
                    }}
                  >
                    History
                  </button>
                  {isAdmin ? (
                    <button
                      className="btn btn-danger"
                      type="button"
                      disabled={locked}
                      title={locked ? lockTitle : ""}
                      onClick={() => {
                        track("delete_open");
                        setDelOpen(true);
                      }}
                    >
                      Delete
                    </button>
                  ) : null}
                </div>
              </div>
              <p className="detail-meta">
                <Chip state={open.state} />
                <span>
                  {[site === "all" ? open.siteLabel : null, ageLabel(open.createdAt)]
                    .filter(Boolean)
                    .join(" · ")}
                </span>
                {open.serialNumber ? (
                  <span className="detail-serial" title={open.serialNumber}>
                    SN {open.serialNumber}
                  </span>
                ) : null}
              </p>
              {locked
                ? <p className="lock-hint">{lockTitle}</p>
                : <p className="lock-hint" hidden />}
              <div className="detail-row">
                <input
                  className={`name-input${open.state === "assigned" && open.who ? " is-set" : ""}`}
                  type="text"
                  autoComplete="off"
                  placeholder="Name"
                  aria-label="Name"
                  value={person}
                  disabled={locked || open.state !== "unassigned"}
                  onChange={(e) => { setPerson(e.target.value); setAssignErr(""); }}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      if (open.state === "assigned") void handleUnassign();
                      else void handleAssign();
                    }
                  }}
                />
                {open.state === "assigned" ? (
                  <button className="btn btn-primary" type="button" disabled={locked} title={locked ? lockTitle : ""} onClick={() => { void handleUnassign(); }}>Unassign</button>
                ) : (
                  <button className="btn btn-primary" type="button" disabled={locked} title={locked ? lockTitle : ""} onClick={() => { void handleAssign(); }}>Assign</button>
                )}
              </div>
              <p className="pin-err">{assignErr}</p>
              <div className={`fold${pinOpen ? " is-open" : ""}`}>
                <button
                  className="fold-toggle"
                  type="button"
                  aria-expanded={pinOpen}
                  onClick={() => {
                    track("pin_fold");
                    setPinOpen((v) => !v);
                    window.setTimeout(() => {
                      const row = document.querySelector(".scanner-fleet tr.is-on") as HTMLElement | null;
                      scrollRowAboveDock(row);
                    }, 360);
                  }}
                >
                  PIN
                </button>
                <div className="fold-body">
                  <div className="fold-inner">
                    <PinReadout
                      variant="fold"
                      pin={open.pin}
                      bootPin={open.bootPin}
                      bootPinUnknown={open.bootPinUnknown}
                    />
                    {pinJobWaiting ? (
                      <p className="pin-current-when">Waiting for this scanner to apply the PIN.</p>
                    ) : pinJobFailed ? (
                      <p className="pin-current-when">PIN did not apply on this scanner.</p>
                    ) : null}
                    {pinRemote ? (
                      <div className="detail-row pin-row">
                        <input
                          className="pin-input"
                          type="password"
                          inputMode="numeric"
                          maxLength={6}
                          autoComplete="new-password"
                          placeholder="PIN"
                          aria-label="New PIN"
                          disabled={locked}
                          value={pinNew}
                          onChange={(e) => setPinNew(e.target.value.replace(/\D/g, "").slice(0, 6))}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              void handleSetPin();
                            }
                          }}
                        />
                        <input
                          className="pin-input"
                          type="password"
                          inputMode="numeric"
                          maxLength={6}
                          autoComplete="new-password"
                          placeholder="Again"
                          aria-label="Confirm PIN"
                          disabled={locked}
                          value={pinAgain}
                          onChange={(e) => setPinAgain(e.target.value.replace(/\D/g, "").slice(0, 6))}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              void handleSetPin();
                            }
                          }}
                        />
                        <button className="btn btn-primary" type="button" disabled={locked || pinJobWaiting} title={locked ? lockTitle : pinJobWaiting ? "Waiting for this scanner to apply the PIN." : ""} onClick={() => { void handleSetPin(); }}>Set PIN</button>
                      </div>
                    ) : (
                      <p className="pin-current-when">{remotePinBlockReason(open)}</p>
                    )}
                    <p className="pin-err">{pinErr}</p>
                  </div>
                </div>
              </div>
            </>
          )}
        </section>
      </div>

      <div className={`modal${addOpen ? " is-on" : ""}`} aria-hidden={!addOpen} onClick={() => { track("add_scanner_cancel"); setAddOpen(false); }}>
        <form className="modal-card" onClick={(e) => e.stopPropagation()} onSubmit={(e) => void handleAdd(e)}>
          <h2>Add Scanner</h2>
          <label htmlFor="new-wo">WO number</label>
          <input
            id="new-wo"
            ref={woRef}
            placeholder="W08-011"
            autoComplete="off"
            value={newWo}
            onChange={(e) => { setNewWo(e.target.value); setWoErr(""); }}
          />
          <label htmlFor="new-serial">Serial number</label>
          <input
            id="new-serial"
            placeholder="Device serial"
            autoComplete="off"
            value={newSerial}
            onChange={(e) => { setNewSerial(e.target.value); setWoErr(""); }}
          />
          <p className="pin-err">{woErr}</p>
          <div className="detail-row" style={{ marginTop: "1rem" }}>
            <button className="btn btn-primary" type="submit">Add</button>
            <button className="btn btn-ghost" type="button" onClick={() => { track("add_scanner_cancel"); setAddOpen(false); }}>Cancel</button>
          </div>
        </form>
      </div>

      <div className={`modal${histOpen ? " is-on" : ""}`} aria-hidden={!histOpen} onClick={() => { track("history_done"); setHistOpen(false); }}>
        <div className="modal-card history-card" onClick={(e) => e.stopPropagation()}>
          <div className="history-head">
            <div>
              <h2>{open?.number ?? "History"}</h2>
              <p className="sub">
                {open ? `Added ${fmtDate(open.createdAt)} · ${ageLabel(open.createdAt)} in fleet` : ""}
              </p>
            </div>
            <button className="btn btn-ghost" type="button" onClick={() => { track("history_done"); setHistOpen(false); }}>Done</button>
          </div>
          <div className="hist-body">
            <PinReadout
              variant="history"
              pin={open?.pin}
              bootPin={open?.bootPin}
              bootPinUnknown={open?.bootPinUnknown}
            />
            {pastPins.length > 0 && (
              <>
                <div className="pin-prev-label">Previous PINs</div>
                <div className="pin-prev">{pastPins.map((p) => <span key={p} className="pin-chip">{p}</span>)}</div>
              </>
            )}
            <ul className="timeline">
              {(history ?? []).map((row) => {
                const kind = row.action;
                const title =
                  kind === "assigned" ? "Assigned"
                  : kind === "unassigned" ? "Unassigned"
                  : kind === "added" ? "Added"
                  : kind === "pin_change" ? "PIN set"
                  : kind === "pin_clear" ? "PIN cleared"
                  : kind.replace(/_/g, " ");
                const detail = row.newAssigneeName || row.previousAssigneeName || row.notes || "";
                const pinish = row.notes && /^\d{4,6}$/.test(row.notes) ? row.notes : "";
                const dot =
                  kind === "assigned" || kind === "unassigned" ? "dot-assign"
                  : kind === "pin_change" || kind === "pin_clear" ? "dot-pin"
                  : "";
                return (
                  <li key={row._id}>
                    <span className={`dot ${dot}`}></span>
                    <div>
                      <div className="tl-title">{title}</div>
                      {detail && !pinish ? <div className="tl-detail">{detail}</div> : null}
                      {pinish ? <div className="tl-pin">{pinish}</div> : null}
                      <div className="tl-when">
                        {fmtWhen(row.createdAt)}
                        {kind === "added" ? ` · ${ageLabel(row.createdAt)}` : ""}
                      </div>
                    </div>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>

      <div className={`modal${delOpen ? " is-on" : ""}`} aria-hidden={!delOpen} onClick={() => { track("delete_cancel"); setDelOpen(false); }}>
        <div className="modal-card" onClick={(e) => e.stopPropagation()}>
          <h2>Delete scanner</h2>
          <p className="sub" style={{ margin: ".35rem 0 0" }}>
            {open ? `Remove ${open.number} from the board? The gun keeps this PIN. We keep it on file so the device cannot brick.` : ""}
          </p>
          {open ? (
            <p className="sub" style={{ margin: ".5rem 0 0", fontWeight: 650 }}>
              {boardRemovePinLines(open).join(" · ")}
            </p>
          ) : null}
          <div className="detail-row" style={{ marginTop: "1rem" }}>
            <button className="btn btn-danger" type="button" onClick={() => { void handleDelete(); }}>Delete</button>
            <button className="btn btn-ghost" type="button" onClick={() => { track("delete_cancel"); setDelOpen(false); }}>Cancel</button>
          </div>
        </div>
      </div>

      {showUsage ? (
        <UsageSheet open={usageOpen} userId={userId} onClose={() => setUsageOpen(false)} />
      ) : null}

      <div className="toast-host" aria-live="polite" aria-atomic="true">
        {toast && (
          <div className={`toast ${toast.kind === "ok" ? "toast-ok" : "toast-bad"}${toast.out ? " is-out" : ""}`} role="status">
            <span className="toast-ico">
              {toast.kind === "ok" ? (
                <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M9.15 16.35 4.8 12l1.4-1.4 2.95 2.95 7.05-7.05 1.4 1.4z"/></svg>
              ) : (
                <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="m12 10.6 4.9-4.9 1.4 1.4-4.9 4.9 4.9 4.9-1.4 1.4-4.9-4.9-4.9 4.9-1.4-1.4 4.9-4.9-4.9-4.9 1.4-1.4z"/></svg>
              )}
            </span>
            <span>{toast.text}</span>
          </div>
        )}
      </div>
    </div>
  );
}

export default function ScannerFleetPage() {
  return (
    <Protected minTier={2} requirePermission="equipment.scannerFleet">
      <div className="flex h-screen">
        <Sidebar />
        <main className="flex-1 overflow-auto flex flex-col min-w-0">
          <MobileHeader />
          <div className="scanner-fleet flex-1 overflow-auto">
            <ScannerFleetBoard />
          </div>
        </main>
      </div>
    </Protected>
  );
}
