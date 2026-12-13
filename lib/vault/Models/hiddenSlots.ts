const STORAGE_KEY = "iecentral-vault-hidden-slots";

export function hideKey(kind: string, site?: string) {
  return site ? `${kind}::${site}` : kind;
}

export function readHiddenSlots(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(STORAGE_KEY) || "[]") as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((row): row is string => typeof row === "string");
  } catch {
    return [];
  }
}

export function writeHiddenSlots(keys: string[]) {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify([...new Set(keys)]));
}

export function addHiddenSlot(kind: string, site?: string) {
  const key = hideKey(kind, site);
  writeHiddenSlots([...readHiddenSlots(), key]);
  return key;
}
