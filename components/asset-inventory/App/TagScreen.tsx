"use client";

import { useCallback, useMemo, useState } from "react";
import { useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import {
  SITES,
  catalogCaption,
  groupCatalog,
  siteLabel,
  type CatalogKind,
} from "@/lib/asset-inventory/Models/Register";
import { qtyLayoutFor } from "@/lib/asset-inventory/Services/QtyLayout";
import { InvConfirm, InvToast } from "./Views/Chrome";
import {
  CatalogEmpty,
  CatalogSkeleton,
  FirstKindForm,
  KindList,
  KnownKindForm,
  SavedCard,
  SitePicker,
  TagToolbar,
  type SavedTag,
} from "./Views/TagViews";

type Toast = { kind: "ok" | "bad"; text: string };

// MARK: - ViewModel

export default function TagScreen({
  userId,
  siteId,
  onSiteId,
  canCreate,
  catalog,
}: {
  userId: Id<"users">;
  siteId: string;
  onSiteId: (id: string) => void;
  canCreate: boolean;
  catalog: CatalogKind[] | undefined;
}) {
  const createFromKnown = useMutation(api.assetInventory.createFromKnown);
  const rememberKind = useMutation(api.assetInventory.rememberKind);

  const [filter, setFilter] = useState("");
  const [known, setKnown] = useState<CatalogKind | null>(null);
  const [firstTime, setFirstTime] = useState(false);
  const [serial, setSerial] = useState("");
  const [description, setDescription] = useState("");
  const [notes, setNotes] = useState("");
  const [manufacturer, setManufacturer] = useState("");
  const [model, setModel] = useState("");
  const [assetType, setAssetType] = useState("computer");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<SavedTag | null>(null);
  const [toast, setToast] = useState<Toast | null>(null);
  const [openType, setOpenType] = useState<string | null>(null);
  const [sitePrompt, setSitePrompt] = useState<"known" | "first" | null>(null);

  const site = SITES.find((item) => item.id === siteId);
  const groups = useMemo(() => {
    const needle = filter.trim().toLowerCase();
    const rows = (catalog ?? []).filter((item) => {
      if (!needle) return true;
      return catalogCaption(item).toLowerCase().includes(needle) || item.assetType.toLowerCase().includes(needle);
    });
    return groupCatalog(rows);
  }, [catalog, filter]);
  const qtyLayout = useMemo(() => qtyLayoutFor(groups, siteId), [groups, siteId]);

  const resetForm = () => {
    setSerial("");
    setDescription("");
    setNotes("");
    setManufacturer("");
    setModel("");
    setError("");
  };

  const saveKnown = async () => {
    if (!known) return;
    setSaving(true);
    setError("");
    try {
      const result = await createFromKnown({
        requestingUserId: userId,
        catalogId: known.catalogId,
        locationId: siteId,
        serialNumber: serial || undefined,
        description: description || undefined,
        notes: notes || undefined,
      });
      setSitePrompt(null);
      setSaved({
        assetId: result.assetId,
        catalogId: result.catalogId,
        caption: catalogCaption(known),
        serial: serial || undefined,
      });
      resetForm();
      setKnown(null);
      setToast({ kind: "ok", text: `${result.assetId} saved` });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save");
    } finally {
      setSaving(false);
    }
  };

  const saveFirst = async () => {
    setSaving(true);
    setError("");
    try {
      const result = await rememberKind({
        requestingUserId: userId,
        assetType,
        locationId: siteId,
        manufacturer,
        model: model || undefined,
        serialNumber: serial || undefined,
        description: description || undefined,
        notes: notes || undefined,
      });
      setSitePrompt(null);
      setSaved({
        assetId: result.assetId,
        catalogId: result.catalogId,
        caption: catalogCaption({ assetType, manufacturer, model }),
        serial: serial || undefined,
      });
      resetForm();
      setFirstTime(false);
      setToast({ kind: "ok", text: `${result.assetId} saved` });
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save");
    } finally {
      setSaving(false);
    }
  };

  const confirmSite = () => {
    if (sitePrompt === "known") void saveKnown();
    if (sitePrompt === "first") void saveFirst();
  };

  const dismissToast = useCallback(() => setToast(null), []);

  const sitePromptDialog = sitePrompt ? (
    <InvConfirm
      title="Is this the right site?"
      ok="Save"
      busy={saving}
      onCancel={() => { if (!saving) setSitePrompt(null); }}
      onOk={confirmSite}
    >
      <p>
        This will be tagged at <strong>{siteLabel(siteId)}</strong>.
        Wrong site means it shows up in the wrong building.
      </p>
    </InvConfirm>
  ) : null;

  const toastNode = toast
    ? <InvToast kind={toast.kind} text={toast.text} onDone={dismissToast} />
    : null;

  if (saved) {
    return (
      <div className="inv-stage inv-add">
        {toastNode}
        <div className="inv-toolbar">
          <SitePicker siteId={siteId} onSiteId={onSiteId} />
        </div>
        <SavedCard
          saved={saved}
          siteCode={site?.code}
          onAddAnother={() => {
            const row = catalog?.find((item) => item.catalogId === saved.catalogId) ?? null;
            setKnown(row);
            setSaved(null);
          }}
          onBack={() => setSaved(null)}
        />
      </div>
    );
  }

  if (known) {
    return (
      <div className="inv-stage inv-add">
        {sitePromptDialog}
        <div className="inv-toolbar">
          <SitePicker siteId={siteId} onSiteId={onSiteId} />
        </div>
        <KnownKindForm
          known={known}
          siteId={siteId}
          serial={serial}
          description={description}
          notes={notes}
          error={error}
          saving={saving}
          canCreate={canCreate}
          onSerial={setSerial}
          onDescription={setDescription}
          onNotes={setNotes}
          onBack={() => { setKnown(null); setError(""); }}
          onSubmit={() => setSitePrompt("known")}
        />
      </div>
    );
  }

  if (firstTime) {
    return (
      <div className="inv-stage inv-add">
        {sitePromptDialog}
        <FirstKindForm
          siteId={siteId}
          onSiteId={onSiteId}
          assetType={assetType}
          manufacturer={manufacturer}
          model={model}
          serial={serial}
          description={description}
          notes={notes}
          error={error}
          saving={saving}
          canCreate={canCreate}
          onAssetType={setAssetType}
          onManufacturer={setManufacturer}
          onModel={setModel}
          onSerial={setSerial}
          onDescription={setDescription}
          onNotes={setNotes}
          onBack={() => { setFirstTime(false); setError(""); }}
          onSubmit={() => setSitePrompt("first")}
        />
      </div>
    );
  }

  return (
    <div className="inv-stage inv-add">
      {toastNode}
      <TagToolbar
        siteId={siteId}
        onSiteId={onSiteId}
        filter={filter}
        onFilter={setFilter}
        canCreate={canCreate}
        onNewKind={() => { setFirstTime(true); setError(""); }}
      />
      {catalog === undefined ? (
        <CatalogSkeleton />
      ) : groups.length === 0 ? (
        <CatalogEmpty catalogLength={catalog.length} />
      ) : (
        <KindList
          groups={groups}
          filter={filter}
          siteId={siteId}
          openType={openType}
          qtyLayout={qtyLayout}
          onToggleType={(typeId, currentlyOpen) => setOpenType(currentlyOpen ? null : typeId)}
          onPick={(item) => { setKnown(item); setError(""); }}
        />
      )}
    </div>
  );
}
