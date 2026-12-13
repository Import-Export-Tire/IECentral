"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useConvex, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import Button from "@/components/ui/Button";
import HelpTip from "@/components/ui/HelpTip";
import {
  generatePassword,
  draftRowMeta,
  loginListMeta,
  passwordStrength,
  rememberLoginUsername,
  rowHeading,
  sampleLoginDraft,
  vaultShowsOwnerNotes,
  type VaultLogin,
  type VaultShare,
} from "@/lib/vault/model";
import { listPayloadHasSecrets, type VaultLoginSecrets } from "@/lib/vault/crypto";
import { shouldAuditPasswordSight } from "@/lib/vault/audit";
import { vaultClientError, vaultLocalHost } from "@/lib/vault/bypass";
import { withVaultSession } from "@/lib/vault/deviceSession";
import { cameraRowForSite } from "@/lib/vault/cameraSheet";
import { slotHint, type VaultCatalogSection, type VaultSlot } from "@/lib/vault/catalog";
import { isComputerLoginKind } from "@/lib/vault/siteDesks";
import {
  IconCopy,
  IconEye,
  IconGenerate,
  IconOpen,
  VAULT_NO_FILL,
  VAULT_PLACEHOLDERS,
  VaultField,
  VaultIconBtn,
  VaultNotes,
  VaultSearch,
  VaultSelect,
} from "./Fields";
import { useScrollOnExpand } from "./scroll";
import { useVaultToast } from "./toast";

export type LoginDraft = {
  title: string;
  username: string;
  url: string;
  password: string;
  notes: string;
  ownerNotes: string;
  shares: VaultShare[];
};

export type VaultPerson = { id: Id<"users">; name: string; email: string };

function copyText(value: string, toast: (msg: string, tone?: "success" | "error") => void) {
  const text = value.trim();
  if (!text) return;
  try {
    void navigator.clipboard.writeText(text).then(
      () => toast("Copied"),
      () => toast("Couldn't copy", "error"),
    );
  } catch {
    toast("Couldn't copy", "error");
  }
}

function hrefOf(url: string) {
  if (!url.trim()) return "";
  return url.includes("://") ? url : `https://${url}`;
}

function sharesKey(shares: VaultShare[]) {
  return shares
    .map((row) => `${row.userId}:${row.access}`)
    .sort()
    .join(",");
}

function draftOf(item: VaultLogin, secrets?: VaultLoginSecrets | null): LoginDraft {
  return {
    title: item.title,
    username: secrets?.username ?? item.username,
    url: item.url,
    password: secrets?.password ?? item.password,
    notes: secrets?.notes ?? item.notes,
    ownerNotes: secrets?.ownerNotes ?? item.ownerNotes,
    shares: item.shares,
  };
}

function emptyOpenDraft(item: VaultLogin): LoginDraft {
  return {
    title: item.title,
    username: "",
    url: item.url,
    password: "",
    notes: "",
    ownerNotes: "",
    shares: item.shares,
  };
}

function isDirty(draft: LoginDraft, item: VaultLogin, loaded: VaultLoginSecrets | null) {
  if (!loaded) return false;
  return (
    draft.title !== item.title ||
    draft.username !== loaded.username ||
    draft.url !== item.url ||
    draft.password !== loaded.password ||
    draft.notes !== loaded.notes ||
    draft.ownerNotes !== loaded.ownerNotes ||
    sharesKey(draft.shares) !== sharesKey(item.shares)
  );
}

function ShareEditor({
  shares,
  people,
  onChange,
  actions,
}: {
  shares: VaultShare[];
  people: VaultPerson[];
  onChange: (next: VaultShare[]) => void;
  actions?: ReactNode;
}) {
  const [search, setSearch] = useState("");
  const taken = new Set(shares.map((row) => row.userId));
  const needle = search.trim().toLowerCase();
  const choices = people.filter((person) => {
    if (taken.has(person.id)) return false;
    if (!needle) return false;
    return `${person.name} ${person.email}`.toLowerCase().includes(needle);
  });

  return (
    <div className="vault-field">
      <div className="vault-field-label">
        <span>Share with others</span>
        <HelpTip label="About sharing" title="Sharing">
          Personal means only you. Add people and it becomes Shared. Remove everyone and it goes back to
          Personal. This is one person to another, not a General section. Read can view and copy. Write can
          change the username and password.
        </HelpTip>
      </div>
      {shares.length > 0 ? (
        <ul className="space-y-2">
          {shares.map((row) => (
            <li key={row.userId} className="flex flex-wrap items-center gap-2 rounded-[12px] px-3 py-2" style={{ background: "var(--input-bg)" }}>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium theme-text-primary truncate">{row.name}</p>
                {row.email ? <p className="text-xs theme-text-tertiary truncate">{row.email}</p> : null}
              </div>
              <VaultSelect
                className="w-[7.5rem]"
                size="sm"
                value={row.access}
                aria-label={`Access for ${row.name}`}
                onChange={(access) =>
                  onChange(
                    shares.map((item) =>
                      item.userId === row.userId ? { ...item, access: access as "read" | "write" } : item,
                    ),
                  )
                }
              >
                <option value="read">Read</option>
                <option value="write">Write</option>
              </VaultSelect>
              <Button type="button" size="sm" onClick={() => onChange(shares.filter((item) => item.userId !== row.userId))}>
                Delete
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="vault-share-row">
        <div className="vault-share-find">
          <VaultSearch
            value={search}
            onChange={setSearch}
            placeholder={VAULT_PLACEHOLDERS.searchPeople}
          />
          {choices.length > 0 ? (
            <ul className="max-h-40 overflow-y-auto rounded-[12px]" style={{ background: "var(--input-bg)" }}>
              {choices.slice(0, 12).map((person) => (
                <li key={person.id}>
                  <button
                    type="button"
                    className="w-full px-3 py-2 text-left text-sm hover:bg-[color-mix(in_srgb,var(--accent-primary)_8%,transparent)]"
                    onClick={() => {
                      onChange([...shares, { userId: person.id, name: person.name, email: person.email, access: "read" }]);
                      setSearch("");
                    }}
                  >
                    <span className="font-medium theme-text-primary">{person.name}</span>
                    {person.email ? <span className="ml-2 text-xs theme-text-tertiary">{person.email}</span> : null}
                  </button>
                </li>
              ))}
            </ul>
          ) : search.trim() ? (
            <p className="text-xs theme-text-tertiary">No one matches that search.</p>
          ) : null}
        </div>
        {actions ? <div className="vault-share-actions">{actions}</div> : null}
      </div>
    </div>
  );
}

function LoginHistory({
  loginId,
  userId,
  sessionToken,
  unlocked,
}: {
  loginId: Id<"vaultLogins">;
  userId?: Id<"users">;
  sessionToken?: string;
  unlocked: boolean;
}) {
  const convex = useConvex();
  const [open, setOpen] = useState(false);
  const [entries, setEntries] = useState<
    { id: string; actorName: string; action: string; summary: string; createdAt: number }[] | undefined
  >(undefined);
  const logRef = useScrollOnExpand<HTMLDivElement>(open);

  useEffect(() => {
    if (!userId || !unlocked) {
      setEntries(undefined);
      return;
    }
    const watch = convex.watchQuery(
      api.vault.history,
      withVaultSession({ userId, id: loginId }, sessionToken || ""),
    );
    const apply = () => {
      try {
        const next = watch.localQueryResult() as typeof entries;
        if (next === undefined) return;
        setEntries(next);
      } catch {
        /* keep the last change log while Convex refreshes */
      }
    };
    apply();
    return watch.onUpdate(apply);
  }, [convex, loginId, sessionToken, unlocked, userId]);

  useEffect(() => {
    setOpen(false);
  }, [loginId]);

  if (!entries?.length) return null;
  const count = entries.length;
  return (
    <VaultField
      label="Change log"
      help="When this login was created or changed, and who opened, showed, or copied the password. Personal logins do not log those. This list is not editable."
    >
      <div ref={logRef} className={`vault-log${open ? " is-open" : ""}`}>
        <button
          type="button"
          className="vault-log-toggle"
          aria-expanded={open}
          onClick={() => setOpen((on) => !on)}
        >
          <span>
            {count} {count === 1 ? "change" : "changes"}
          </span>
          <span className="vault-row-chevron" aria-hidden />
        </button>
        <div className={`vault-section-body${open ? " is-open" : ""}`}>
          <div className="vault-section-body-inner">
            {open ? (
              <div className="vault-log-entries">
                {entries.map((entry) => (
                  <p key={entry.id} className="text-sm theme-text-secondary">
                    <span className="font-medium theme-text-primary">{entry.actorName}</span>
                    {" · "}
                    {entry.summary}
                    <span className="block text-xs theme-text-tertiary">
                      {new Date(entry.createdAt).toLocaleString()}
                    </span>
                  </p>
                ))}
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </VaultField>
  );
}

function PasswordField({
  value,
  canEdit,
  onChange,
  onReveal,
  onCopy,
}: {
  value: string;
  canEdit: boolean;
  onChange?: (next: string) => void;
  onReveal?: () => void;
  onCopy?: () => void;
}) {
  const [shown, setShown] = useState(false);
  const toast = useVaultToast();

  return (
    <VaultField
      label="Password"
      help="Shown as dots so nobody can read it over your shoulder. Use Show if you need to see it, or Copy to paste it into a sign-in page."
    >
      <input
        className="theme-input font-mono"
        type={shown ? "text" : "password"}
        value={value}
        readOnly={!canEdit}
        placeholder={VAULT_PLACEHOLDERS.password}
        {...VAULT_NO_FILL}
        autoComplete="new-password"
        name="iecentral-vault-secret"
        aria-label="Password"
        onChange={(e) => onChange?.(e.target.value)}
      />
      <VaultIconBtn
        label={shown ? "Hide password" : "Show password"}
        onClick={() => {
          if (!shown) onReveal?.();
          setShown((on) => !on);
        }}
      >
        <IconEye off={shown} />
      </VaultIconBtn>
      <VaultIconBtn
        label="Copy password"
        onClick={() => {
          copyText(value, toast);
          onCopy?.();
        }}
      >
        <IconCopy />
      </VaultIconBtn>
      {canEdit ? (
        <VaultIconBtn label="Generate a strong password" onClick={() => onChange?.(generatePassword())}>
          <IconGenerate />
        </VaultIconBtn>
      ) : null}
    </VaultField>
  );
}

export function LoginPeek({
  item,
  people,
  userId,
  sessionToken,
  unlocked,
  isAdmin,
  onSave,
  onDelete,
  onDraftChange,
}: {
  item: VaultLogin;
  people: VaultPerson[];
  userId?: Id<"users">;
  sessionToken?: string;
  unlocked: boolean;
  isAdmin?: boolean;
  onSave: (draft: LoginDraft) => Promise<void>;
  onDelete: (item: VaultLogin) => Promise<void>;
  onDraftChange?: (draft: LoginDraft) => void;
}) {
  const canEdit = item.access === "owner" || item.access === "write";
  const isOwner = item.access === "owner";
  const catalog = Boolean(item.kind);
  const canDelete = isOwner || (catalog && !!isAdmin);
  const showOwnerNotes = vaultShowsOwnerNotes(item.kind, { isAdmin: !!isAdmin, isOwner });
  const recordSight = useMutation(api.vault.recordSight);
  const loadSecrets = useMutation(api.vault.loadSecrets);
  const logPasswordSight = shouldAuditPasswordSight(item) && userId && unlocked;
  const openLoggedFor = useRef("");
  function noteSight(action: "reveal" | "copy" | "open") {
    if (!logPasswordSight || !userId) return;
    void recordSight(withVaultSession({ userId, id: item.id, action }, sessionToken || "")).catch(() => {});
  }
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [loadedSecrets, setLoadedSecrets] = useState<VaultLoginSecrets | null>(null);
  const toast = useVaultToast();
  const [draft, setDraft] = useState(() => emptyOpenDraft(item));
  const href = hrefOf(draft.url);
  const secretsReady = Boolean(loadedSecrets);
  const fieldsOpen = canEdit && secretsReady;
  const dirty = isDirty(draft, item, loadedSecrets);

  const onDraftRef = useRef(onDraftChange);
  onDraftRef.current = onDraftChange;

  useEffect(() => {
    let cancelled = false;
    setLoadedSecrets(null);
    setDraft(emptyOpenDraft(item));
    setError("");
    if (!userId || !unlocked) return;
    const recordOpen = shouldAuditPasswordSight(item) && openLoggedFor.current !== item.id;
    void (async () => {
      try {
        const loaded = await loadSecrets(
          withVaultSession(
            { userId, id: item.id, ...(recordOpen ? { recordOpen: true } : {}) },
            sessionToken || "",
          ),
        );
        if (cancelled) return;
        if (recordOpen) openLoggedFor.current = item.id;
        const secrets: VaultLoginSecrets = {
          username: loaded.username,
          password: loaded.password,
          notes: loaded.notes,
          ownerNotes: loaded.ownerNotes,
        };
        setLoadedSecrets(secrets);
        setDraft(draftOf(item, secrets));
        rememberLoginUsername(item.id, secrets.username);
      } catch (err) {
        if (cancelled) return;
        if (listPayloadHasSecrets(item)) {
          const secrets: VaultLoginSecrets = {
            username: item.username,
            password: item.password,
            notes: item.notes,
            ownerNotes: item.ownerNotes,
          };
          setLoadedSecrets(secrets);
          setDraft(draftOf(item, secrets));
          rememberLoginUsername(item.id, secrets.username);
          if (recordOpen) {
            openLoggedFor.current = item.id;
            noteSight("open");
          }
          return;
        }
        setError(vaultClientError(err, "Could not load this login."));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [item.id, item.updatedAt, userId, sessionToken, unlocked, loadSecrets]);

  useEffect(() => {
    if (!loadedSecrets) return;
    rememberLoginUsername(item.id, draft.username);
    onDraftRef.current?.(draft);
  }, [draft, loadedSecrets, item.id]);

  async function save() {
    if (!loadedSecrets) {
      setError("Could not load this login.");
      return;
    }
    if (!draft.title.trim()) {
      setError("Name is required.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await onSave(draft);
    } catch (err) {
      setError(vaultClientError(err, "Could not save that login."));
    } finally {
      setBusy(false);
    }
  }

  function cancel() {
    setDraft(draftOf(item, loadedSecrets));
    setError("");
  }

  return (
    <form className="vault-field-stack" autoComplete="off" onSubmit={(e) => e.preventDefault()}>
      {error ? <p className="text-sm" style={{ color: "var(--accent-danger)" }}>{error}</p> : null}
      {!secretsReady && !error ? (
        <p className="text-sm theme-text-secondary">Loading this login…</p>
      ) : null}
      <VaultField
        label="Name"
        help={nameFieldHelp(item.kind)}
      >
        <input
          className="theme-input"
          value={draft.title}
          readOnly={!fieldsOpen}
          placeholder={VAULT_PLACEHOLDERS.name}
          maxLength={120}
          aria-label="Name"
          {...VAULT_NO_FILL}
          onChange={(e) => setDraft({ ...draft, title: e.target.value })}
        />
      </VaultField>
      <VaultField
        label="Username or email"
        help="The email or username you type when signing in."
      >
        <input
          className="theme-input"
          value={draft.username}
          readOnly={!fieldsOpen}
          placeholder={VAULT_PLACEHOLDERS.username}
          autoCapitalize="none"
          aria-label="Username or email"
          {...VAULT_NO_FILL}
          autoComplete="new-password"
          name="iecentral-vault-user"
          onChange={(e) => setDraft({ ...draft, username: e.target.value })}
        />
        <VaultIconBtn
          label="Copy username"
          onClick={() => copyText(draft.username, toast)}
        >
          <IconCopy />
        </VaultIconBtn>
      </VaultField>
      <PasswordField
        value={draft.password}
        canEdit={fieldsOpen}
        onChange={(password) => setDraft({ ...draft, password })}
        onReveal={logPasswordSight ? () => noteSight("reveal") : undefined}
        onCopy={logPasswordSight ? () => noteSight("copy") : undefined}
      />
      <VaultField
        label="Website"
        help="The sign-in page. Open it after you copy the password."
      >
        <input
          className="theme-input"
          value={draft.url}
          readOnly={!fieldsOpen}
          placeholder={VAULT_PLACEHOLDERS.website}
          aria-label="Website"
          {...VAULT_NO_FILL}
          onChange={(e) => setDraft({ ...draft, url: e.target.value })}
        />
        {href ? (
          <a className="vault-tool-btn" href={href} target="_blank" rel="noreferrer" aria-label="Open website" title="Open website">
            <IconOpen />
          </a>
        ) : null}
        <VaultIconBtn label="Copy website" onClick={() => copyText(draft.url, toast)}>
          <IconCopy />
        </VaultIconBtn>
      </VaultField>
      <VaultField
        label="Notes"
        help="Anything you want to remember about this login. Everyone you share it with can see these notes."
      >
        <VaultNotes
          value={draft.notes}
          readOnly={!fieldsOpen}
          placeholder={VAULT_PLACEHOLDERS.notes}
          label="Notes"
          onChange={(notes) => setDraft({ ...draft, notes })}
        />
      </VaultField>
      {showOwnerNotes ? (
        <VaultField
          label="Owner notes"
          help={
            catalog
              ? "Private notes only Password Vault admins can see. People with access to this section do not see them."
              : "Private notes only you can see, even if you share the login."
          }
        >
          <VaultNotes
            value={draft.ownerNotes}
            readOnly={!fieldsOpen}
            placeholder={VAULT_PLACEHOLDERS.notes}
            label="Owner notes"
            onChange={(ownerNotes) => setDraft({ ...draft, ownerNotes })}
          />
        </VaultField>
      ) : null}
      <LoginHistory loginId={item.id} userId={userId} sessionToken={sessionToken} unlocked={unlocked} />
      {catalog ? null : isOwner ? (
        <ShareEditor
          shares={draft.shares}
          people={people}
          onChange={(shares) => setDraft({ ...draft, shares })}
          actions={
            canEdit || canDelete ? (
              <>
                {canEdit ? (
                  <Button type="button" disabled={!dirty} onClick={cancel}>
                    Cancel
                  </Button>
                ) : null}
                {canDelete ? (
                  <Button type="button" variant="danger" onClick={() => void onDelete(item)}>
                    Delete
                  </Button>
                ) : null}
                {canEdit ? (
                  <Button type="button" variant="primary" disabled={busy || !dirty || !secretsReady} onClick={() => void save()}>
                    {busy ? "Saving…" : "Save"}
                  </Button>
                ) : null}
              </>
            ) : undefined
          }
        />
      ) : (
        <VaultField
          label="Access"
          help="Who else can use this. Read can view and copy. Write can change the username and password. Add people to move it to the Shared tab. Remove everyone and it becomes Personal again."
        >
          <div className="vault-field-static text-sm">
            {item.access === "write" ? "You have Write access." : "You have Read access."}
            {item.shares.length ? (
              <ul className="mt-2 space-y-1">
                {item.shares.map((row) => (
                  <li key={row.userId} className="theme-text-secondary">
                    {row.name} · {row.access === "write" ? "Write" : "Read"}
                  </li>
                ))}
              </ul>
            ) : null}
          </div>
        </VaultField>
      )}
      {(catalog || !isOwner) && (canEdit || canDelete) ? (
        <div className="vault-row-actions">
          <span className="vault-row-actions-grow" />
          {canEdit ? (
            <>
              <Button type="button" disabled={!dirty} onClick={cancel}>
                Cancel
              </Button>
              <Button type="button" variant="primary" disabled={busy || !dirty || !secretsReady} onClick={() => void save()}>
                {busy ? "Saving…" : "Save"}
              </Button>
            </>
          ) : null}
          {canDelete ? (
            <Button type="button" variant="danger" onClick={() => void onDelete(item)}>
              Delete
            </Button>
          ) : null}
        </div>
      ) : null}
    </form>
  );
}

function draftFromSlot(slot?: VaultSlot): LoginDraft {
  const camera = slot?.kind === "camera" && slot.site ? cameraRowForSite(slot.site) : undefined;
  return {
    title: "",
    username: camera?.username ?? "",
    url: camera?.url || slot?.url || "",
    password: camera?.password ?? "",
    notes: camera?.notes ?? "",
    ownerNotes: "",
    shares: [],
  };
}

export function LoginComposer({
  slot,
  people,
  sections,
  requireShares,
  isAdmin,
  onSave,
  onCancel,
  onDraftChange,
}: {
  slot?: VaultSlot;
  people: VaultPerson[];
  sections?: VaultCatalogSection[];
  requireShares?: boolean;
  isAdmin?: boolean;
  onSave: (draft: LoginDraft & { kind?: string; site?: string }) => Promise<void>;
  onCancel: () => void;
  onDraftChange?: (draft: LoginDraft) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [draft, setDraft] = useState<LoginDraft>(() => draftFromSlot(slot));
  const catalog = Boolean(slot);
  const showOwnerNotes = vaultShowsOwnerNotes(slot?.kind, { isAdmin: !!isAdmin, isOwner: true });
  const hint = slot ? slotHint(slot.kind, sections) : "";
  const href = hrefOf(draft.url);
  const showSample = vaultLocalHost();
  const onDraftRef = useRef(onDraftChange);
  onDraftRef.current = onDraftChange;

  useEffect(() => {
    onDraftRef.current?.(draft);
  }, [draft]);

  function fillSample() {
    setError("");
    setDraft(
      sampleLoginDraft({
        title: slot?.title || slot?.label,
        url: slot?.url || draft.url,
        people,
        requireShares,
        ownerNotes: showOwnerNotes,
      }),
    );
  }

  async function save() {
    const title = draft.title.trim() || slot?.title || slot?.label || "";
    if (requireShares) {
      const missingName = !title;
      const missingShare = draft.shares.length === 0;
      if (missingName && missingShare) {
        setError("Name is required, and this login must be shared with at least one person.");
        return;
      }
      if (missingName) {
        setError("Name is required.");
        return;
      }
      if (missingShare) {
        setError("Share this login with at least one person.");
        return;
      }
    } else if (!title) {
      setError("Name is required.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      await onSave({
        ...draft,
        title,
        ...(slot ? { kind: slot.kind, ...(slot.site ? { site: slot.site } : {}) } : {}),
      });
    } catch (err) {
      setError(vaultClientError(err, "Could not save that login."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="vault-field-stack" autoComplete="off" onSubmit={(e) => e.preventDefault()}>
      {error ? <p className="text-sm" style={{ color: "var(--accent-danger)" }}>{error}</p> : null}
      {hint ? <p className="text-sm theme-text-secondary">{hint}</p> : null}
      <VaultField
        label="Name"
        help={nameFieldHelp(slot?.kind)}
      >
        <input
          className="theme-input"
          value={draft.title}
          placeholder={VAULT_PLACEHOLDERS.name}
          maxLength={120}
          aria-label="Name"
          {...VAULT_NO_FILL}
          onChange={(e) => setDraft({ ...draft, title: e.target.value })}
        />
      </VaultField>
      <VaultField
        label="Username or email"
        help="The email or username you type when signing in."
      >
        <input
          className="theme-input"
          value={draft.username}
          placeholder={VAULT_PLACEHOLDERS.username}
          autoCapitalize="none"
          aria-label="Username or email"
          {...VAULT_NO_FILL}
          autoComplete="new-password"
          name="iecentral-vault-user"
          onChange={(e) => setDraft({ ...draft, username: e.target.value })}
        />
      </VaultField>
      <PasswordField
        value={draft.password}
        canEdit
        onChange={(password) => setDraft({ ...draft, password })}
      />
      {draft.password ? <p className="text-xs theme-text-tertiary">{passwordStrength(draft.password)}</p> : null}
      <VaultField
        label="Website"
        help="The sign-in page. Open it after you copy the password."
      >
        <input
          className="theme-input"
          value={draft.url}
          placeholder={VAULT_PLACEHOLDERS.website}
          aria-label="Website"
          {...VAULT_NO_FILL}
          onChange={(e) => setDraft({ ...draft, url: e.target.value })}
        />
        {href ? (
          <a className="vault-tool-btn" href={href} target="_blank" rel="noreferrer" aria-label="Open website" title="Open website">
            <IconOpen />
          </a>
        ) : null}
      </VaultField>
      <VaultField
        label="Notes"
        help="Anything you want to remember about this login. Everyone you share it with can see these notes."
      >
        <VaultNotes
          value={draft.notes}
          placeholder={VAULT_PLACEHOLDERS.notes}
          label="Notes"
          onChange={(notes) => setDraft({ ...draft, notes })}
        />
      </VaultField>
      {showOwnerNotes ? (
        <VaultField
          label="Owner notes"
          help={
            catalog
              ? "Private notes only Password Vault admins can see. People with access to this section do not see them."
              : "Private notes only you can see, even if you share the login."
          }
        >
          <VaultNotes
            value={draft.ownerNotes}
            placeholder={VAULT_PLACEHOLDERS.notes}
            label="Owner notes"
            onChange={(ownerNotes) => setDraft({ ...draft, ownerNotes })}
          />
        </VaultField>
      ) : null}
      {catalog ? null : (
        <ShareEditor
          shares={draft.shares}
          people={people}
          onChange={(shares) => setDraft({ ...draft, shares })}
          actions={
            <>
              {showSample ? (
                <Button type="button" onClick={fillSample}>
                  Sample data
                </Button>
              ) : null}
              <Button type="button" onClick={onCancel}>
                Cancel
              </Button>
              <Button type="button" variant="primary" disabled={busy} onClick={() => void save()}>
                {busy ? "Saving…" : "Save"}
              </Button>
            </>
          }
        />
      )}
      {catalog ? (
        <div className="vault-row-actions">
          {showSample ? (
            <Button type="button" onClick={fillSample}>
              Sample data
            </Button>
          ) : null}
          <span className="vault-row-actions-grow" />
          <Button type="button" onClick={onCancel}>
            Cancel
          </Button>
          <Button type="button" variant="primary" disabled={busy} onClick={() => void save()}>
            {busy ? "Saving…" : "Save"}
          </Button>
        </div>
      ) : null}
    </form>
  );
}

function nameFieldHelp(kind?: string) {
  return isComputerLoginKind(kind)
    ? "This name shows beside the computer label in the list, where username usually goes. Username is not listed on the collapsed row."
    : "A short name so you can find this login in the list. Use the site or app name.";
}

export { rowHeading, draftRowMeta, loginListMeta };

export function loginRowMeta(item: VaultLogin) {
  return loginListMeta(item, true);
}

export function catalogRowMeta(login?: VaultLogin, slot?: VaultSlot) {
  if (login) return loginListMeta(login, true);
  if (slot?.kind === "camera" && slot.site) {
    const camera = cameraRowForSite(slot.site);
    if (camera?.system) return camera.system;
    if (camera?.notes) return "Notes from camera sheet";
  }
  return "Add login";
}
