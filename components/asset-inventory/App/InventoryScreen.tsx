"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import Button from "@/components/ui/Button";
import Callout from "@/components/ui/Callout";
import ScrollArea from "@/components/ui/ScrollArea";
import {
  SITES,
  belongsAtHq,
  filterAssets,
  formFromAsset,
  siteLabel,
  type Asset,
  type AssetEditForm,
} from "@/lib/asset-inventory/Models/Register";
import { downloadInventoryCsv } from "@/lib/asset-inventory/Services/CsvExport";
import { useMountAfterClose, useWideList } from "./Expand";
import { InvSearch, InvSelect, InvToast } from "./Views/Chrome";
import {
  AssetTableRows,
  InventoryEditor,
  InventoryEmpty,
  InventorySkeleton,
  MobileAssetRow,
} from "./Views/InventoryViews";

type BoardAsset = Asset & {
  assignedToPersonnelId?: Id<"personnel">;
};

type Toast = { kind: "ok" | "bad"; text: string };

// MARK: - ViewModel

export default function InventoryScreen({
  userId,
  siteId,
  onSiteId,
  canEdit,
  assets,
}: {
  userId: Id<"users">;
  siteId: string;
  onSiteId: (id: string) => void;
  canEdit: boolean;
  assets: BoardAsset[] | undefined;
}) {
  const updateAsset = useMutation(api.assetInventory.update);
  const removeAsset = useMutation(api.assetInventory.remove);
  const rehomeHq = useMutation(api.assetInventory.rehomeHq);

  const [query, setQuery] = useState("");
  const [scope, setScope] = useState<"all" | "site">("all");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const [editing, setEditing] = useState<BoardAsset | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [showQr, setShowQr] = useState(false);
  const [form, setForm] = useState<AssetEditForm>(formFromAsset({
    assetId: "",
    assetType: "computer",
    status: "deployed",
    locationId: "loc-w08",
  }));

  const events = useQuery(
    api.assetInventory.listEvents,
    userId && editing
      ? { requestingUserId: userId, assetId: editing.assetId }
      : "skip",
  );

  const rows = useMemo(() => {
    const site = scope === "site" ? siteId : "all";
    return filterAssets(assets ?? [], site, query);
  }, [assets, scope, siteId, query]);
  const showSite = scope === "all";
  const wide = useWideList();
  const keepDetail = useMountAfterClose(!!editing);
  const lastEdit = useRef<BoardAsset | null>(null);
  if (editing) lastEdit.current = editing;
  const shownEdit = editing ?? (keepDetail ? lastEdit.current : null);

  const dismissEdit = useCallback(() => {
    setEditing(null);
    setConfirmRemove(false);
    setShowQr(false);
    setError("");
  }, []);

  const cancelEdit = useCallback(() => {
    if (editing) setForm(formFromAsset(editing));
    dismissEdit();
  }, [dismissEdit, editing]);

  const openEdit = (asset: BoardAsset) => {
    if (editing?.assetId === asset.assetId) {
      cancelEdit();
      return;
    }
    setForm(formFromAsset(asset));
    setEditing(asset);
    setConfirmRemove(false);
    setShowQr(false);
    setError("");
  };

  useEffect(() => {
    if (!editing) return;
    function onKey(event: KeyboardEvent) {
      if (event.key === "Escape") cancelEdit();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [cancelEdit, editing]);

  const didRehomeHq = useRef(false);
  useEffect(() => {
    if (!canEdit || didRehomeHq.current) return;
    const needs = (assets ?? []).some((asset) => belongsAtHq(asset) && asset.locationId !== "loc-hq");
    if (!needs) return;
    didRehomeHq.current = true;
    void rehomeHq({ requestingUserId: userId }).catch(() => {
      didRehomeHq.current = false;
    });
  }, [assets, canEdit, rehomeHq, userId]);

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    if (!editing) return;
    setSaving(true);
    setError("");
    try {
      await updateAsset({
        requestingUserId: userId,
        assetId: editing.assetId,
        status: form.status,
        locationId: form.locationId,
        manufacturer: form.manufacturer,
        model: form.model,
        serialNumber: form.serialNumber,
        description: form.description,
        notes: form.notes,
      });
      setToast({ kind: "ok", text: `${editing.assetId} updated` });
      setEditing({
        ...editing,
        status: form.status,
        locationId: form.locationId,
        manufacturer: form.manufacturer,
        model: form.model,
        serialNumber: form.serialNumber,
        description: form.description,
        notes: form.notes,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save");
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async () => {
    if (!editing) return;
    setSaving(true);
    setError("");
    try {
      await removeAsset({ requestingUserId: userId, assetId: editing.assetId });
      setToast({ kind: "ok", text: `${editing.assetId} removed` });
      dismissEdit();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not remove");
    } finally {
      setSaving(false);
    }
  };

  const dismissToast = useCallback(() => setToast(null), []);

  const editor = shownEdit ? (
    <InventoryEditor
      asset={shownEdit}
      form={form}
      events={events}
      error={error}
      saving={saving}
      canEdit={canEdit}
      confirmRemove={confirmRemove}
      showQr={showQr}
      onForm={setForm}
      onToggleQr={() => setShowQr((on) => !on)}
      onAskRemove={() => setConfirmRemove(true)}
      onKeep={() => setConfirmRemove(false)}
      onRemove={() => { void handleRemove(); }}
      onCancel={cancelEdit}
      onSave={handleSave}
    />
  ) : null;

  return (
    <div className="inv-stage">
      {toast ? <InvToast kind={toast.kind} text={toast.text} onDone={dismissToast} /> : null}

      <div className="inv-toolbar">
        <InvSelect
          value={scope === "all" ? "all" : siteId}
          onChange={(value) => {
            if (value === "all") {
              setScope("all");
              return;
            }
            setScope("site");
            onSiteId(value);
          }}
          aria-label="Site"
        >
          <option value="all">All sites</option>
          {SITES.map((site) => (
            <option key={site.id} value={site.id}>{siteLabel(site.id)}</option>
          ))}
        </InvSelect>
        <InvSearch value={query} onChange={setQuery} placeholder="Find serial, make, or model" />
        <div className="inv-toolbar-end">
          <Button variant="secondary" size="sm" onClick={() => downloadInventoryCsv(rows)}>CSV</Button>
        </div>
      </div>

      {error && !editing ? (
        <div className="mb-3">
          <Callout tone="danger" title="Could not finish">{error}</Callout>
        </div>
      ) : null}

      {assets === undefined ? (
        <InventorySkeleton />
      ) : rows.length === 0 ? (
        <InventoryEmpty total={assets.length} />
      ) : !wide ? (
        <div className="inv-list-scroll">
          <ScrollArea>
            <div className="inv-assets">
              {rows.map((asset) => {
                const open = editing?.assetId === asset.assetId;
                const show = shownEdit?.assetId === asset.assetId;
                return (
                  <MobileAssetRow
                    key={asset.assetId}
                    asset={asset}
                    open={open}
                    showSite={showSite}
                    onToggle={() => openEdit(asset)}
                  >
                    {show ? editor : null}
                  </MobileAssetRow>
                );
              })}
            </div>
          </ScrollArea>
        </div>
      ) : (
        <div className="inv-table-wrap">
          <ScrollArea className="inv-table-scroll">
            <table className={`inv-table${showSite ? "" : " is-site-off"}`}>
              <colgroup>
                <col />
                <col />
                <col />
                <col className="inv-site" />
                <col className="inv-chev" />
              </colgroup>
              <thead>
                <tr>
                  <th>Type</th>
                  <th>Model</th>
                  <th>Serial</th>
                  <th className="inv-site">Site</th>
                  <th className="inv-chev" aria-hidden />
                </tr>
              </thead>
              {rows.map((asset) => {
                const open = editing?.assetId === asset.assetId;
                const show = shownEdit?.assetId === asset.assetId;
                return (
                  <AssetTableRows
                    key={asset.assetId}
                    asset={asset}
                    open={open}
                    keep={show}
                    showSite={showSite}
                    onToggle={() => openEdit(asset)}
                  >
                    {show ? editor : null}
                  </AssetTableRows>
                );
              })}
            </table>
          </ScrollArea>
        </div>
      )}
    </div>
  );
}
