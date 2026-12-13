/** Extra Drop files saved next to the archives. Overlay only. Does not rewrite daily JSON. */
import fs from "fs";
import path from "path";
import { DOCS_DIR, knownClaimNumbers } from "./archives";
import type { AddedFile, DropSlot } from "./integrate";

export const ADDITIONS_FILE = path.join(DOCS_DIR, "tire-profit-additions.json");

const SLOTS = new Set<DropSlot>(["oea", "fedex", "fees", "claims"]);

function isAdded(value: unknown): value is AddedFile {
  if (!value || typeof value !== "object") return false;
  const row = value as AddedFile;
  return SLOTS.has(row.slot) && typeof row.id === "string" && typeof row.name === "string" && Array.isArray(row.days);
}

export function readAdditions(): AddedFile[] {
  if (!fs.existsSync(ADDITIONS_FILE)) return [];
  try {
    const parsed = JSON.parse(fs.readFileSync(ADDITIONS_FILE, "utf8"));
    const files = Array.isArray(parsed) ? parsed : [];
    return files.filter(isAdded);
  } catch {
    return [];
  }
}

export function writeAdditions(files: AddedFile[]): void {
  fs.writeFileSync(ADDITIONS_FILE, JSON.stringify(files));
}

export function claimNumbersToSkip(existing: AddedFile[] = readAdditions()): Set<string> {
  const skip = new Set(knownClaimNumbers());
  existing.forEach((file) => file.claimNumbers?.forEach((id) => skip.add(id)));
  return skip;
}
