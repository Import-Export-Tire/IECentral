import { isPersonal, isShared, type VaultLogin } from "./model";

const storageKey = (userId: string) => `iecentral-vault-favorites:${userId}`;

export function readFavoriteIds(userId: string): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(storageKey(userId));
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.filter((id) => typeof id === "string") : [];
  } catch {
    return [];
  }
}

export function writeFavoriteIds(userId: string, ids: string[]) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(storageKey(userId), JSON.stringify(ids));
}

/** Local hearts that are not on Convex yet. Push these on first unlock. */
export function favoriteIdsToPush(local: string[], remote: string[]): string[] {
  const have = new Set(remote);
  return [...new Set(local.filter((id) => typeof id === "string" && id && !have.has(id)))];
}

/** Server list plus in-flight heart toggles so the UI does not flicker. */
export function applyRemoteFavorites(
  remote: string[],
  pending: Iterable<readonly [string, boolean]>,
): Set<string> {
  const next = new Set(remote.filter((id) => typeof id === "string" && id));
  for (const [id, on] of pending) {
    if (on) next.add(id);
    else next.delete(id);
  }
  return next;
}

/** Personal and shared hearts only. Catalog slots already live on General. */
export function filterFavoriteLogins(items: VaultLogin[], ids: Set<string>, query: string): VaultLogin[] {
  const needle = query.trim().toLowerCase();
  return items
    .filter((item) => ids.has(item.id) && (isPersonal(item) || isShared(item)))
    .filter((item) => {
      if (!needle) return true;
      const hay = `${item.title} ${item.url} ${item.site || ""}`.toLowerCase();
      return hay.includes(needle);
    })
    .sort((a, b) => a.title.localeCompare(b.title));
}
