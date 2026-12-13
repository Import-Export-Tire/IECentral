"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useConvex, useMutation, useQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import Protected from "../../protected";
import { useUndockSidebar } from "@/app/sidebar-context";
import TireSpinner from "./TireSpinner";
import { useAuth } from "../../auth-context";
import { usePermissions } from "@/lib/usePermissions";
import Button from "@/components/ui/Button";
import Warning from "@/components/ui/Warning";
import {
  filterLogins,
  vaultShowsOwnerNotes,
  viewerCanSee,
  type Scope,
  type VaultLogin,
} from "@/lib/vault/model";
import { filterFavoriteLogins } from "@/lib/vault/favorites";
import { existingSets, parseExport, plan, sourceById, summarize } from "@/lib/vault/import";
import ImportSheet, { type ImportPreview } from "./ImportSheet";
import AuthSheet from "./AuthSheet";
import VaultModal from "./VaultModal";
import { VaultToastProvider, useVaultToast } from "./toast";
import { type LoginDraft } from "./LoginPanel";
import { IdleLockDialog, VAULT_IDLE_LOCK_ANIM_MS, useVaultIdle } from "./idle";
import { useMountAfterClose } from "./Fields";
import { scrollVaultRowIntoView } from "./scroll";
import { isVaultDirectoryUser } from "@/lib/vault/directory";
import { slotKey, type VaultSlot } from "@/lib/vault/catalog";
import { cameraRowsToSeed } from "@/lib/vault/cameraSheet";
import { deskOverridesToPush, readDeskOverrides } from "@/lib/vault/siteDesks";
import { canViewCatalogLogin, filterSectionsForViewer } from "@/lib/vault/grants";
import {
  quietVaultTestCall,
  rememberVaultTestSecret,
  vaultClientError,
  vaultMfaBypassUi,
  vaultTestSecret,
} from "@/lib/vault/bypass";
import { createVaultLogin } from "@/lib/vault/createLogin";
import {
  clearVaultSessionToken,
  readVaultSessionToken,
  withVaultSession,
  writeVaultSessionToken,
} from "@/lib/vault/deviceSession";
import { VAULT_LOCKOUT_MESSAGE } from "@/lib/vault/lockout";
import { codeAt, currentStep, newSecret, nowCode } from "@/lib/vault/totp";
import { issuedSessionToken, type VaultScene, type VaultView } from "./App/types";
import { VAULT_CLOSE_HOLD_MS, VAULT_OPEN_HOLD_MS, prefersReducedMotion, useVaultScene } from "./App/scene";
import {
  usePersonalUsernames,
  useVaultCatalog,
  useVaultFavorites,
  useVaultGrants,
  useVaultStatus,
  useWatchedVaultQuery,
} from "./App/hooks";
import { VaultFrame } from "./App/VaultFrame";
import { VaultLockedScenes } from "./Screens/AuthScenes";
import { VaultBoard } from "./Screens/VaultBoard";

function VaultContent() {
  useUndockSidebar();
  const { user } = useAuth();
  const toast = useVaultToast();
  const convex = useConvex();
  const permissions = usePermissions();
  const hasAccess = permissions.hasPermission("menu.vault");
  const [sessionToken, setSessionToken] = useState("");
  const [sessionReady, setSessionReady] = useState(false);

  useEffect(() => {
    if (!user?._id) {
      setSessionToken("");
      setSessionReady(true);
      return;
    }
    setSessionToken(readVaultSessionToken(user._id));
    setSessionReady(true);
  }, [user?._id]);

  function rememberSession(token?: string) {
    if (!user?._id || !token) return;
    writeVaultSessionToken(user._id, token);
    setSessionToken(token);
  }

  function forgetSession() {
    if (user?._id) clearVaultSessionToken(user._id);
    setSessionToken("");
  }

  const { status, error: statusError } = useVaultStatus(user?._id, sessionToken, sessionReady);
  const { sections, deskCounts } = useVaultCatalog(user?._id, !!status?.unlocked, sessionToken);
  const grants = useVaultGrants(user?._id, !!status?.unlocked, sessionToken);
  const logins = useWatchedVaultQuery<VaultLogin[]>(
    api.vault.list,
    user?._id && status?.unlocked ? withVaultSession({ userId: user._id }, sessionToken) : "skip",
  );
  const enroll = useMutation(api.vault.enroll);
  const unlockVault = useMutation(api.vault.unlock);
  const lockVault = useMutation(api.vault.lock);
  const touchVault = useMutation(api.vault.touch);
  const createLogin = useMutation(api.vault.create);
  const updateLogin = useMutation(api.vault.update);
  const removeLogin = useMutation(api.vault.remove);
  const importPersonal = useMutation(api.vault.importPersonal);
  const cameraSheetTried = useRef(false);
  const resetAuthenticator = useMutation(api.vault.resetAuthenticator);
  const lockAllSessions = useMutation(api.vault.lockAllSessions);
  const revealSetup = useMutation(api.vault.revealSetup);
  const replaceAuthenticator = useMutation(api.vault.replaceAuthenticator);
  const setSectionPeople = useMutation(api.vaultCatalog.setSectionPeople);
  const setSitePeople = useMutation(api.vaultCatalog.setSitePeople);
  const setDeskCount = useMutation(api.vaultCatalog.setDeskCount);
  const people = useWatchedVaultQuery<{ id: Id<"users">; name: string; email: string }[]>(
    api.vault.people,
    user?._id && status?.unlocked ? withVaultSession({ userId: user._id }, sessionToken) : "skip",
  );
  const allUsers = useQuery(
    api.auth.getAllUsers,
    user?._id && status?.unlocked && status?.isAdmin ? {} : "skip",
  );
  const directory = useMemo(
    () =>
      (allUsers ?? [])
        .filter(isVaultDirectoryUser)
        .map((person) => ({
          id: person._id as Id<"users">,
          name: person.name,
          email: person.email || "",
        }))
        .sort((a, b) => a.name.localeCompare(b.name)),
    [allUsers],
  );
  const enrolled = useWatchedVaultQuery<
    { id: Id<"users">; name: string; email: string; enrolledAt: number; isYou: boolean; codesLocked: boolean }[]
  >(
    api.vault.enrolled,
    user?._id && status?.unlocked && status?.canReset
      ? withVaultSession({ userId: user._id }, sessionToken)
      : "skip",
  );

  const [view, setView] = useState<VaultView>("list");
  const [scope, setScope] = useState<Scope>("general");
  const [panel, setPanel] = useState<Scope>("general");
  const [tabLeaving, setTabLeaving] = useState(false);
  const desksMigrated = useRef(false);
  const [openSite, setOpenSite] = useState<string | null>(null);
  const [openSectionId, setOpenSectionId] = useState<string | null>(null);
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<Id<"vaultLogins"> | null>(null);
  const [adding, setAdding] = useState(false);
  const addingExit = useMountAfterClose(adding);
  const [catalogOpenKey, setCatalogOpenKey] = useState<string | null>(null);
  const [liveDraft, setLiveDraft] = useState<LoginDraft | null>(null);
  const [mfaError, setMfaError] = useState("");
  const [pendingSecret, setPendingSecret] = useState("");
  const [code, setCode] = useState("");
  const [importPreview, setImportPreview] = useState<ImportPreview | null>(null);
  const [importMessage, setImportMessage] = useState("");
  const [importBusy, setImportBusy] = useState<"reading" | "saving" | null>(null);
  const [catalogMessage, setCatalogMessage] = useState("");
  const [opening, setOpening] = useState(false);
  const [closing, setClosing] = useState(false);
  const [idleLocking, setIdleLocking] = useState(false);
  const [holdLoad, setHoldLoad] = useState(false);
  const [wantLocked, setWantLocked] = useState(false);
  const [pendingDelete, setPendingDelete] = useState<VaultLogin | null>(null);
  const wasUnlocked = useRef(false);
  const authGen = useRef(0);
  const authOp = useRef(Promise.resolve());
  const closeVaultAnimatedRef = useRef<() => Promise<void>>(async () => {});

  const favorites = useVaultFavorites(user?._id, !!status?.unlocked, sessionToken);
  const loginsCache = useRef<typeof logins>(undefined);
  if (logins !== undefined) loginsCache.current = logins;
  const visibleLogins = useMemo(
    () =>
      (logins ?? loginsCache.current ?? []).filter((item) => {
        if (!viewerCanSee(item, user?._id)) return false;
        if (!item.kind) return true;
        return canViewCatalogLogin(item, sections, {
          isAdmin: !!status?.isAdmin,
          userId: user?._id || "",
          grants,
        });
      }),
    [logins, user?._id, sections, status?.isAdmin, grants],
  );
  const hydratedUsernames = usePersonalUsernames(
    visibleLogins,
    user?._id,
    sessionToken,
    !!status?.unlocked,
  );
  const labeledLogins = useMemo(
    () =>
      visibleLogins.map((item) => {
        const username = item.username.trim() || hydratedUsernames[item.id] || "";
        return username === item.username ? item : { ...item, username };
      }),
    [visibleLogins, hydratedUsernames],
  );
  const items = useMemo(() => filterLogins(labeledLogins, panel, query), [labeledLogins, panel, query]);
  const favoriteItems = useMemo(
    () => filterFavoriteLogins(labeledLogins, favorites.ids, query),
    [labeledLogins, favorites.ids, query],
  );
  const visibleSections = useMemo(
    () =>
      filterSectionsForViewer(sections, {
        isAdmin: !!status?.isAdmin,
        userId: user?._id || "",
        grants,
      }),
    [sections, status?.isAdmin, user?._id, grants],
  );

  useEffect(() => {
    if (!user?._id || !status?.unlocked || !status.isAdmin || !sessionToken || desksMigrated.current) return;
    const extra = deskOverridesToPush(readDeskOverrides(), deskCounts);
    desksMigrated.current = true;
    if (extra.length === 0) return;
    const userId = user._id;
    void (async () => {
      try {
        for (const row of extra) {
          await quietVaultTestCall(() =>
            setDeskCount(withVaultSession({ userId, site: row.site, count: row.count }, sessionToken)),
          );
        }
      } catch {
        desksMigrated.current = false;
      }
    })();
  }, [user, status, deskCounts, setDeskCount, sessionToken]);

  useEffect(() => {
    if (!user || !status?.unlocked || !status.isAdmin || logins === undefined || cameraSheetTried.current) {
      return;
    }
    const missing = cameraRowsToSeed(logins);
    if (missing.length === 0) {
      cameraSheetTried.current = true;
      return;
    }
    cameraSheetTried.current = true;
    let cancelled = false;
    void (async () => {
      let inserted = 0;
      for (const row of missing) {
        if (cancelled) return;
        try {
          await quietVaultTestCall(() =>
            createVaultLogin(
              {
                create: (args) => createLogin(args as Parameters<typeof createLogin>[0]),
                update: (args) => updateLogin(args as Parameters<typeof updateLogin>[0]),
              },
              {
                userId: user._id,
                sessionToken: sessionToken || undefined,
                title: row.title,
                username: row.username,
                url: row.url,
                password: row.password,
                notes: row.notes,
                ownerNotes: "",
                kind: row.kind,
                site: row.site,
                shares: [],
              },
            ),
          );
          inserted += 1;
        } catch {
          /* one site failed; keep going so a single Convex error cannot overlay the page */
        }
      }
      if (!cancelled && inserted > 0) {
        setImportMessage(
          `Moved ${inserted} camera login${inserted === 1 ? "" : "s"} from the camera sheet into Camera / NVR.`,
        );
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [convex, createLogin, logins, sessionToken, status?.isAdmin, status?.unlocked, updateLogin, user]);

  useEffect(() => {
    if (scope === panel) {
      setTabLeaving(false);
      return;
    }
    setTabLeaving(true);
    const t = window.setTimeout(() => {
      setPanel(scope);
      setTabLeaving(false);
    }, 160);
    return () => window.clearTimeout(t);
  }, [scope, panel]);

  useLayoutEffect(() => {
    if (status && !status.enrolled && !pendingSecret) setPendingSecret(newSecret());
  }, [status, pendingSecret]);

  useEffect(() => {
    if (status?.unlocked) setWantLocked(false);
  }, [status?.unlocked]);

  useEffect(() => {
    if (status?.codesLocked) setMfaError(VAULT_LOCKOUT_MESSAGE);
  }, [status?.codesLocked]);

  useEffect(() => {
    if (!opening) return;
    setHoldLoad(true);
    const wait = prefersReducedMotion() ? 0 : VAULT_OPEN_HOLD_MS;
    const t = window.setTimeout(() => setHoldLoad(false), wait);
    return () => window.clearTimeout(t);
  }, [opening]);

  useEffect(() => {
    if (status === undefined) return;
    const unlocked = !!status.unlocked;
    if (unlocked) {
      if (wasUnlocked.current) return;
      wasUnlocked.current = true;
      setOpening(false);
      setClosing(false);
      setIdleLocking(false);
      setHoldLoad(true);
      const wait = prefersReducedMotion() ? 0 : VAULT_OPEN_HOLD_MS;
      const t = window.setTimeout(() => setHoldLoad(false), wait);
      return () => window.clearTimeout(t);
    }
    wasUnlocked.current = false;
    setOpening(false);
    setHoldLoad(false);
  }, [status?.unlocked]);

  useEffect(() => {
    if (!adding) return;
    scrollVaultRowIntoView("new-login");
  }, [adding]);

  const locked = wantLocked || !status?.unlocked;
  const nextScene: VaultScene =
    !user?._id || status === undefined
      ? "boot"
      : !status.enrolled
        ? pendingSecret
          ? "setup"
          : "boot"
        : closing || (opening && locked)
          ? "loading"
          : locked
            ? "unlock"
            : (logins === undefined && loginsCache.current === undefined) || holdLoad
              ? "loading"
              : "vault";

  const { shown, leaving } = useVaultScene(nextScene);
  const idleEnabled = !!status?.unlocked && !closing && !wantLocked && shown === "vault";
  const onIdleExpire = useCallback(() => {
    setIdleLocking(true);
  }, []);
  const lastTouch = useRef(0);
  const bumpServerUnlock = useCallback(() => {
    if (!user?._id) return;
    const now = Date.now();
    if (now - lastTouch.current < 20_000) return;
    lastTouch.current = now;
    void touchVault(withVaultSession({ userId: user._id }, sessionToken)).catch(() => {});
  }, [user?._id, touchVault, sessionToken]);
  const idle = useVaultIdle(idleEnabled, onIdleExpire, bumpServerUnlock);
  const stayUnlocked = useCallback(() => {
    idle.stay();
    if (!user?._id) return;
    lastTouch.current = Date.now();
    void touchVault(withVaultSession({ userId: user._id }, sessionToken)).catch(() => {});
  }, [idle, user?._id, touchVault, sessionToken]);

  useEffect(() => {
    if (!idleLocking) return;
    const wait = prefersReducedMotion() ? 0 : VAULT_IDLE_LOCK_ANIM_MS;
    const t = window.setTimeout(() => {
      void closeVaultAnimatedRef.current();
    }, wait);
    return () => window.clearTimeout(t);
  }, [idleLocking]);

  function enqueueAuth(gen: number, fn: () => Promise<void>) {
    const next = authOp.current.catch(() => undefined).then(async () => {
      if (gen !== authGen.current) return;
      await fn();
    });
    authOp.current = next.catch(() => undefined);
    return next;
  }

  async function lock() {
    if (!user?._id) return;
    const gen = ++authGen.current;
    setWantLocked(true);
    setOpening(false);
    setClosing(false);
    setIdleLocking(false);
    setHoldLoad(false);
    setView("list");
    setSelectedId(null);
    setAdding(false);
    setCatalogOpenKey(null);
    setOpenSite(null);
    setCode("");
    setMfaError("");
    setPendingDelete(null);
    await enqueueAuth(gen, async () => {
      await lockVault(withVaultSession({ userId: user._id }, sessionToken));
    });
    forgetSession();
  }

  async function closeVaultAnimated() {
    if (!user?._id) return;
    const gen = ++authGen.current;
    setIdleLocking(false);
    setClosing(true);
    setWantLocked(true);
    setOpening(false);
    setHoldLoad(true);
    setView("list");
    setSelectedId(null);
    setAdding(false);
    setCatalogOpenKey(null);
    setOpenSite(null);
    setCode("");
    setMfaError("");
    setPendingDelete(null);
    const wait = prefersReducedMotion() ? 0 : VAULT_CLOSE_HOLD_MS;
    await Promise.all([
      enqueueAuth(gen, async () => {
        await lockVault(withVaultSession({ userId: user._id }, sessionToken));
        forgetSession();
      }),
      new Promise<void>((resolve) => {
        window.setTimeout(resolve, wait);
      }),
    ]);
    if (gen !== authGen.current) return;
    setClosing(false);
    setHoldLoad(false);
  }
  closeVaultAnimatedRef.current = closeVaultAnimated;

  async function handleUnlock() {
    if (!user?._id) return;
    const gen = ++authGen.current;
    setWantLocked(false);
    setOpening(true);
    setMfaError("");
    try {
      await enqueueAuth(gen, async () => {
        const result = await unlockVault({ userId: user._id, code });
        rememberSession(issuedSessionToken(result));
      });
      if (gen !== authGen.current) return;
      setCode("");
    } catch (err) {
      if (gen !== authGen.current) return;
      setOpening(false);
      setMfaError(vaultClientError(err, "That code was not right. Try the next one."));
    }
  }

  async function handleSetup() {
    if (!user?._id || !pendingSecret) return;
    const gen = ++authGen.current;
    setWantLocked(false);
    setOpening(true);
    setMfaError("");
    try {
      await enqueueAuth(gen, async () => {
        const result = await enroll({ userId: user._id, secret: pendingSecret, code });
        rememberSession(issuedSessionToken(result));
      });
      if (gen !== authGen.current) return;
      if (vaultMfaBypassUi()) rememberVaultTestSecret(user._id, pendingSecret);
      setCode("");
    } catch (err) {
      if (gen !== authGen.current) return;
      setOpening(false);
      setMfaError(vaultClientError(err, "That code was not right. Scan again and enter the next one."));
    }
  }

  async function handleSkipMfa() {
    if (!user?._id || !vaultMfaBypassUi()) return;
    const gen = ++authGen.current;
    setWantLocked(false);
    setOpening(true);
    setMfaError("");
    try {
      await enqueueAuth(gen, async () => {
        if (!status?.enrolled) {
          const secret = pendingSecret || newSecret();
          if (!pendingSecret) setPendingSecret(secret);
          try {
            const enrolled = await enroll({
              userId: user._id,
              secret,
              code: await nowCode(secret),
            });
            rememberVaultTestSecret(user._id, secret);
            rememberSession(issuedSessionToken(enrolled));
            return;
          } catch {
            /* already enrolled on this account; unlock instead */
          }
        }
        try {
          const skipRes = await fetch("/api/vault/dev-unlock", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ userId: user._id }),
          });
          if (skipRes.ok) {
            rememberSession(issuedSessionToken(await skipRes.json().catch(() => null)));
            return;
          }
        } catch {
          /* fall through to stored secret */
        }
        const secret = vaultTestSecret(user._id);
        if (!secret) throw new Error("Skip could not unlock. Enter a code from the authenticator.");
        const base = currentStep();
        try {
          rememberSession(issuedSessionToken(await unlockVault({ userId: user._id, code: await nowCode(secret) })));
        } catch {
          rememberSession(
            issuedSessionToken(await unlockVault({ userId: user._id, code: await codeAt(secret, base + 1) })),
          );
        }
      });
      if (gen !== authGen.current) return;
      setCode("");
    } catch (err) {
      if (gen !== authGen.current) return;
      setOpening(false);
      setMfaError(vaultClientError(err, "Skip could not unlock. Enter a code from the authenticator."));
    }
  }

  function openNew() {
    setSelectedId(null);
    setLiveDraft(null);
    setAdding(true);
    setView("list");
  }

  function toggleCatalogRow(key: string) {
    setLiveDraft(null);
    setCatalogOpenKey((current) => (current === key ? null : key));
  }

  function openCatalogRow(key: string) {
    setLiveDraft(null);
    setCatalogOpenKey(key);
  }

  async function savePeek(item: VaultLogin, draft: LoginDraft) {
    if (!user?._id) return;
    const canOwnerNotes = vaultShowsOwnerNotes(item.kind, {
      isAdmin: !!status?.isAdmin,
      isOwner: item.access === "owner",
    });
    await updateLogin(
      withVaultSession(
        {
          id: item.id,
          userId: user._id,
          title: draft.title,
          username: draft.username,
          url: draft.url,
          password: draft.password,
          notes: draft.notes,
          ...(canOwnerNotes ? { ownerNotes: draft.ownerNotes } : {}),
          ...(item.access === "owner" && !item.kind
            ? { shares: draft.shares.map((row) => ({ userId: row.userId, access: row.access })) }
            : {}),
        },
        sessionToken,
      ),
    );
    if (!item.kind) setScope(draft.shares.length > 0 ? "shared" : "personal");
  }

  async function createFromDraft(draft: LoginDraft & { kind?: string; site?: string }, slot?: VaultSlot) {
    if (!user?._id) return;
    const kind = draft.kind || slot?.kind;
    const site = draft.site || slot?.site;
    const canOwnerNotes = vaultShowsOwnerNotes(kind, {
      isAdmin: !!status?.isAdmin,
      isOwner: true,
    });
    const id = await quietVaultTestCall(() =>
      createVaultLogin(
        {
          create: (args) => createLogin(args as Parameters<typeof createLogin>[0]),
          update: (args) => updateLogin(args as Parameters<typeof updateLogin>[0]),
        },
        {
          userId: user._id,
          sessionToken: sessionToken || undefined,
          title: draft.title,
          username: draft.username,
          url: draft.url,
          password: draft.password,
          notes: draft.notes,
          ownerNotes: canOwnerNotes ? draft.ownerNotes : "",
          ...(kind ? { kind } : {}),
          ...(site ? { site } : {}),
          shares: kind ? [] : draft.shares.map((row) => ({ userId: row.userId, access: row.access })),
        },
      ),
    );
    if (kind) {
      setScope("general");
      setCatalogOpenKey(slot?.repeatable ? id : slotKey(kind, site));
    } else {
      addingExit.skipExit();
      setAdding(false);
      setSelectedId(id);
      setScope(draft.shares.length > 0 ? "shared" : "personal");
    }
  }

  async function deleteItem(item: VaultLogin, opts?: { skipConfirm?: boolean }) {
    if (!user?._id) return;
    if (!opts?.skipConfirm) {
      setPendingDelete(item);
      return;
    }
    try {
      await removeLogin(withVaultSession({ id: item.id, userId: user._id }, sessionToken));
      favorites.forget(item.id);
      setSelectedId(null);
      setCatalogOpenKey(null);
      setPendingDelete(null);
      setView("list");
      toast(`Deleted ${item.title || "login"}`);
    } catch (err) {
      toast(
        err instanceof Error ? err.message : `Couldn't delete ${item.title || "that login"}`,
        "error",
      );
      throw err;
    }
  }

  async function changeCatalog(work: () => Promise<unknown>) {
    if (!user?._id) throw new Error("Sign in to change the catalog.");
    setCatalogMessage("");
    try {
      await work();
    } catch (err) {
      const raw = err instanceof Error ? err.message : "Could not change the catalog.";
      const message = /Could not find|does not exist|Table/i.test(raw)
        ? "Catalog edits need Password Vault published on Convex first."
        : raw;
      setCatalogMessage(message);
      toast(message, "error");
      throw err instanceof Error ? err : new Error(message);
    }
  }

  async function onImportFile(file: File, sourceId = "") {
    setImportBusy("reading");
    setImportMessage("");
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const parsed = parseExport(bytes);
      if (parsed.error) {
        setImportPreview(null);
        setImportMessage(parsed.error);
        return;
      }
      const existing = visibleLogins.map((item) => ({
        title: item.title,
        username: item.username,
        url: item.url,
        members: item.shares.length + 1,
      }));
      const sets = existingSets(existing);
      const buckets = plan(parsed.rows, sets.teamHosts, sets.teamTitles, sets.personal);
      setImportPreview({
        source: sourceById(sourceId)?.label || parsed.source,
        rows: buckets.import,
        team: buckets.team.length,
        exists: buckets.exists.length,
        fileName: file.name,
      });
    } catch {
      setImportPreview(null);
      setImportMessage("We could not read that file. Export again and drop the new file.");
    } finally {
      setImportBusy(null);
    }
  }

  async function confirmImport() {
    if (!user?._id || !importPreview?.rows.length) return;
    setImportBusy("saving");
    try {
      await importPersonal(
        withVaultSession(
          {
            userId: user._id,
            rows: importPreview.rows.map((row) => ({
              title: row.title,
              username: row.username,
              url: row.url,
              password: row.password,
              notes: row.notes,
            })),
          },
          sessionToken,
        ),
      );
      const summary = summarize(
        importPreview.source,
        importPreview.rows.length,
        importPreview.team,
        importPreview.exists,
      );
      setImportPreview(null);
      setImportMessage("");
      setScope("personal");
      setView("list");
      toast(summary);
    } catch {
      setImportMessage("Could not save those passwords. Try again.");
    } finally {
      setImportBusy(null);
    }
  }

  if (statusError) {
    return (
      <VaultFrame title="Password Vault">
        <Warning title="Password Vault is not on Convex yet">
          This page called <code>vault:status</code> on outstanding-dalmatian-787 and Convex
          returned a server error. Password Vault tables and functions still need to be published
          with the rest of IECentral — not a replace-all deploy from this folder.
        </Warning>
      </VaultFrame>
    );
  }

  if (!hasAccess || status?.access === false) {
    return (
      <VaultFrame title="Password Vault">
        <Warning title="Access denied">
          A Password Vault admin can turn this back on (Basic or Admin) on the Users page under Feature Permissions.
        </Warning>
      </VaultFrame>
    );
  }

  if (shown === "boot" || shown === "setup" || shown === "unlock" || shown === "loading") {
    return (
      <VaultFrame title="Password Vault" center>
        <VaultLockedScenes
          shown={shown}
          leaving={leaving}
          pendingSecret={pendingSecret}
          account={user?.email || user?.name || "vault"}
          code={code}
          mfaError={mfaError}
          status={status}
          onCode={setCode}
          onSetup={() => {
            void handleSetup();
          }}
          onUnlock={() => {
            void handleUnlock();
          }}
          onSkip={() => {
            void handleSkipMfa();
          }}
          closing={closing}
        />
      </VaultFrame>
    );
  }

  if (!user?._id || status === undefined) {
    return (
      <VaultFrame title="Password Vault" center>
        <div className="vault-scene">
          <TireSpinner label={closing ? "Closing vault…" : "Opening vault…"} />
        </div>
      </VaultFrame>
    );
  }

  const showCatalog = panel === "general";

  function backToList() {
    setImportPreview(null);
    setImportMessage("");
    setView("list");
  }

  return (
    <VaultFrame
      title="Password Vault"
      actions={
        <div className={`vault-scene-actions${view === "list" && leaving ? " is-out" : ""}`}>
          {view !== "list" ? <Button onClick={backToList}>Back</Button> : null}
          {vaultMfaBypassUi() ? (
            <Button
              type="button"
              variant="primary"
              onPointerDown={(ev) => ev.stopPropagation()}
              onClick={idle.armTest}
            >
              Idle
            </Button>
          ) : null}
          <Button onClick={lock}>Lock</Button>
          <Button onClick={() => setView("import")}>Import</Button>
          <Button onClick={() => setView("auth")}>Auth</Button>
        </div>
      }
    >
      {view === "import" ? (
        <ImportSheet
          preview={importPreview}
          message={importMessage}
          busy={importBusy}
          onFile={(file, sourceId) => void onImportFile(file, sourceId)}
          onConfirm={() => void confirmImport()}
          onClear={() => {
            setImportPreview(null);
            setImportMessage("");
          }}
        />
      ) : view === "auth" ? (
        <AuthSheet
          account={user.email || user.name || "vault"}
          canReset={!!status.canReset}
          enrolled={enrolled ?? undefined}
          onReset={async (targetUserId) => {
            const result = await resetAuthenticator(
              withVaultSession({ userId: user._id, targetUserId }, sessionToken),
            );
            if (targetUserId === user._id) forgetSession();
            return result.name;
          }}
          onLockAll={async (targetUserId) => {
            const result = await lockAllSessions(
              withVaultSession(
                { userId: user._id, ...(targetUserId ? { targetUserId } : {}) },
                sessionToken,
              ),
            );
            if (!targetUserId || targetUserId === user._id) forgetSession();
            return result.name;
          }}
          onReveal={async (code) => {
            const result = await revealSetup(withVaultSession({ userId: user._id, code }, sessionToken));
            return { secret: result.secret, uri: result.uri };
          }}
          onReplace={async (currentCode, secret, code) => {
            await replaceAuthenticator(
              withVaultSession({ userId: user._id, currentCode, secret, code }, sessionToken),
            );
          }}
          userId={user._id}
          sessionToken={sessionToken}
          unlocked={!!status.unlocked}
          isAdmin={!!status.isAdmin}
        />
      ) : (
        <VaultBoard
          leaving={leaving}
          tabLeaving={tabLeaving}
          panel={panel}
          scope={scope}
          query={query}
          catalogMessage={catalogMessage}
          showCatalog={showCatalog}
          favoriteItems={favoriteItems}
          catalogOpenKey={catalogOpenKey}
          liveDraft={liveDraft}
          openSectionId={openSectionId}
          openSite={openSite}
          visibleLogins={visibleLogins}
          sections={sections}
          visibleSections={visibleSections}
          grants={grants}
          deskCounts={deskCounts}
          directory={directory}
          people={people ?? []}
          userId={user._id}
          sessionToken={sessionToken}
          status={status}
          favorites={favorites}
          items={items}
          adding={adding}
          addingMounted={addingExit.mounted}
          selectedId={selectedId}
          onScope={setScope}
          onQuery={setQuery}
          onOpenNew={openNew}
          onToggleCatalogRow={toggleCatalogRow}
          onOpenCatalogRow={openCatalogRow}
          onCloseCatalog={() => setCatalogOpenKey(null)}
          onOpenSite={setOpenSite}
          onOpenSection={setOpenSectionId}
          onSetDeskCount={async (site, count) => {
            if (!user._id) return;
            await setDeskCount(withVaultSession({ userId: user._id, site, count }, sessionToken));
          }}
          onSetSectionPeople={(sectionKey, userIds) =>
            changeCatalog(() =>
              setSectionPeople(withVaultSession({ userId: user._id, sectionKey, userIds }, sessionToken)),
            )
          }
          onSetSitePeople={(sectionKey, site, userIds) =>
            changeCatalog(() =>
              setSitePeople(withVaultSession({ userId: user._id, sectionKey, site, userIds }, sessionToken)),
            )
          }
          onSavePeek={savePeek}
          onDeleteItem={deleteItem}
          onCreateFromDraft={createFromDraft}
          onDraftChange={setLiveDraft}
          onAdding={setAdding}
          onSelect={setSelectedId}
        />
      )}
      {!closing && (idle.warning || idleLocking) ? (
        <IdleLockDialog remain={idle.remain} locking={idleLocking} onStay={stayUnlocked} />
      ) : null}
      {pendingDelete ? (
        <VaultModal
          title="Are you sure?"
          ok="Delete"
          okVariant="danger"
          onCancel={() => setPendingDelete(null)}
          onOk={() => {
            void deleteItem(pendingDelete, { skipConfirm: true }).catch(() => {});
          }}
        >
          <Warning>
            {`Delete ${pendingDelete.title}? This cannot be undone from Password Vault.`}
          </Warning>
        </VaultModal>
      ) : null}
    </VaultFrame>
  );
}

export default function VaultCredentialsPage() {
  return (
    <Protected minTier={5} requirePermission="menu.vault">
      <VaultToastProvider>
        <VaultContent />
      </VaultToastProvider>
    </Protected>
  );
}
