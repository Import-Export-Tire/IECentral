"use client";

import { QRCodeSVG } from "qrcode.react";
import Button from "@/components/ui/Button";
import Callout from "@/components/ui/Callout";
import {
  ASSET_TYPES,
  SITES,
  catalogCaption,
  siteLabel,
  type CatalogGroup,
  type CatalogKind,
} from "@/lib/asset-inventory/Models/Register";
import type { QtyLayout } from "@/lib/asset-inventory/Services/QtyLayout";
import { InvChevron, InvDot, InvField, InvSearch, InvSelect, InvStat } from "./Chrome";

export type SavedTag = {
  assetId: string;
  catalogId?: string | null;
  caption: string;
  serial?: string;
};

export function SitePicker({
  siteId,
  onSiteId,
}: {
  siteId: string;
  onSiteId: (id: string) => void;
}) {
  return (
    <InvSelect value={siteId} onChange={onSiteId} aria-label="Site">
      {SITES.map((item) => (
        <option key={item.id} value={item.id}>{siteLabel(item.id)}</option>
      ))}
    </InvSelect>
  );
}

export function TagToolbar({
  siteId,
  onSiteId,
  filter,
  onFilter,
  canCreate,
  onNewKind,
}: {
  siteId: string;
  onSiteId: (id: string) => void;
  filter: string;
  onFilter: (value: string) => void;
  canCreate: boolean;
  onNewKind: () => void;
}) {
  return (
    <div className="inv-toolbar">
      <SitePicker siteId={siteId} onSiteId={onSiteId} />
      <InvSearch value={filter} onChange={onFilter} placeholder="Filter type, make, or model" />
      {canCreate ? (
        <div className="inv-toolbar-end">
          <Button variant="secondary" size="sm" onClick={onNewKind}>
            New kind
          </Button>
        </div>
      ) : null}
    </div>
  );
}

export function KindList({
  groups,
  filter,
  siteId,
  openType,
  qtyLayout,
  onToggleType,
  onPick,
}: {
  groups: CatalogGroup<CatalogKind>[];
  filter: string;
  siteId: string;
  openType: string | null;
  qtyLayout: QtyLayout;
  onToggleType: (typeId: string, currentlyOpen: boolean) => void;
  onPick: (item: CatalogKind) => void;
}) {
  const searching = filter.trim().length > 0;
  return (
    <div className="inv-folds">
      {groups.map((group) => {
        const open = searching || openType === group.typeId;
        const here = group.items.reduce((sum, item) => sum + (item.hereBySite[siteId] ?? 0), 0);
        return (
          <section key={group.typeId} className={`inv-fold${open ? " is-open" : ""}`}>
            <button
              type="button"
              className="inv-fold-toggle"
              aria-expanded={open}
              onClick={() => onToggleType(group.typeId, open && !searching)}
            >
              <span className="inv-fold-copy">
                <span className="inv-fold-title">{group.label}</span>
                <span className="inv-fold-count">
                  <InvStat n={here} label="here" digits={qtyLayout.qtyCh} />
                  <InvDot slack={qtyLayout.slackCh} />
                  <InvStat n={group.items.length} label={group.items.length === 1 ? "kind" : "kinds"} digits={qtyLayout.qtyCh} />
                </span>
              </span>
            </button>
            <div className="inv-fold-body" aria-hidden={!open} inert={!open || undefined}>
              <div className="inv-fold-inner inv-fold-kinds">
                {group.items.map((item) => (
                  <button
                    key={item.catalogId}
                    type="button"
                    className="inv-row"
                    onClick={() => onPick(item)}
                  >
                    <span className="inv-row-copy">
                      <span className="inv-row-title">{catalogCaption(item)}</span>
                      <span className="inv-row-meta">
                        <InvStat n={item.hereBySite[siteId] ?? 0} label="here" digits={qtyLayout.qtyCh} />
                        <InvDot slack={qtyLayout.slackCh} />
                        <InvStat n={item.countTotal} label="company-wide" digits={qtyLayout.qtyCh} />
                      </span>
                    </span>
                    <InvChevron />
                  </button>
                ))}
              </div>
            </div>
          </section>
        );
      })}
    </div>
  );
}

export function SavedCard({
  saved,
  siteCode,
  onAddAnother,
  onBack,
}: {
  saved: SavedTag;
  siteCode?: string;
  onAddAnother: () => void;
  onBack: () => void;
}) {
  return (
    <div className="inv-saved">
      <Callout tone="success" title="Saved to inventory">
        IDs are issued once and never reused.
      </Callout>
      <div className="inv-card inv-card-pad">
        <div className="inv-qr">
          <QRCodeSVG value={saved.assetId} size={168} />
        </div>
        <p className="inv-id" style={{ fontSize: "1.05rem" }}>{saved.assetId}</p>
        <p className="inv-asset-meta">
          {saved.caption}
          {saved.serial ? ` · ${saved.serial}` : ""}
          {siteCode ? ` · ${siteCode}` : ""}
        </p>
      </div>
      <div className="inv-actions">
        {saved.catalogId ? (
          <Button variant="primary" onClick={onAddAnother}>
            Add another {saved.caption}
          </Button>
        ) : null}
        <Button variant="secondary" onClick={onBack}>Back to Add</Button>
      </div>
    </div>
  );
}

export function KnownKindForm({
  known,
  siteId,
  serial,
  description,
  notes,
  error,
  saving,
  canCreate,
  onSerial,
  onDescription,
  onNotes,
  onBack,
  onSubmit,
}: {
  known: CatalogKind;
  siteId: string;
  serial: string;
  description: string;
  notes: string;
  error: string;
  saving: boolean;
  canCreate: boolean;
  onSerial: (value: string) => void;
  onDescription: (value: string) => void;
  onNotes: (value: string) => void;
  onBack: () => void;
  onSubmit: () => void;
}) {
  return (
    <>
      <button type="button" className="inv-back" onClick={onBack}>
        Known equipment
      </button>
      <h2 className="inv-title">{catalogCaption(known)}</h2>
      <p className="inv-lede">
        {known.hereBySite[siteId] ?? 0} at {siteLabel(siteId)} · {known.countTotal} company-wide
      </p>
      <form
        onSubmit={(event) => { event.preventDefault(); onSubmit(); }}
        className="inv-card inv-card-pad inv-form"
      >
        {error ? <Callout tone="danger" title="Could not save">{error}</Callout> : null}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <InvField label="Serial number">
            <input className="theme-input" value={serial} onChange={(e) => onSerial(e.target.value)} autoFocus autoCapitalize="characters" />
          </InvField>
          <InvField label="Short description">
            <input className="theme-input" value={description} onChange={(e) => onDescription(e.target.value)} />
          </InvField>
          <div className="sm:col-span-2">
            <InvField label="Notes">
              <input className="theme-input" value={notes} onChange={(e) => onNotes(e.target.value)} />
            </InvField>
          </div>
        </div>
        {canCreate ? (
          <div className="inv-actions">
            <Button type="submit" variant="primary" disabled={saving}>{saving ? "Saving…" : "Save"}</Button>
          </div>
        ) : (
          <Callout tone="warning" title="Read only">You can look, but you cannot tag new assets.</Callout>
        )}
      </form>
    </>
  );
}

export function FirstKindForm({
  siteId,
  onSiteId,
  assetType,
  manufacturer,
  model,
  serial,
  description,
  notes,
  error,
  saving,
  canCreate,
  onAssetType,
  onManufacturer,
  onModel,
  onSerial,
  onDescription,
  onNotes,
  onBack,
  onSubmit,
}: {
  siteId: string;
  onSiteId: (id: string) => void;
  assetType: string;
  manufacturer: string;
  model: string;
  serial: string;
  description: string;
  notes: string;
  error: string;
  saving: boolean;
  canCreate: boolean;
  onAssetType: (value: string) => void;
  onManufacturer: (value: string) => void;
  onModel: (value: string) => void;
  onSerial: (value: string) => void;
  onDescription: (value: string) => void;
  onNotes: (value: string) => void;
  onBack: () => void;
  onSubmit: () => void;
}) {
  return (
    <>
      <div className="inv-kind-head">
        <SitePicker siteId={siteId} onSiteId={onSiteId} />
        <h2 className="inv-title">First time seeing this kind</h2>
        <Button type="button" variant="primary" onClick={onBack}>
          Back
        </Button>
      </div>
      <form
        onSubmit={(event) => { event.preventDefault(); onSubmit(); }}
        className="inv-card inv-card-pad inv-form"
      >
        {error ? <Callout tone="danger" title="Could not save">{error}</Callout> : null}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <InvField label="Type">
            <InvSelect value={assetType} onChange={onAssetType}>
              {ASSET_TYPES.map((type) => <option key={type.id} value={type.id}>{type.name}</option>)}
            </InvSelect>
          </InvField>
          <InvField label="Manufacturer">
            <input className="theme-input" value={manufacturer} onChange={(e) => onManufacturer(e.target.value)} required />
          </InvField>
          <InvField label="Model">
            <input className="theme-input" value={model} onChange={(e) => onModel(e.target.value)} />
          </InvField>
          <InvField label="Serial (if readable)">
            <input className="theme-input" value={serial} onChange={(e) => onSerial(e.target.value)} autoCapitalize="characters" />
          </InvField>
          <div className="sm:col-span-2">
            <InvField label="Short description">
              <input className="theme-input" value={description} onChange={(e) => onDescription(e.target.value)} />
            </InvField>
          </div>
          <div className="sm:col-span-2">
            <InvField label="Notes">
              <input className="theme-input" value={notes} onChange={(e) => onNotes(e.target.value)} />
            </InvField>
          </div>
        </div>
        {canCreate ? (
          <div className="inv-actions">
            <Button type="submit" variant="primary" disabled={saving}>{saving ? "Saving…" : "Save"}</Button>
          </div>
        ) : (
          <Callout tone="warning" title="Read only">You can look, but you cannot tag new assets.</Callout>
        )}
      </form>
    </>
  );
}

export function CatalogSkeleton() {
  return (
    <div className="inv-card inv-card-pad space-y-3">
      <div className="inv-skel" style={{ width: "40%" }} />
      <div className="inv-skel" />
      <div className="inv-skel" style={{ width: "70%" }} />
    </div>
  );
}

export function CatalogEmpty({ catalogLength }: { catalogLength: number }) {
  return (
    <div className="inv-card">
      <p className="inv-empty">
        {catalogLength === 0
          ? "No known equipment yet. Add the first of a kind to remember it here."
          : "No kinds match this search."}
      </p>
    </div>
  );
}
