"use client";

import type { ReactNode } from "react";
import { Id } from "@/convex/_generated/dataModel";
import Button from "@/components/ui/Button";
import Card from "@/components/ui/Card";
import HelpTip from "@/components/ui/HelpTip";
import Warning from "@/components/ui/Warning";
import { type Scope, type VaultLogin } from "@/lib/vault/model";
import { type VaultCatalogSection, type VaultSlot } from "@/lib/vault/catalog";
import type { VaultGrant } from "@/lib/vault/grants";
import AdminBoard, { FavoritesSection, VAULT_FAVORITES_ID } from "../AdminBoard";
import { LoginComposer, LoginPeek, loginListMeta, loginRowMeta, rowHeading, type LoginDraft } from "../LoginPanel";
import { IconPlus, VAULT_PLACEHOLDERS, VaultRow, VaultSearch } from "../Fields";
import type { VaultPerson, VaultStatus } from "../App/types";

export function VaultBoard({
  leaving,
  tabLeaving,
  panel,
  scope,
  query,
  catalogMessage,
  showCatalog,
  favoriteItems,
  catalogOpenKey,
  liveDraft,
  openSectionId,
  openSite,
  visibleLogins,
  sections,
  visibleSections,
  grants,
  deskCounts,
  directory,
  people,
  userId,
  sessionToken,
  status,
  favorites,
  items,
  adding,
  addingMounted,
  selectedId,
  onScope,
  onQuery,
  onOpenNew,
  onToggleCatalogRow,
  onOpenCatalogRow,
  onCloseCatalog,
  onOpenSite,
  onOpenSection,
  onSetDeskCount,
  onSetSectionPeople,
  onSetSitePeople,
  onSavePeek,
  onDeleteItem,
  onCreateFromDraft,
  onDraftChange,
  onAdding,
  onSelect,
}: {
  leaving: boolean;
  tabLeaving: boolean;
  panel: Scope;
  scope: Scope;
  query: string;
  catalogMessage: string;
  showCatalog: boolean;
  favoriteItems: VaultLogin[];
  catalogOpenKey: string | null;
  liveDraft: LoginDraft | null;
  openSectionId: string | null;
  openSite: string | null;
  visibleLogins: VaultLogin[];
  sections: VaultCatalogSection[];
  visibleSections: VaultCatalogSection[];
  grants: VaultGrant[];
  deskCounts: Record<string, number>;
  directory: VaultPerson[];
  people: VaultPerson[];
  userId: Id<"users"> | undefined;
  sessionToken: string;
  status: VaultStatus;
  favorites: { ids: Set<string>; toggle: (id: string) => void };
  items: VaultLogin[];
  adding: boolean;
  addingMounted: boolean;
  selectedId: Id<"vaultLogins"> | null;
  onScope: (scope: Scope) => void;
  onQuery: (query: string) => void;
  onOpenNew: () => void;
  onToggleCatalogRow: (key: string) => void;
  onOpenCatalogRow: (key: string) => void;
  onCloseCatalog: () => void;
  onOpenSite: (site: string | null) => void;
  onOpenSection: (id: string | null) => void;
  onSetDeskCount: (site: string, count: number) => void | Promise<void>;
  onSetSectionPeople: (sectionKey: string, userIds: Id<"users">[]) => void | Promise<void>;
  onSetSitePeople: (sectionKey: string, site: string, userIds: Id<"users">[]) => void | Promise<void>;
  onSavePeek: (item: VaultLogin, draft: LoginDraft) => Promise<void>;
  onDeleteItem: (item: VaultLogin, opts?: { skipConfirm?: boolean }) => Promise<void>;
  onCreateFromDraft: (draft: LoginDraft & { kind?: string; site?: string }, slot?: VaultSlot) => Promise<void>;
  onDraftChange: (draft: LoginDraft | null) => void;
  onAdding: (on: boolean) => void;
  onSelect: (id: Id<"vaultLogins"> | null) => void;
}) {
  const tabs: Scope[] = ["general", "personal", "shared"];

  function peek(item: VaultLogin): ReactNode {
    return (
      <LoginPeek
        item={item}
        people={people}
        userId={userId}
        sessionToken={sessionToken}
        unlocked={!!status.unlocked}
        isAdmin={!!status.isAdmin}
        onSave={(draft) => onSavePeek(item, draft)}
        onDelete={onDeleteItem}
        onDraftChange={onDraftChange}
      />
    );
  }

  return (
    <div className={`vault-scene space-y-5${leaving ? " is-out" : ""}`} key="vault">
      {catalogMessage ? <Warning>{catalogMessage}</Warning> : null}
      <div className="vault-toolbar">
        <button
          type="button"
          className="vault-tab-add"
          aria-label={scope === "general" ? "Add a login on Personal or Shared" : "Add login"}
          title={scope === "general" ? "Add a login on Personal or Shared" : "Add login"}
          disabled={scope === "general"}
          onClick={() => {
            if (scope === "general") return;
            onOpenNew();
          }}
        >
          <IconPlus />
        </button>
        <div className="vault-tabs" role="tablist">
          {tabs.map((next) => (
            <button
              key={next}
              type="button"
              role="tab"
              aria-selected={scope === next}
              className={scope === next ? "is-on" : ""}
              onClick={() => {
                onScope(next);
                onAdding(false);
              }}
            >
              {next === "general" ? "General" : next === "personal" ? "Personal" : "Shared"}
            </button>
          ))}
        </div>
        <HelpTip
          label="About Password Vault tabs"
          title={scope === "general" ? "General" : scope === "personal" ? "Personal" : "Shared"}
        >
          {scope === "general"
            ? "Favorites at the top is yours — heart a personal or shared login and it shows up here. Below that are work logins the company uses, grouped by section or store. Everyone with Basic or Admin sees the same company catalog. An empty slot means it has not been saved yet."
            : scope === "personal"
              ? "Logins only you can see. Share one and it leaves this tab and shows up under Shared."
              : "Logins you and at least one other person can use. Sharing a personal login moves it here."}
        </HelpTip>
        <VaultSearch value={query} onChange={onQuery} placeholder={VAULT_PLACEHOLDERS.search} />
        <HelpTip label="About search" title="Search">
          {scope === "general"
            ? "Filters this tab by name, website, or location, including Favorites. Empty slots still show if the slot or store matches. It does not search usernames or the other tabs."
            : "Filters this tab by name, website, or location. It does not search usernames or the other tabs."}
        </HelpTip>
      </div>
      <div className={`vault-tab-stage${tabLeaving ? " is-leaving" : ""}`} key={panel}>
        {showCatalog ? (
          <div className="space-y-5">
            <FavoritesSection
              items={favoriteItems}
              query={query}
              openKey={catalogOpenKey}
              onToggleRow={onToggleCatalogRow}
              favoritedIds={favorites.ids}
              onToggleFavorite={favorites.toggle}
              liveDraft={liveDraft}
              expanded={openSectionId === VAULT_FAVORITES_ID}
              onToggleExpanded={() => {
                onOpenSection(openSectionId === VAULT_FAVORITES_ID ? null : VAULT_FAVORITES_ID);
                onOpenSite(null);
              }}
              renderDetail={peek}
            />
            <AdminBoard
              logins={visibleLogins}
              sections={visibleSections}
              query={query}
              openSite={openSite}
              onOpenSite={onOpenSite}
              canEdit={!!status.isAdmin}
              people={directory}
              grants={grants}
              deskCounts={deskCounts}
              onSetDeskCount={onSetDeskCount}
              onSetSectionPeople={onSetSectionPeople}
              onSetSitePeople={onSetSitePeople}
              openKey={catalogOpenKey}
              onToggleRow={onToggleCatalogRow}
              onOpenRow={onOpenCatalogRow}
              openSectionId={openSectionId}
              onOpenSection={onOpenSection}
              favoritedIds={favorites.ids}
              onToggleFavorite={favorites.toggle}
              onDeleteLogin={(item) => onDeleteItem(item, { skipConfirm: true })}
              liveDraft={liveDraft}
              renderDetail={(slot, login) =>
                login ? (
                  peek(login)
                ) : (
                  <LoginComposer
                    slot={slot}
                    people={people}
                    sections={sections}
                    isAdmin={!!status.isAdmin}
                    onSave={(draft) => onCreateFromDraft(draft, slot)}
                    onCancel={onCloseCatalog}
                    onDraftChange={onDraftChange}
                  />
                )
              }
            />
          </div>
        ) : items.length === 0 && !adding && !addingMounted ? (
          <Card>
            {scope === "personal" ? (
              <div className="space-y-3">
                <p className="text-sm theme-text-secondary">
                  Personal passwords are only yours. Add as many as you need. Share one later and it moves to
                  Shared. Remove everyone from a shared login and it comes back here.
                </p>
                <Button variant="primary" onClick={onOpenNew}>
                  Add a personal login
                </Button>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-sm theme-text-secondary">
                  Shared means more than one person can use it. Add people on a login you own, or wait until
                  someone shares with you. General company sections do not show up here.
                </p>
                <Button variant="primary" onClick={onOpenNew}>
                  Add a shared login
                </Button>
              </div>
            )}
          </Card>
        ) : (
          <div className="vault-list">
            {addingMounted ? (
              <VaultRow
                title={rowHeading(adding ? liveDraft?.title : undefined, "New login")}
                meta={adding && liveDraft ? loginListMeta(liveDraft, false) : "Add login"}
                rowId="new-login"
                open={adding}
                onToggle={() => onAdding(false)}
              >
                <LoginComposer
                  people={people}
                  requireShares={scope === "shared"}
                  onSave={(draft) => onCreateFromDraft(draft)}
                  onCancel={() => onAdding(false)}
                  onDraftChange={onDraftChange}
                />
              </VaultRow>
            ) : null}
            {items.map((item) => (
              <VaultRow
                key={item.id}
                title={rowHeading(
                  !adding && selectedId === item.id ? liveDraft?.title || item.title : item.title,
                  item.title,
                )}
                meta={
                  !adding && selectedId === item.id && liveDraft
                    ? loginListMeta({ ...liveDraft, id: item.id }, true)
                    : loginRowMeta(item)
                }
                badge={!item.mine ? item.ownerName : undefined}
                favorite={{
                  on: favorites.ids.has(item.id),
                  onToggle: () => favorites.toggle(item.id),
                }}
                rowId={item.id}
                open={!adding && selectedId === item.id}
                onToggle={() => {
                  onAdding(false);
                  onDraftChange(null);
                  onSelect(selectedId === item.id ? null : item.id);
                }}
              >
                {peek(item)}
              </VaultRow>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
