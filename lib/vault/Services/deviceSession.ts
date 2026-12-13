export const VAULT_SESSION_STORAGE_PREFIX = "iecentral-vault-session:";

const storageKey = (userId: string) => `${VAULT_SESSION_STORAGE_PREFIX}${userId}`;

export function vaultSessionStorageKeys(keys: Array<string | null | undefined>): string[] {
  return keys.filter((key): key is string => Boolean(key && key.startsWith(VAULT_SESSION_STORAGE_PREFIX)));
}

export function readVaultSessionToken(userId: string): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(storageKey(userId)) || "";
  } catch {
    return "";
  }
}

export function writeVaultSessionToken(userId: string, token: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(storageKey(userId), token);
  } catch {
    /* private mode */
  }
}

export function clearVaultSessionToken(userId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(storageKey(userId));
  } catch {
    /* private mode */
  }
}

/** Read every vault device token in this browser, then delete them. Sign-out uses this. */
export function takeVaultSessionTokens(): { userId: string; token: string }[] {
  if (typeof window === "undefined") return [];
  try {
    const keys = vaultSessionStorageKeys(
      Array.from({ length: window.localStorage.length }, (_, i) => window.localStorage.key(i)),
    );
    const found: { userId: string; token: string }[] = [];
    for (const key of keys) {
      const token = window.localStorage.getItem(key) || "";
      const id = key.slice(VAULT_SESSION_STORAGE_PREFIX.length);
      if (id && token) found.push({ userId: id, token });
    }
    for (const key of keys) window.localStorage.removeItem(key);
    return found;
  } catch {
    return [];
  }
}

export function withVaultSession<T extends object>(args: T, token: string): T & { sessionToken?: string } {
  if (!token) return args;
  return { ...args, sessionToken: token };
}
