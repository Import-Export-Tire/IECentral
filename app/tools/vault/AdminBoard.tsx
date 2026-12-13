"use client";

import { ReactNode, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Button from "@/components/ui/Button";
import Warning from "@/components/ui/Warning";
import VaultModal from "./VaultModal";
import {
  VAULT_SITES,
  isSitesSection,
  itemSlots,
  matchRepeatable,
  matchSlot,
  matchesCatalogQuery,
  sectionKey,
  sectionMatchesQuery,
  siteHeading,
  siteMatchesQuery,
  slotMatchesQuery,
  slotsForSite,
  slotKey,
  type VaultCatalogItem,
  type VaultCatalogSection,
  type VaultSite,
  type VaultSlot,
} from "@/lib/vault/catalog";
import {
  canAddDesk,
  canRemoveDesk,
  computerIndex,
  computerKind,
  deskCountForSite,
  isComputerLoginKind,
  isDeskKind,
  maxFilledDesk,
  readDeskOverrides,
  writeDeskOverrides,
} from "@/lib/vault/siteDesks";
import {
  canAddExtra,
  canAddSiteExtra,
  extrasForSite,
  nextExtraItem,
  nextSiteExtraItem,
  pruneEmptyExtras,
  readSectionExtras,
  writeSectionExtras,
  type ExtraCatalogItem,
} from "@/lib/vault/sectionExtras";
import { addHiddenSlot, hideKey, readHiddenSlots } from "@/lib/vault/hiddenSlots";
import { peopleForSection, peopleForSite, type VaultGrant } from "@/lib/vault/grants";
import { computerListMeta, isShared, type VaultLogin } from "@/lib/vault/model";
import type { Id } from "@/convex/_generated/dataModel";
import {
  VaultRow,
  VaultSectionChevron,
  VaultStepper,
  VaultSwap,
  vaultRowFoldMs,
} from "./Fields";
import { useVaultToast } from "./toast";
import { catalogRowMeta, draftRowMeta, loginListMeta, loginRowMeta, rowHeading, type LoginDraft } from "./LoginPanel";
import { scrollVaultRowIntoView, useScrollOnExpand } from "./scroll";
import { PeoplePicker } from "./Views/PeoplePicker";
import type { VaultPerson } from "./App/types";

function useSiteDeskCounts(
  logins: VaultLogin[],
  remote: Record<string, number>,
  persist?: (site: string, count: number) => void | Promise<void>,
) {
  const [local, setLocal] = useState<Record<string, number>>(() => readDeskOverrides());

  const desks = useMemo(
    () =>
      Object.fromEntries(
        VAULT_SITES.map((site) => [
          site.code,
          deskCountForSite(site.code, {
            override: local[site.code] ?? remote[site.code],
            filled: maxFilledDesk(logins, site.code),
          }),
        ]),
      ),
    [logins, local, remote],
  );

  function setDeskCount(site: string, count: number) {
    setLocal((current) => ({ ...current, [site]: count }));
    if (!persist) {
      writeDeskOverrides({ ...readDeskOverrides(), [site]: count });
      return;
    }
    void Promise.resolve(persist(site, count)).catch(() => {
      writeDeskOverrides({ ...readDeskOverrides(), [site]: count });
    });
  }

  return { desks, setDeskCount };
}

function useSectionExtras() {
  const [extras, setExtras] = useState<Record<string, ExtraCatalogItem[]>>({});

  useEffect(() => {
    setExtras(readSectionExtras());
  }, []);

  function setSectionExtras(key: string, rows: ExtraCatalogItem[]) {
    setExtras((current) => {
      const next = { ...current, [key]: rows };
      writeSectionExtras(next);
      return next;
    });
  }

  const pruneExtras = useCallback((keepKind: (kind: string) => boolean) => {
    setExtras((current) => {
      const next = pruneEmptyExtras(current, keepKind);
      if (next === current) return current;
      writeSectionExtras(next);
      return next;
    });
  }, []);

  return { extras, setSectionExtras, pruneExtras };
}

function useHiddenSlots() {
  const [hidden, setHidden] = useState<string[]>([]);

  useEffect(() => {
    setHidden(readHiddenSlots());
  }, []);

  function hideSlot(kind: string, site?: string) {
    addHiddenSlot(kind, site);
    setHidden(readHiddenSlots());
  }

  return { hidden: new Set(hidden), hideSlot };
}

function extraKindIsOpen(kind: string, openKey: string | null, leavingKeys: string[] = []) {
  return [openKey, ...leavingKeys].some((key) => {
    if (!key) return false;
    return key === slotKey(kind) || key.startsWith(`${kind}|`);
  });
}

function isUnsavedComposerKey(
  key: string,
  extras: Record<string, ExtraCatalogItem[]>,
  savedKinds: Set<string>,
  logins: VaultLogin[],
) {
  const [kind, site] = key.split("|");
  if (
    Object.values(extras)
      .flat()
      .some((item) => slotKey(item.kind) === key || slotKey(item.kind, item.sites?.[0]) === key)
  ) {
    return !savedKinds.has(kind);
  }
  if (site && isDeskKind(kind)) {
    const filled = maxFilledDesk(logins, site);
    const base = deskCountForSite(site, { filled });
    const index = computerIndex(kind) ?? 0;
    return index > base;
  }
  return false;
}

function withExtras(section: VaultCatalogSection, extras: ExtraCatalogItem[]): VaultCatalogSection {
  if (extras.length === 0) return section;
  return { ...section, items: [...section.items, ...extras] };
}

type Modal =
  | { kind: "people"; sectionKey: string; title: string; sites?: boolean; site?: string }
  | { kind: "add-site"; sectionKey: string; site: string }
  | { kind: "remove"; title: string; body: string; onConfirm: () => void | Promise<void> }
  | null;

export const VAULT_FAVORITES_ID = "favorites";

function SlotRow({
  slot,
  login,
  canAdd,
  open,
  leaving,
  liveDraft,
  onToggle,
  favorited,
  onFavorite,
  onRemove,
  children,
}: {
  slot: VaultSlot;
  login?: VaultLogin;
  canAdd: boolean;
  open: boolean;
  leaving?: boolean;
  liveDraft?: LoginDraft | null;
  onToggle: () => void;
  favorited?: boolean;
  onFavorite?: () => void;
  onRemove?: () => void;
  children?: ReactNode;
}) {
  const liveName = open ? liveDraft?.title || login?.title : login?.title;
  const title = isComputerLoginKind(slot.kind)
    ? slot.label
    : rowHeading(liveName, slot.label);
  const meta = isComputerLoginKind(slot.kind)
    ? computerListMeta(liveName, slot.label, login ? "" : "Add login")
    : open && liveDraft
      ? draftRowMeta(liveDraft, Boolean(login))
      : catalogRowMeta(login, slot);
  const rowId = slotKey(slot.kind, slot.site);
  const row = !login && !canAdd ? (
      <div className="vault-row">
        <div className="vault-row-main" style={{ cursor: "default" }}>
          <span className="vault-row-copy">
            <span className="vault-row-title">{title}</span>
            <span className="vault-row-meta">{meta}</span>
          </span>
        </div>
        {onRemove ? (
          <Button type="button" variant="danger" size="sm" aria-label={`Delete ${title}`} onClick={onRemove}>
            Delete
          </Button>
        ) : null}
      </div>
    ) : (
    <VaultRow
      title={title}
      meta={meta}
      rowId={rowId}
      open={open}
      onToggle={onToggle}
      onRemove={onRemove}
      favorite={
        login && onFavorite
          ? { on: !!favorited, onToggle: onFavorite }
          : undefined
      }
    >
      {children}
    </VaultRow>
    );
  return (
    <div className={`vault-row-leave${leaving ? " is-leaving" : ""}`}>
      <div className="vault-row-leave-inner">{row}</div>
    </div>
  );
}

function ExpandSection({
  scrollOnOpen,
  className,
  children,
}: {
  scrollOnOpen: boolean;
  className: string;
  children: ReactNode;
}) {
  const ref = useScrollOnExpand<HTMLElement>(scrollOnOpen);
  return (
    <section ref={ref} className={className}>
      {children}
    </section>
  );
}

function LocationTile({
  site,
  onOpen,
}: {
  site: VaultSite;
  onOpen: () => void;
}) {
  const place = site.label === site.code ? null : site.label;
  return (
    <button
      type="button"
      className="vault-slot is-saved"
      aria-label={place ? `${site.code} ${place}` : site.code}
      onClick={onOpen}
    >
      <span className="min-w-0 flex-1 text-left">
        <p className="text-sm font-semibold theme-text-primary truncate">{site.code}</p>
        {place ? <p className="mt-0.5 text-xs theme-text-tertiary truncate">{place}</p> : null}
      </span>
      <span className="vault-row-chevron" aria-hidden />
    </button>
  );
}

function SiteLocations({
  items,
  logins,
  canAdd,
  sites,
  query,
  openCode,
  onOpenCode,
  openKey,
  onToggle,
  favoritedIds,
  onToggleFavorite,
  desks,
  hidden,
  removing,
  onRemove,
  renderDetail,
  liveDraft,
  leavingKeys = [],
}: {
  items: VaultCatalogItem[];
  logins: VaultLogin[];
  canAdd: boolean;
  sites: VaultSite[];
  query: string;
  openCode: string | null;
  onOpenCode: (code: string | null) => void;
  openKey: string | null;
  onToggle: (key: string) => void;
  favoritedIds: Set<string>;
  onToggleFavorite: (id: string) => void;
  desks: Record<string, number>;
  hidden?: Set<string>;
  removing?: boolean;
  onRemove?: (slot: VaultSlot, login?: VaultLogin) => void;
  renderDetail: (slot: VaultSlot, login?: VaultLogin) => ReactNode;
  liveDraft?: LoginDraft | null;
  leavingKeys?: string[];
}) {
  const locRef = useScrollOnExpand<HTMLDivElement>(Boolean(openCode));
  const openSite = sites.find((site) => site.code === openCode);
  const visibleSites = sites.filter((site) => siteMatchesQuery(site, items, logins, query, desks));

  function rowFor(slot: VaultSlot) {
    if (hidden?.has(hideKey(slot.kind, slot.site))) return null;
    const key = slotKey(slot.kind, slot.site);
    const login = matchSlot(slot, logins);
    return (
      <SlotRow
        key={key}
        slot={slot}
        login={login}
        canAdd={canAdd}
        open={openKey === key}
        leaving={leavingKeys.includes(key)}
        liveDraft={openKey === key ? liveDraft : null}
        onToggle={() => onToggle(key)}
        favorited={login ? favoritedIds.has(login.id) : false}
        onFavorite={login ? () => onToggleFavorite(login.id) : undefined}
        onRemove={removing && onRemove ? () => onRemove(slot, login) : undefined}
      >
        {renderDetail(slot, login)}
      </SlotRow>
    );
  }

  if (openSite) {
    const count = desks[openSite.code] ?? 4;
    const slots = slotsForSite(items, openSite.code, count).filter((slot) =>
      slotMatchesQuery(slot, matchSlot(slot, logins), query),
    );
    const computerSlots = slots.filter((slot) => isDeskKind(slot.kind) || slot.kind === "computer-it");
    const otherSlots = slots.filter((slot) => !isDeskKind(slot.kind) && slot.kind !== "computer-it");

    return (
      <div ref={locRef} className="mt-3">
        {slots.length === 0 ? (
          <p className="mt-3 text-sm theme-text-secondary">Nothing matches that search at this location.</p>
        ) : (
          <>
            {computerSlots.length > 0 ? (
              <div className="mt-4">
                <h4 className="mb-2 text-sm font-medium theme-text-primary">Computers</h4>
                <div className="vault-list">{computerSlots.map(rowFor)}</div>
              </div>
            ) : null}
            {otherSlots.length > 0 ? (
              <div className={computerSlots.length > 0 ? "mt-4" : "mt-3"}>
                <h4 className="mb-2 text-sm font-medium theme-text-primary">Other logins</h4>
                <div className="vault-list">{otherSlots.map(rowFor)}</div>
              </div>
            ) : null}
          </>
        )}
      </div>
    );
  }

  if (visibleSites.length === 0) {
    return <p className="mt-3 text-sm theme-text-secondary">No locations match that search.</p>;
  }

  return (
    <div className="mt-3 grid grid-cols-2 gap-2.5">
      {visibleSites.map((site) => (
          <LocationTile
            key={site.code}
            site={site}
            onOpen={() => onOpenCode(site.code)}
          />
      ))}
    </div>
  );
}

export function FavoritesSection({
  items,
  query,
  openKey,
  onToggleRow,
  favoritedIds,
  onToggleFavorite,
  renderDetail,
  liveDraft,
  expanded,
  onToggleExpanded,
}: {
  items: VaultLogin[];
  query: string;
  openKey: string | null;
  onToggleRow: (key: string) => void;
  favoritedIds: Set<string>;
  onToggleFavorite: (id: string) => void;
  renderDetail: (login: VaultLogin) => ReactNode;
  liveDraft?: LoginDraft | null;
  expanded: boolean;
  onToggleExpanded: () => void;
}) {
  const searching = Boolean(query.trim());
  if (searching && items.length === 0) return null;
  const empty = items.length === 0;
  const showBody = expanded && !empty;
  const toggle = () => {
    if (empty) return;
    onToggleExpanded();
  };

  return (
    <ExpandSection
      scrollOnOpen={showBody}
      className={`theme-card vault-section ${showBody ? "" : "is-collapsed"}`}
    >
      <div className="flex items-center gap-3">
        <button
          type="button"
          className="vault-section-toggle min-w-0 flex-1"
          aria-expanded={showBody}
          onClick={toggle}
        >
          <span className="min-w-0 text-left">
            <span className="block truncate text-sm font-semibold theme-text-primary">Favorites</span>
            <span className="mt-0.5 block truncate text-xs theme-text-tertiary">
              {empty
                ? "Heart a Personal or Shared login to keep it here."
                : "Personal and Shared logins you have hearted."}
            </span>
          </span>
        </button>
        <VaultSectionChevron open={showBody} onToggle={toggle} />
      </div>
      <div className={`vault-section-body${showBody ? " is-open" : ""}`} inert={!showBody || undefined}>
        <div className="vault-section-body-inner">
          {empty ? null : (
            <div className="vault-list mt-4">
              {items.map((item) => (
                <VaultRow
                  key={item.id}
                  title={rowHeading(openKey === item.id ? liveDraft?.title || item.title : item.title, item.title)}
                  meta={openKey === item.id && liveDraft ? loginListMeta({ ...liveDraft, id: item.id }, true) : loginRowMeta(item)}
                  rowId={item.id}
                  badge={isShared(item) ? (!item.mine ? item.ownerName : "Shared") : "Personal"}
                  favorite={{
                    on: favoritedIds.has(item.id),
                    onToggle: () => onToggleFavorite(item.id),
                  }}
                  open={openKey === item.id}
                  onToggle={() => onToggleRow(item.id)}
                >
                  {renderDetail(item)}
                </VaultRow>
              ))}
            </div>
          )}
        </div>
      </div>
    </ExpandSection>
  );
}

export default function AdminBoard({
  logins,
  sections,
  query,
  openSite,
  onOpenSite,
  canEdit,
  people,
  grants,
  onSetSectionPeople,
  onSetSitePeople,
  openKey,
  onToggleRow,
  onOpenRow,
  favoritedIds,
  onToggleFavorite,
  onDeleteLogin,
  renderDetail,
  liveDraft,
  deskCounts,
  onSetDeskCount,
  openSectionId,
  onOpenSection,
}: {
  logins: VaultLogin[];
  sections: VaultCatalogSection[];
  query: string;
  openSite: string | null;
  onOpenSite: (code: string | null) => void;
  canEdit: boolean;
  people: VaultPerson[];
  grants: VaultGrant[];
  onSetSectionPeople: (sectionKey: string, userIds: Id<"users">[]) => void | Promise<void>;
  onSetSitePeople: (sectionKey: string, site: string, userIds: Id<"users">[]) => void | Promise<void>;
  openKey: string | null;
  onToggleRow: (key: string) => void;
  onOpenRow: (key: string) => void;
  favoritedIds: Set<string>;
  onToggleFavorite: (id: string) => void;
  onDeleteLogin: (item: VaultLogin) => Promise<void>;
  renderDetail: (slot: VaultSlot, login?: VaultLogin) => ReactNode;
  liveDraft?: LoginDraft | null;
  deskCounts?: Record<string, number>;
  onSetDeskCount?: (site: string, count: number) => void | Promise<void>;
  openSectionId: string | null;
  onOpenSection: (id: string | null) => void;
}) {
  const toast = useVaultToast();
  const pendingScroll = useRef<string | null>(null);
  const { desks, setDeskCount } = useSiteDeskCounts(logins, deskCounts ?? {}, onSetDeskCount);
  const { extras, setSectionExtras, pruneExtras } = useSectionExtras();
  const { hidden, hideSlot } = useHiddenSlots();
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [modal, setModal] = useState<Modal>(null);
  const searching = Boolean(query.trim());
  const savedKinds = useMemo(
    () => new Set(logins.map((login) => login.kind).filter((kind): kind is string => Boolean(kind))),
    [logins],
  );
  const [leavingKeys, setLeavingKeys] = useState<string[]>([]);
  const [exitingKeys, setExitingKeys] = useState<string[]>([]);
  const stayKeys = useMemo(
    () => [...new Set([...leavingKeys, ...exitingKeys])],
    [leavingKeys, exitingKeys],
  );
  const prevOpenKey = useRef(openKey);
  if (prevOpenKey.current !== openKey) {
    const prev = prevOpenKey.current;
    prevOpenKey.current = openKey;
    let nextLeaving = leavingKeys;
    if (openKey && nextLeaving.includes(openKey)) {
      nextLeaving = nextLeaving.filter((key) => key !== openKey);
    }
    if (openKey) {
      setExitingKeys((keys) => (keys.includes(openKey) ? keys.filter((key) => key !== openKey) : keys));
    }
    if (prev && isUnsavedComposerKey(prev, extras, savedKinds, logins) && !nextLeaving.includes(prev)) {
      nextLeaving = [...nextLeaving, prev];
    }
    if (nextLeaving !== leavingKeys) setLeavingKeys(nextLeaving);
  }
  const visibleExtras = useMemo(
    () =>
      pruneEmptyExtras(extras, (kind) => savedKinds.has(kind) || extraKindIsOpen(kind, openKey, stayKeys)),
    [extras, savedKinds, openKey, stayKeys],
  );
  const visibleDesks = desks;

  useEffect(() => {
    const key = pendingScroll.current;
    if (!key || openKey !== key) return;
    pendingScroll.current = null;
    scrollVaultRowIntoView(key);
  }, [openKey, extras, desks, openSectionId]);

  useEffect(() => {
    if (leavingKeys.length === 0) return;
    const t = window.setTimeout(() => {
      setExitingKeys((keys) => [...new Set([...keys, ...leavingKeys])]);
      setLeavingKeys([]);
    }, vaultRowFoldMs());
    return () => window.clearTimeout(t);
  }, [leavingKeys]);

  useEffect(() => {
    if (exitingKeys.length === 0) {
      if (leavingKeys.length === 0) {
        pruneExtras((kind) => savedKinds.has(kind) || extraKindIsOpen(kind, openKey));
      }
      return;
    }
    const t = window.setTimeout(() => {
      setExitingKeys([]);
      pruneExtras((kind) => savedKinds.has(kind) || extraKindIsOpen(kind, openKey));
    }, vaultRowFoldMs());
    return () => window.clearTimeout(t);
  }, [exitingKeys, leavingKeys, openKey, savedKinds, pruneExtras]);

  useEffect(() => {
    if (openSite) return;
    setRemovingId((id) => {
      if (!id) return id;
      const section = sections.find((row) => row.id === id);
      return section && isSitesSection(section) ? null : id;
    });
  }, [openSite, sections]);

  useEffect(() => {
    if (!removingId || modal) return;
    function onKey(ev: KeyboardEvent) {
      if (ev.key === "Escape") setRemovingId(null);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [removingId, modal]);

  function closeModal() {
    setModal(null);
  }

  function addSiteComputer(site: string) {
    const count = desks[site] ?? 4;
    if (!canAddDesk(count)) return;
    const next = count + 1;
    const kind = computerKind(next);
    const rowKey = slotKey(kind, site);
    pendingScroll.current = rowKey;
    setDeskCount(site, next);
    onOpenRow(rowKey);
    closeModal();
  }

  function addSiteOther(key: string, site: string) {
    const extra = extras[key] ?? [];
    if (!canAddSiteExtra(extra, site)) return;
    const section = sections.find((row) => sectionKey(row) === key);
    const taken = [
      ...(section?.items ?? []).map((item) => item.kind),
      ...extra.map((item) => item.kind),
      ...logins.map((login) => login.kind).filter((kind): kind is string => Boolean(kind)),
    ];
    const item = nextSiteExtraItem(taken, extrasForSite(extra, site), site);
    setSectionExtras(key, [...extra, item]);
    const rowKey = slotKey(item.kind, site);
    pendingScroll.current = rowKey;
    onOpenRow(rowKey);
    closeModal();
  }

  function askRemove(title: string, body: string, onConfirm: () => void | Promise<void>) {
    setModal({ kind: "remove", title, body, onConfirm });
  }

  function removeRow(section: VaultCatalogSection, slot: VaultSlot, login?: VaultLogin) {
    const extraKinds = new Set((extras[sectionKey(section)] ?? []).map((item) => item.kind));
    const name = login?.title || slot.label;
    const emptyExtra = extraKinds.has(slot.kind);
    const body = login
      ? `Delete ${name}? This cannot be undone from Password Vault.`
      : emptyExtra
        ? `Remove the empty ${name} slot from ${section.title}?`
        : `Remove ${name} from ${section.title}? You can add a slot back with plus.`;
    askRemove("Are you sure?", body, async () => {
      const key = sectionKey(section);
      try {
        if (login) await onDeleteLogin(login);
        if (emptyExtra) {
          setSectionExtras(
            key,
            (extras[key] ?? []).filter((item) => item.kind !== slot.kind),
          );
        } else if (isDeskKind(slot.kind) && slot.site) {
          const count = desks[slot.site] ?? 4;
          const index = computerIndex(slot.kind);
          const filled = maxFilledDesk(logins, slot.site);
          const filledAfter = login ? Math.max(0, filled - 1) : filled;
          if (index === count && canRemoveDesk(count, filledAfter)) {
            setDeskCount(slot.site, count - 1);
          } else if (!login) {
            hideSlot(slot.kind, slot.site);
          }
        } else if (!login) {
          hideSlot(slot.kind, slot.site);
        }
        const rowKey = login?.id || slotKey(slot.kind, slot.site);
        if (openKey === rowKey || openKey === slotKey(slot.kind, slot.site)) onToggleRow(openKey);
        if (!login) toast(`Removed ${name}`);
        closeModal();
      } catch {
        // onDeleteLogin already toasted the failure.
      }
    });
  }

  const shownSections = sections.map((section) => withExtras(section, visibleExtras[sectionKey(section)] ?? [])).filter((section) => {
    return sectionMatchesQuery(section, logins, VAULT_SITES, query, visibleDesks);
  });

  if (shownSections.length === 0) {
    if (searching) return null;
    return <p className="text-sm theme-text-secondary">Nothing matches that search.</p>;
  }

  return (
    <div className="space-y-5">
      {shownSections.map((section) => {
        const sectionHit = matchesCatalogQuery(`${section.title} ${section.hint}`, query);
        const removing = removingId === section.id;
        const cards = section.items.filter((item) => {
          if (item.placement !== "card") return false;
          if (hidden.has(hideKey(item.kind))) return false;
          if (sectionHit) return true;
          const slot = itemSlots(item)[0];
          return slotMatchesQuery(slot, matchSlot(slot, logins), query);
        });
        const repeatable = section.items.filter((item) => item.placement === "repeatable");
        const extraRows = repeatable.flatMap((item) => {
          const slot = itemSlots(item)[0];
          const kindHit = sectionHit || matchesCatalogQuery(item.label, query);
          return matchRepeatable(item.kind, logins)
            .filter((login) => kindHit || slotMatchesQuery(slot, login, query))
            .map((login) => ({ slot, login }));
        });
        const siteItems = section.items.filter((item) => item.placement === "site");
        const allowedSites = VAULT_SITES;
        const userOpen = openSectionId === section.id;
        const open = userOpen || (searching && sectionMatchesQuery(section, logins, allowedSites, query, desks));
        const siteOpen = isSitesSection(section) && Boolean(openSite);
        const openSiteRow = siteOpen ? VAULT_SITES.find((site) => site.code === openSite) : undefined;
        const headerTitle = openSiteRow ? siteHeading(openSiteRow) : section.title;
        const headerHint = openSiteRow ? "" : section.hint;
        const toggleSection = () => {
          if (userOpen) {
            onOpenSection(null);
            setRemovingId((id) => (id === section.id ? null : id));
            if (isSitesSection(section)) onOpenSite(null);
            return;
          }
          onOpenSection(section.id);
          setRemovingId(null);
          if (!isSitesSection(section)) onOpenSite(null);
        };
        return (
          <ExpandSection
            key={section.id}
            scrollOnOpen={userOpen}
            className={`theme-card vault-section ${open ? "" : "is-collapsed"}`}
          >
            <div className="flex items-center gap-3">
              <button
                type="button"
                className="vault-section-toggle min-w-0 flex-1"
                aria-expanded={open}
                onClick={() => {
                  if (siteOpen) return;
                  toggleSection();
                }}
                style={siteOpen ? { cursor: "default" } : undefined}
              >
                <VaultSwap id={openSiteRow ? openSiteRow.code : section.id} className="min-w-0 w-full">
                  <span className="min-w-0 text-left block">
                    <span className="block truncate text-sm font-semibold theme-text-primary">{headerTitle}</span>
                    {headerHint ? (
                      <span className="mt-0.5 block truncate text-xs theme-text-tertiary">
                        {headerHint}
                      </span>
                    ) : null}
                  </span>
                </VaultSwap>
              </button>
              <div className="vault-section-actions">
              {canEdit && removing ? (
                <Button type="button" size="sm" variant="primary" onClick={() => setRemovingId(null)}>
                  Done
                </Button>
              ) : null}
              {siteOpen ? (
                <VaultSwap id="back" align="end">
                  <Button type="button" size="sm" onClick={() => onOpenSite(null)}>
                    Back
                  </Button>
                </VaultSwap>
              ) : null}
                {canEdit ? (
                  <VaultStepper
                    minusLabel={
                      isSitesSection(section)
                        ? openSite
                          ? "Remove a login at this location"
                          : "Open a location to remove a login"
                        : open
                          ? "Remove rows from this section"
                          : "Open this section to remove a login"
                    }
                    plusLabel={
                      isSitesSection(section)
                        ? openSite
                          ? "Add a login at this location"
                          : "Open a location to add a login"
                        : open
                          ? "Add a login to this section"
                          : "Open this section to add a login"
                    }
                    hideMinus={removing}
                    minusDisabled={isSitesSection(section) ? !openSite : !open}
                    plusDisabled={
                      isSitesSection(section)
                        ? !openSite ||
                          (!canAddDesk(desks[openSite] ?? 4) &&
                            !canAddSiteExtra(extras[sectionKey(section)] ?? [], openSite))
                        : !open || !canAddExtra(extras[sectionKey(section)] ?? [])
                    }
                    onMinus={() => {
                      if (isSitesSection(section) ? !openSite : !open) return;
                      setRemovingId(section.id);
                      if (openSectionId !== section.id) onOpenSection(section.id);
                    }}
                    onPlus={() => {
                      setRemovingId(null);
                      if (isSitesSection(section)) {
                        if (!openSite) return;
                        setModal({ kind: "add-site", sectionKey: sectionKey(section), site: openSite });
                        return;
                      }
                      if (!open) return;
                      const key = sectionKey(section);
                      const extra = extras[key] ?? [];
                      if (!canAddExtra(extra)) return;
                      const taken = [...section.items, ...extra].map((item) => item.kind);
                      const item = nextExtraItem(taken, extra);
                      const rowKey = slotKey(item.kind);
                      pendingScroll.current = rowKey;
                      setSectionExtras(key, [...extra, item]);
                      if (openSectionId !== section.id) onOpenSection(section.id);
                      onOpenRow(rowKey);
                    }}
                  />
                  ) : null}
                  <VaultSectionChevron open={open} onToggle={toggleSection} />
              </div>
            </div>

            <div className={`vault-section-body${open ? " is-open" : ""}`} inert={!open || undefined}>
              <div className="vault-section-body-inner">
            {cards.length > 0 || extraRows.length > 0 ? (
              <div className="vault-list mt-4">
                {cards.map((item) => {
                  const slot = itemSlots(item)[0];
                  const key = slotKey(slot.kind, slot.site);
                  const login = matchSlot(slot, logins);
                  return (
                    <SlotRow
                      key={item.kind}
                      slot={slot}
                      login={login}
                      canAdd={canEdit}
                      open={openKey === key}
                      leaving={exitingKeys.includes(key)}
                      liveDraft={openKey === key ? liveDraft : null}
                      onToggle={() => onToggleRow(key)}
                      favorited={login ? favoritedIds.has(login.id) : false}
                      onFavorite={login ? () => onToggleFavorite(login.id) : undefined}
                      onRemove={removing ? () => removeRow(section, slot, login) : undefined}
                    >
                      {renderDetail(slot, login)}
                    </SlotRow>
                  );
                })}
                {extraRows.map(({ slot, login }) => (
                  <SlotRow
                    key={login.id}
                    slot={{ ...slot, title: login.title, label: login.title }}
                    login={login}
                    canAdd={false}
                    open={openKey === login.id}
                    liveDraft={openKey === login.id ? liveDraft : null}
                    onToggle={() => onToggleRow(login.id)}
                    favorited={favoritedIds.has(login.id)}
                    onFavorite={() => onToggleFavorite(login.id)}
                    onRemove={
                      removing
                        ? () =>
                            removeRow(section, { ...slot, title: login.title, label: login.title }, login)
                        : undefined
                    }
                  >
                    {renderDetail({ ...slot, title: login.title, label: login.title }, login)}
                  </SlotRow>
                ))}
              </div>
            ) : null}

            {siteItems.length > 0 ? (
              <SiteLocations
                items={siteItems}
                logins={logins}
                canAdd={canEdit}
                sites={allowedSites}
                query={sectionHit ? "" : query}
                openCode={openSite}
                onOpenCode={onOpenSite}
                openKey={openKey}
                onToggle={onToggleRow}
                favoritedIds={favoritedIds}
                onToggleFavorite={onToggleFavorite}
                desks={visibleDesks}
                hidden={hidden}
                removing={removing}
                onRemove={(slot, login) => removeRow(section, slot, login)}
                renderDetail={renderDetail}
                liveDraft={liveDraft}
                leavingKeys={exitingKeys}
              />
            ) : null}

            {section.items.length === 0 ? (
              <p className="mt-3 text-sm theme-text-secondary">This section is empty.</p>
            ) : null}
              </div>
            </div>
          </ExpandSection>
        );
      })}

      {modal?.kind === "people" ? (
        <VaultModal
          title={modal.site ? `Permissions · ${modal.site}` : `Permissions · ${modal.title}`}
          titleAction={
            modal.site ? (
              <Button
                type="button"
                size="sm"
                onClick={() =>
                  setModal({
                    ...modal,
                    site: undefined,
                    title: sections.find((row) => sectionKey(row) === modal.sectionKey)?.title || "Sites",
                  })
                }
              >
                Back
              </Button>
            ) : undefined
          }
          ok="Done"
          wide
          onCancel={closeModal}
          onOk={closeModal}
        >
          {modal.sites && !modal.site ? (
            <div>
              <p className="mb-3 text-sm theme-text-secondary">
                Pick a location. That person only sees that store, not every site.
              </p>
              <div className="grid grid-cols-2 gap-2">
                {VAULT_SITES.map((site) => {
                  const count = peopleForSite(grants, modal.sectionKey, site.code).length;
                  return (
                    <button
                      key={site.code}
                      type="button"
                      className="vault-slot is-saved text-left"
                      onClick={() => setModal({ ...modal, site: site.code, title: siteHeading(site) })}
                    >
                      <span className="min-w-0 flex-1">
                        <p className="text-sm font-semibold theme-text-primary">{site.code}</p>
                        <p className="mt-0.5 whitespace-nowrap text-xs theme-text-tertiary">
                          {site.label === site.code ? "" : `${site.label} · `}
                          {count === 0 ? "Nobody yet" : `${count} ${count === 1 ? "person" : "people"}`}
                        </p>
                      </span>
                      <span className="vault-row-chevron" aria-hidden />
                    </button>
                  );
                })}
              </div>
            </div>
          ) : (
            <>
              {modal.site ? (
                <p className="mb-3 text-sm theme-text-secondary">
                  People you add only see passwords for {modal.site}, not other locations.
                </p>
              ) : (
                <p className="mb-3 text-sm theme-text-secondary">
                  People you add can see every password in this section.
                </p>
              )}
              <PeoplePicker
                key={`${modal.sectionKey}:${modal.site ?? ""}`}
                current={
                  modal.site
                    ? peopleForSite(grants, modal.sectionKey, modal.site)
                    : peopleForSection(grants, modal.sectionKey)
                }
                people={people}
                onChange={(userIds) =>
                  modal.site
                    ? onSetSitePeople(modal.sectionKey, modal.site, userIds)
                    : onSetSectionPeople(modal.sectionKey, userIds)
                }
              />
            </>
          )}
        </VaultModal>
      ) : null}
      {modal?.kind === "add-site" ? (
        <VaultModal
          title={`Add to ${siteHeading(VAULT_SITES.find((site) => site.code === modal.site) ?? { code: modal.site, label: modal.site })}`}
          onCancel={closeModal}
        >
          <div className="space-y-2">
            <button
              type="button"
              className="vault-slot is-saved text-left"
              disabled={!canAddDesk(desks[modal.site] ?? 4)}
              onClick={() => addSiteComputer(modal.site)}
            >
              <span className="min-w-0 flex-1">
                <p className="text-sm font-semibold theme-text-primary">Computer login</p>
                <p className="mt-0.5 text-xs theme-text-tertiary">
                  {canAddDesk(desks[modal.site] ?? 4)
                    ? `Adds Computer ${(desks[modal.site] ?? 4) + 1} under Computers.`
                    : "This location already has the maximum computers."}
                </p>
              </span>
              <span className="vault-row-chevron" aria-hidden />
            </button>
            <button
              type="button"
              className="vault-slot is-saved text-left"
              disabled={!canAddSiteExtra(extras[modal.sectionKey] ?? [], modal.site)}
              onClick={() => addSiteOther(modal.sectionKey, modal.site)}
            >
              <span className="min-w-0 flex-1">
                <p className="text-sm font-semibold theme-text-primary">Other login</p>
                <p className="mt-0.5 text-xs theme-text-tertiary">
                  Goes with Wi-Fi, doors, cameras, and anything else at this store.
                </p>
              </span>
              <span className="vault-row-chevron" aria-hidden />
            </button>
          </div>
        </VaultModal>
      ) : null}
      {modal?.kind === "remove" ? (
        <VaultModal
          title={modal.title}
          ok="Delete"
          okVariant="danger"
          onCancel={closeModal}
          onOk={() => void modal.onConfirm()}
        >
          <Warning>{modal.body}</Warning>
        </VaultModal>
      ) : null}
    </div>
  );
}

