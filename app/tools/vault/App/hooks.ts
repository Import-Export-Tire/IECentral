"use client";

import { useEffect, useRef, useState } from "react";
import { useConvex, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { rememberLoginUsername, type VaultLogin } from "@/lib/vault/model";
import {
  applyRemoteFavorites,
  favoriteIdsToPush,
  readFavoriteIds,
  writeFavoriteIds,
} from "@/lib/vault/favorites";
import { DEFAULT_SECTIONS, catalogOf, type VaultCatalogSection } from "@/lib/vault/catalog";
import { sanitizeDeskCounts } from "@/lib/vault/siteDesks";
import type { VaultGrant } from "@/lib/vault/grants";
import { quietVaultTestCall } from "@/lib/vault/bypass";
import { withVaultSession } from "@/lib/vault/deviceSession";
import type { VaultStatus } from "./types";

export function useVaultStatus(userId: Id<"users"> | undefined, sessionToken: string, ready: boolean) {
  const convex = useConvex();
  const [state, setState] = useState<{
    status: VaultStatus | undefined;
    error: string | null;
  }>({ status: undefined, error: null });

  useEffect(() => {
    if (!userId || !ready) {
      setState({ status: undefined, error: null });
      return;
    }
    const watch = convex.watchQuery(api.vault.status, withVaultSession({ userId }, sessionToken));
    const apply = () => {
      try {
        const next = watch.localQueryResult() as VaultStatus | undefined;
        if (next === undefined) return;
        setState({ status: next, error: null });
      } catch (err) {
        setState((prev) => ({
          status: prev.status,
          error: err instanceof Error ? err.message : "Password Vault could not load",
        }));
      }
    };
    apply();
    return watch.onUpdate(apply);
  }, [convex, userId, sessionToken, ready]);

  return state;
}

export function useVaultCatalog(userId: Id<"users"> | undefined, unlocked: boolean, sessionToken: string) {
  const convex = useConvex();
  const [state, setState] = useState<{
    sections: VaultCatalogSection[];
    deskCounts: Record<string, number>;
    error: string | null;
  }>({ sections: DEFAULT_SECTIONS, deskCounts: {}, error: null });

  useEffect(() => {
    if (!userId || !unlocked) {
      setState({ sections: DEFAULT_SECTIONS, deskCounts: {}, error: null });
      return;
    }
    const watch = convex.watchQuery(api.vaultCatalog.list, withVaultSession({ userId }, sessionToken));
    const apply = () => {
      try {
        const result = watch.localQueryResult() as
          | { sections?: VaultCatalogSection[]; deskCounts?: Record<string, number> }
          | undefined;
        if (result === undefined) return;
        setState({
          sections: catalogOf(result.sections),
          deskCounts: sanitizeDeskCounts(result.deskCounts),
          error: null,
        });
      } catch (err) {
        setState((prev) => ({
          ...prev,
          error: err instanceof Error ? err.message : "Catalog could not load",
        }));
      }
    };
    apply();
    return watch.onUpdate(apply);
  }, [convex, userId, unlocked, sessionToken]);

  return state;
}

export function useVaultGrants(userId: Id<"users"> | undefined, unlocked: boolean, sessionToken: string) {
  const convex = useConvex();
  const [state, setState] = useState<VaultGrant[]>([]);

  useEffect(() => {
    if (!userId || !unlocked) {
      setState([]);
      return;
    }
    const watch = convex.watchQuery(api.vaultCatalog.listGrants, withVaultSession({ userId }, sessionToken));
    const apply = () => {
      try {
        const next = watch.localQueryResult() as VaultGrant[] | undefined;
        if (next === undefined) return;
        setState(next);
      } catch {
        /* keep the last grants so a refresh cannot empty the page */
      }
    };
    apply();
    return watch.onUpdate(apply);
  }, [convex, userId, unlocked, sessionToken]);

  return state;
}

/** Fill personal/shared usernames for collapsed rows when the list omitted them. */
export function usePersonalUsernames(
  logins: VaultLogin[],
  userId: Id<"users"> | undefined,
  sessionToken: string,
  unlocked: boolean,
) {
  const loadSecrets = useMutation(api.vault.loadSecrets);
  const [usernames, setUsernames] = useState<Record<string, string>>({});
  const overlay = useRef(usernames);
  overlay.current = usernames;
  const inFlight = useRef(new Set<string>());
  const userKey = userId || "";

  useEffect(() => {
    inFlight.current = new Set();
    overlay.current = {};
    setUsernames({});
  }, [userKey, unlocked]);

  useEffect(() => {
    if (!unlocked || !userId) return;
    const missing = logins.filter((item) => {
      if (item.kind) return false;
      if (item.username.trim() || overlay.current[item.id]) return false;
      return !inFlight.current.has(item.id);
    });
    if (missing.length === 0) return;
    for (const item of missing) inFlight.current.add(item.id);
    let cancelled = false;
    void (async () => {
      const found: Record<string, string> = {};
      let index = 0;
      const workers = Math.min(4, missing.length);
      await Promise.all(
        Array.from({ length: workers }, async () => {
          while (index < missing.length) {
            const item = missing[index++];
            if (cancelled) return;
            try {
              const loaded = await quietVaultTestCall(() =>
                loadSecrets(withVaultSession({ userId, id: item.id }, sessionToken)),
              );
              const username = String(loaded.username || "").trim();
              if (username) {
                found[item.id] = username;
                rememberLoginUsername(item.id, username);
              }
            } catch {
              /* collapsed row keeps the website */
            }
          }
        }),
      );
      for (const item of missing) inFlight.current.delete(item.id);
      if (!cancelled && Object.keys(found).length) {
        setUsernames((current) => ({ ...current, ...found }));
      }
    })();
    return () => {
      cancelled = true;
      for (const item of missing) inFlight.current.delete(item.id);
    };
  }, [logins, userId, sessionToken, unlocked, loadSecrets]);

  return usernames;
}

export function useWatchedVaultQuery<T>(
  query: Parameters<ReturnType<typeof useConvex>["watchQuery"]>[0],
  args: object | "skip",
): T | undefined {
  const convex = useConvex();
  const [value, setValue] = useState<T | undefined>(undefined);
  const argsKey = args === "skip" ? "skip" : JSON.stringify(args);

  useEffect(() => {
    if (args === "skip") {
      setValue(undefined);
      return;
    }
    const watch = convex.watchQuery(query, args);
    const apply = () => {
      try {
        const next = watch.localQueryResult() as T | undefined;
        if (next === undefined) return;
        setValue(next);
      } catch {
        /* keep the last result so a Convex refresh cannot flash a loading screen */
      }
    };
    apply();
    return watch.onUpdate(apply);
    // query + argsKey capture the subscription; args is rebuilt each render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [convex, query, argsKey]);

  return value;
}

export function useVaultFavorites(userId: Id<"users"> | undefined, unlocked: boolean, sessionToken: string) {
  const remote = useWatchedVaultQuery<Id<"vaultLogins">[]>(
    api.vault.favoriteIds,
    userId && unlocked ? withVaultSession({ userId }, sessionToken) : "skip",
  );
  const setFavorite = useMutation(api.vault.setFavorite);
  const pending = useRef(new Map<string, boolean>());
  const migrated = useRef(false);
  const [ids, setIds] = useState<Set<string>>(() =>
    userId ? new Set(readFavoriteIds(userId)) : new Set(),
  );

  useEffect(() => {
    migrated.current = false;
    pending.current.clear();
    if (!userId || !unlocked) {
      setIds(new Set());
      return;
    }
    setIds(new Set(readFavoriteIds(userId)));
  }, [userId, unlocked]);

  useEffect(() => {
    if (!userId || !unlocked || remote === undefined) return;
    const server = remote.map((id) => String(id));
    if (!migrated.current) {
      migrated.current = true;
      const extra = favoriteIdsToPush(readFavoriteIds(userId), server);
      for (const id of extra) pending.current.set(id, true);
      for (const id of extra) {
        void quietVaultTestCall(() =>
          setFavorite(withVaultSession({ userId, loginId: id as Id<"vaultLogins">, on: true }, sessionToken)),
        ).catch(() => {
          pending.current.delete(id);
        });
      }
    }
    const next = applyRemoteFavorites(server, pending.current);
    setIds(next);
    writeFavoriteIds(userId, [...next]);
  }, [remote, userId, unlocked, setFavorite, sessionToken]);

  function setOn(loginId: string, on: boolean) {
    pending.current.set(loginId, on);
    setIds((prev) => {
      if (prev.has(loginId) === on) return prev;
      const next = new Set(prev);
      if (on) next.add(loginId);
      else next.delete(loginId);
      if (userId) writeFavoriteIds(userId, [...next]);
      return next;
    });
    if (!userId) return;
    void quietVaultTestCall(() =>
      setFavorite(withVaultSession({ userId, loginId: loginId as Id<"vaultLogins">, on }, sessionToken)),
    )
      .then(() => {
        if (pending.current.get(loginId) === on) pending.current.delete(loginId);
      })
      .catch(() => {
        pending.current.delete(loginId);
      });
  }

  return {
    ids,
    toggle: (loginId: string) => setOn(loginId, !ids.has(loginId)),
    forget: (loginId: string) => setOn(loginId, false),
  };
}
