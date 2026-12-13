"use client";

import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { QRCodeSVG } from "qrcode.react";
import Button from "@/components/ui/Button";
import Callout from "@/components/ui/Callout";
import {
  SITES,
  assetTypeLabel,
  eventTypeLabel,
  modelName,
  siteLabel,
  statusChoices,
  type Asset,
  type AssetEditForm,
  type InventoryEvent,
} from "@/lib/asset-inventory/Models/Register";
import { useFoldOpen, useMountAfterClose, useScrollOnExpand } from "../Expand";
import { InvChevron, InvField, InvNotes, InvSelect } from "./Chrome";

export function AssetDetail({
  open,
  children,
}: {
  open: boolean;
  children: ReactNode;
}) {
  const mounted = useMountAfterClose(open);
  const fold = useFoldOpen(open);
  if (!mounted) return null;
  return (
    <div className={`inv-detail${fold ? " is-open" : ""}`}>
      <div className="inv-detail-inner">{children}</div>
    </div>
  );
}

export function MobileAssetRow({
  asset,
  open,
  showSite,
  onToggle,
  children,
}: {
  asset: Asset;
  open: boolean;
  showSite: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const wrapRef = useScrollOnExpand<HTMLDivElement>(open);
  return (
    <div ref={wrapRef} className={`inv-row-wrap${open ? " is-open" : ""}`}>
      <button
        type="button"
        className={`inv-asset${open ? " is-on" : ""}`}
        aria-expanded={open}
        onClick={onToggle}
      >
        <span className="inv-asset-top">
          <span className="inv-asset-title">{modelName(asset)}</span>
          <InvChevron open={open} />
        </span>
        <span className="inv-asset-meta">
          {[assetTypeLabel(asset.assetType), showSite ? siteLabel(asset.locationId) : null]
            .filter(Boolean)
            .join(" · ") || "—"}
        </span>
      </button>
      <AssetDetail open={open}>{children}</AssetDetail>
    </div>
  );
}

export function AssetTableRows({
  asset,
  open,
  keep,
  showSite,
  onToggle,
  children,
}: {
  asset: Asset;
  open: boolean;
  keep: boolean;
  showSite: boolean;
  onToggle: () => void;
  children: ReactNode;
}) {
  const ref = useScrollOnExpand<HTMLTableSectionElement>(open);
  const serial = asset.serialNumber || "—";
  return (
    <tbody ref={ref}>
      <tr className={`inv-asset-line${open ? " is-on" : ""}`} onClick={onToggle}>
        <td>{assetTypeLabel(asset.assetType)}</td>
        <td>{modelName(asset)}</td>
        <td className="inv-muted" style={{ fontFamily: "ui-monospace, Consolas, monospace" }}>
          {serial}
        </td>
        <td className="inv-site">{showSite ? siteLabel(asset.locationId) : null}</td>
        <td className="inv-chev" aria-hidden>
          <InvChevron open={open} />
        </td>
      </tr>
      {keep || open ? (
        <tr className={`inv-detail-row${open ? " is-open" : ""}`} onClick={(event) => event.stopPropagation()}>
          <td colSpan={5}>
            <AssetDetail open={open}>{children}</AssetDetail>
          </td>
        </tr>
      ) : null}
    </tbody>
  );
}

export function InvHistory({
  assetId,
  events,
}: {
  assetId: string;
  events: InventoryEvent[] | undefined;
}) {
  const [open, setOpen] = useState(false);
  const logRef = useScrollOnExpand<HTMLDivElement>(open);

  useEffect(() => {
    setOpen(false);
  }, [assetId]);

  if (!events?.length) return null;
  const count = events.length;
  return (
    <div className="inv-field">
      <span className="inv-field-label">History</span>
      <div ref={logRef} className={`inv-log${open ? " is-open" : ""}`}>
        <button
          type="button"
          className="inv-log-toggle"
          aria-expanded={open}
          onClick={() => setOpen((on) => !on)}
        >
          <span>
            {count} {count === 1 ? "change" : "changes"}
          </span>
          <InvChevron open={open} />
        </button>
        <div className={`inv-log-body${open ? " is-open" : ""}`}>
          <div className="inv-log-body-inner">
            {open ? (
              <div className="inv-log-entries">
                {events.map((event) => (
                  <p key={event.eventId} className="text-sm theme-text-secondary">
                    <span className="font-medium theme-text-primary">{eventTypeLabel(event.eventType)}</span>
                    {event.notes ? ` · ${event.notes}` : ""}
                    <span className="block text-xs theme-text-tertiary">
                      {new Date(event.occurredAt).toLocaleString()}
                    </span>
                  </p>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </div>
  );
}

export function InventoryEditor({
  asset,
  form,
  events,
  error,
  saving,
  canEdit,
  confirmRemove,
  showQr,
  onForm,
  onToggleQr,
  onAskRemove,
  onKeep,
  onRemove,
  onCancel,
  onSave,
}: {
  asset: Asset;
  form: AssetEditForm;
  events: InventoryEvent[] | undefined;
  error: string;
  saving: boolean;
  canEdit: boolean;
  confirmRemove: boolean;
  showQr: boolean;
  onForm: (next: AssetEditForm) => void;
  onToggleQr: () => void;
  onAskRemove: () => void;
  onKeep: () => void;
  onRemove: () => void;
  onCancel: () => void;
  onSave: (event: FormEvent) => void;
}) {
  const patch = (partial: Partial<AssetEditForm>) => onForm({ ...form, ...partial });
  return (
    <form onSubmit={onSave} className="inv-form">
      {error ? <Callout tone="danger" title="Could not save">{error}</Callout> : null}
      {confirmRemove ? (
        <Callout tone="warning" title={`Remove ${asset.assetId}?`}>
          The ID is never reused.
          <div className="mt-2 flex gap-2">
            <Button type="button" variant="danger" size="sm" onClick={onRemove} disabled={saving}>Remove</Button>
            <Button type="button" variant="secondary" size="sm" onClick={onKeep} disabled={saving}>Keep</Button>
          </div>
        </Callout>
      ) : null}
      {showQr ? (
        <div className="inv-saved" style={{ paddingTop: 0, margin: 0, maxWidth: "none" }}>
          <div className="inv-qr">
            <QRCodeSVG value={asset.assetId} size={168} />
          </div>
          <p className="inv-asset-meta">{modelName(asset)}</p>
        </div>
      ) : null}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <InvField label="Status">
          <InvSelect value={form.status} onChange={(value) => patch({ status: value })} disabled={!canEdit}>
            {statusChoices(form.status).map((status) => <option key={status.id} value={status.id}>{status.name}</option>)}
          </InvSelect>
        </InvField>
        <InvField label="Site">
          <InvSelect value={form.locationId} onChange={(value) => patch({ locationId: value })} disabled={!canEdit}>
            {SITES.map((site) => <option key={site.id} value={site.id}>{siteLabel(site.id)}</option>)}
          </InvSelect>
        </InvField>
        <InvField label="Manufacturer">
          <input className="theme-input" value={form.manufacturer} onChange={(e) => patch({ manufacturer: e.target.value })} disabled={!canEdit} />
        </InvField>
        <InvField label="Model">
          <input className="theme-input" value={form.model} onChange={(e) => patch({ model: e.target.value })} disabled={!canEdit} />
        </InvField>
        <div className="sm:col-span-2">
          <InvField label="Serial">
            <input className="theme-input" value={form.serialNumber} onChange={(e) => patch({ serialNumber: e.target.value })} disabled={!canEdit} />
          </InvField>
        </div>
        <div className="sm:col-span-2">
          <InvField label="Short description">
            <input className="theme-input" value={form.description} onChange={(e) => patch({ description: e.target.value })} disabled={!canEdit} />
          </InvField>
        </div>
        <div className="sm:col-span-2">
          <InvField label="Notes">
            <InvNotes value={form.notes} onChange={(notes) => patch({ notes })} disabled={!canEdit} />
          </InvField>
        </div>
      </div>
      <InvHistory assetId={asset.assetId} events={events} />
      <div className="inv-actions">
        <Button type="button" variant="secondary" onClick={onToggleQr}>
          {showQr ? "Hide QR" : "Label / QR"}
        </Button>
        {canEdit && !confirmRemove ? (
          <Button type="button" variant="danger" onClick={onAskRemove} disabled={saving}>Remove</Button>
        ) : null}
        <Button type="button" variant="secondary" onClick={onCancel}>Cancel</Button>
        {canEdit ? <Button type="submit" variant="primary" disabled={saving}>{saving ? "Saving…" : "Save"}</Button> : null}
      </div>
    </form>
  );
}

export function InventorySkeleton() {
  return (
    <div className="inv-card inv-card-pad space-y-3">
      <div className="inv-skel" style={{ width: "30%" }} />
      <div className="inv-skel" />
      <div className="inv-skel" style={{ width: "80%" }} />
      <div className="inv-skel" style={{ width: "55%" }} />
    </div>
  );
}

export function InventoryEmpty({ total }: { total: number }) {
  return (
    <div className="inv-card">
      <p className="inv-empty">
        {total === 0
          ? "No tagged assets yet. Add the first one from Tag."
          : "No assets match this site or search."}
      </p>
    </div>
  );
}
