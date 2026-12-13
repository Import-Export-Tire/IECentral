/** Parse browser / password-manager exports. Personal logins only. */

const MAX_ROWS = 2000;
const TITLE_MAX = 120;
const SKIP_SCHEMES = new Set([
  "android",
  "chrome",
  "ms-browser-extension",
  "moz-extension",
  "edge",
  "about",
  "brave",
  "opera",
  "safari",
]);
const TITLE_KEYS = ["name", "title", "account", "item_name", "account_name"];
const URL_KEYS = [
  "url",
  "login_uri",
  "uri",
  "website",
  "web_site",
  "hostname",
  "login_url",
  "origin_url",
  "origin",
  "web_address",
];
const USER_KEYS = [
  "username",
  "login_username",
  "user_name",
  "user",
  "login",
  "login_name",
  "email",
  "login_id",
];
const PASS_KEYS = ["password", "login_password", "passwd", "pwd", "pass", "secret"];
const NOTE_KEYS = ["note", "notes", "extra", "comments", "comment", "remark"];

export type ImportRow = {
  title: string;
  username: string;
  url: string;
  password: string;
  notes: string;
};

export type ParseResult = {
  source: string;
  rows: ImportRow[];
  error: string;
};

export type ImportKind = "browser" | "manager";

export type ImportSource = {
  id: string;
  label: string;
  kind: ImportKind;
  files: string;
  steps: string[];
  hint: string;
};

export const IMPORT_SOURCES: ImportSource[] = [
  {
    id: "chrome",
    label: "Chrome",
    kind: "browser",
    files: "CSV",
    hint: "Google Password Manager uses the same file.",
    steps: [
      "Open Chrome on this computer.",
      "Three dots → Passwords and autofill → Google Password Manager.",
      "Open Settings (gear), then Export passwords → Download file.",
      "Windows may ask for your PIN. Drop the downloaded file here as-is.",
    ],
  },
  {
    id: "edge",
    label: "Edge",
    kind: "browser",
    files: "CSV",
    hint: "Same idea as Chrome, inside Edge settings.",
    steps: [
      "Open Microsoft Edge.",
      "Settings → Profiles → Passwords.",
      "Open the menu next to Saved passwords and choose Export passwords.",
      "Confirm with Windows Hello if asked, then drop the CSV here.",
    ],
  },
  {
    id: "firefox",
    label: "Firefox",
    kind: "browser",
    files: "CSV",
    hint: "Export from about:logins. Do not use a Firefox backup zip.",
    steps: [
      "Open Firefox.",
      "Menu → Passwords, or go to about:logins.",
      "Open the ••• menu → Export Passwords, then confirm.",
      "Drop the CSV Firefox saves. Leave it as a CSV.",
    ],
  },
  {
    id: "safari",
    label: "Safari / Apple Passwords",
    kind: "browser",
    files: "CSV",
    hint: "On newer Macs this lives in the Passwords app.",
    steps: [
      "On a Mac, open Passwords, or Safari → Settings → Passwords.",
      "File → Export All Passwords, or the ••• menu → Export Passwords.",
      "Enter your Mac password when asked.",
      "Drop the CSV here. Do not email it or convert it.",
    ],
  },
  {
    id: "brave",
    label: "Brave",
    kind: "browser",
    files: "CSV",
    hint: "Brave Password Manager export is a CSV.",
    steps: [
      "Open Brave.",
      "Settings → Autofill and passwords → Password Manager.",
      "Open the menu next to Saved passwords → Export passwords.",
      "Drop the CSV Brave downloads.",
    ],
  },
  {
    id: "opera",
    label: "Opera",
    kind: "browser",
    files: "CSV",
    hint: "Opera’s password manager exports a CSV.",
    steps: [
      "Open Opera.",
      "Settings → Privacy & security → Password Manager.",
      "Open the menu next to Saved passwords → Export passwords.",
      "Drop the CSV Opera downloads.",
    ],
  },
  {
    id: "1password",
    label: "1Password",
    kind: "manager",
    files: "CSV",
    hint: "Use CSV. If you get a .1pux zip, unzip it and drop the CSV inside.",
    steps: [
      "Open 1Password on a computer.",
      "File → Export, and pick the vault or All Items.",
      "Choose CSV (not an encrypted or 1PUX-only export unless you unzip it).",
      "Drop that file here as it saved.",
    ],
  },
  {
    id: "bitwarden",
    label: "Bitwarden",
    kind: "manager",
    files: "CSV or JSON",
    hint: "JSON is fine if encryption is off.",
    steps: [
      "Open the Bitwarden web vault or desktop app.",
      "Tools → Export vault.",
      "Pick CSV, or JSON with encryption turned off.",
      "Drop that file here. Encrypted JSON will not work.",
    ],
  },
  {
    id: "lastpass",
    label: "LastPass",
    kind: "manager",
    files: "CSV",
    hint: "LastPass may show the passwords in a tab. Save that page as a CSV.",
    steps: [
      "Open LastPass.",
      "Advanced Options → Export.",
      "Confirm with your master password.",
      "Save the CSV (or the page LastPass opens) and drop that file here.",
    ],
  },
  {
    id: "dashlane",
    label: "Dashlane",
    kind: "manager",
    files: "CSV",
    hint: "Export from the Dashlane desktop or web app.",
    steps: [
      "Open Dashlane.",
      "Settings → Export data.",
      "Choose CSV for logins / passwords.",
      "Drop the CSV here. Do not use a locked Dashlane backup.",
    ],
  },
  {
    id: "nordpass",
    label: "NordPass",
    kind: "manager",
    files: "CSV",
    hint: "NordPass desktop can export a CSV of passwords.",
    steps: [
      "Open NordPass on a computer.",
      "Settings → Export data, or Profile → Export.",
      "Choose CSV and confirm with your master password.",
      "Drop the CSV here.",
    ],
  },
  {
    id: "keeper",
    label: "Keeper",
    kind: "manager",
    files: "CSV",
    hint: "Export as CSV, not Keeper’s own backup format.",
    steps: [
      "Open Keeper on a computer.",
      "Settings → Export.",
      "Choose CSV for passwords.",
      "Drop the CSV here.",
    ],
  },
];

export function sourceById(id: string | null | undefined): ImportSource | undefined {
  if (!id) return undefined;
  return IMPORT_SOURCES.find((source) => source.id === id);
}

export function siteKey(url: string): string {
  let raw = String(url || "").trim();
  if (!raw) return "";
  if (!raw.includes("://")) raw = "https://" + raw;
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return "";
  }
  const scheme = (parsed.protocol || "").replace(":", "").toLowerCase();
  if (SKIP_SCHEMES.has(scheme)) return "";
  let host = (parsed.hostname || "").toLowerCase();
  if (host.startsWith("www.")) host = host.slice(4);
  return host;
}

function normHeader(name: string): string {
  return String(name || "")
    .replace(/^\uFEFF/, "")
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
}

function cell(row: Record<string, string>, keys: string[]): string {
  for (const key of keys) {
    const value = row[key];
    if (value != null && String(value).trim()) return String(value).trim();
  }
  return "";
}

function firstHttpUrl(raw: string): string {
  for (const part of String(raw || "").split(/[\s,]+/)) {
    const bit = part.trim();
    if (!bit) continue;
    const key = siteKey(bit);
    if (key) return bit.includes("://") ? bit : "https://" + bit;
  }
  return "";
}

function titleFor(name: string, url: string, username: string): string {
  let title = String(name || "").trim() || siteKey(url) || String(username || "").trim() || "Imported login";
  if (title.length > TITLE_MAX) return title.slice(0, TITLE_MAX).trimEnd();
  return title;
}

export function rowFromCells(title: string, username: string, url: string, password: string, notes: string): ImportRow | null {
  const rawUrl = String(url || "").trim();
  const cleanUrl = firstHttpUrl(rawUrl);
  if (rawUrl && rawUrl.includes("://") && !cleanUrl) return null;
  const nextTitle = titleFor(title, cleanUrl, username);
  const nextPassword = String(password || "").trim();
  if (!nextPassword) return null;
  if (!cleanUrl && !nextTitle) return null;
  return {
    title: nextTitle,
    username: String(username || "").trim(),
    url: cleanUrl,
    password: nextPassword,
    notes: String(notes || "").trim(),
  };
}

export function detectSource(headers: Iterable<string> | Set<string>): string {
  const h = headers instanceof Set ? headers : new Set(headers);
  if (h.has("httprealm") || h.has("formactionorigin")) return "Firefox";
  if (h.has("login_uri") || h.has("login_username")) return "Bitwarden";
  if (h.has("grouping") && h.has("fav")) return "LastPass";
  if (h.has("group") && h.has("title") && (h.has("url") || h.has("website"))) return "KeePass";
  if (h.has("username2") && h.has("otpsecret")) return "Dashlane";
  if (h.has("otpauth") && h.has("title") && (h.has("favorite") || h.has("archived") || h.has("tags"))) {
    return "1Password";
  }
  if (h.has("otpauth") && h.has("title")) return "Safari / Apple Passwords";
  if (h.has("title") && h.has("login") && h.has("website")) return "Keeper";
  if ((h.has("name") && h.has("url") && h.has("username") && h.has("password")) || h.has("origin_url")) {
    return "Chrome";
  }
  if (h.has("title") && (h.has("url") || h.has("website"))) return "1Password";
  return "password manager";
}

function csvDelimiter(text: string): string {
  const header = text.split(/\r?\n/)[0] || "";
  if ((header.match(/,/g) || []).length >= 2) return ",";
  if ((header.match(/;/g) || []).length >= 2) return ";";
  if ((header.match(/\t/g) || []).length >= 2) return "\t";
  return ",";
}

function parseCsvRecords(text: string, delim: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cur = "";
  let inQ = false;
  const pushCell = () => {
    row.push(cur);
    cur = "";
  };
  const pushRow = () => {
    rows.push(row);
    row = [];
  };
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (inQ) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          cur += '"';
          i += 1;
        } else inQ = false;
      } else cur += c;
    } else if (c === '"') inQ = true;
    else if (c === delim) pushCell();
    else if (c === "\n") {
      pushCell();
      pushRow();
    } else if (c === "\r") {
      /* skip */
    } else cur += c;
  }
  if (cur.length || row.length) {
    pushCell();
    pushRow();
  }
  return rows.filter((r) => r.some((cellValue) => String(cellValue).trim()));
}

function parseCsv(text: string): ParseResult {
  const delim = csvDelimiter(text);
  const records = parseCsvRecords(text, delim);
  if (!records.length) return { source: "", rows: [], error: "That file has no column headers." };
  const fieldnames = records[0].map(normHeader);
  if (!fieldnames.some((h) => PASS_KEYS.includes(h))) {
    return { source: "", rows: [], error: "That file does not look like a password export." };
  }
  const source = detectSource(new Set(fieldnames));
  const rows: ImportRow[] = [];
  for (const rec of records.slice(1)) {
    const mapped: Record<string, string> = {};
    fieldnames.forEach((h, i) => {
      mapped[h] = rec[i] ?? "";
    });
    const kind = String(mapped.type || "").trim().toLowerCase();
    if (kind && !["login", "1", "password"].includes(kind)) continue;
    const item = rowFromCells(
      cell(mapped, TITLE_KEYS),
      cell(mapped, USER_KEYS),
      cell(mapped, URL_KEYS),
      cell(mapped, PASS_KEYS),
      cell(mapped, NOTE_KEYS),
    );
    if (item) rows.push(item);
    if (rows.length >= MAX_ROWS) break;
  }
  return { source, rows, error: "" };
}

function bitwardenItem(item: Record<string, unknown>): ImportRow | null {
  if (Number(item.type || 0) !== 1) return null;
  const login = (item.login && typeof item.login === "object" ? item.login : {}) as Record<string, unknown>;
  const uris = Array.isArray(login.uris) ? login.uris : [];
  let url = "";
  for (const entry of uris) {
    if (entry && typeof entry === "object") url = firstHttpUrl(String((entry as { uri?: string }).uri || ""));
    else if (typeof entry === "string") url = firstHttpUrl(entry);
    if (url) break;
  }
  return rowFromCells(
    String(item.name || ""),
    String(login.username || ""),
    url,
    String(login.password || ""),
    String(item.notes || ""),
  );
}

function parseJson(text: string): ParseResult {
  let payload: unknown;
  try {
    payload = JSON.parse(text);
  } catch {
    return { source: "", rows: [], error: "That file is not a password export we recognize." };
  }
  if (payload && typeof payload === "object" && !Array.isArray(payload) && (payload as { encrypted?: boolean }).encrypted) {
    return { source: "", rows: [], error: "That looks like an encrypted Bitwarden export. Export an unencrypted CSV or JSON." };
  }
  let items: unknown[] = [];
  let source = "password manager";
  if (payload && typeof payload === "object" && !Array.isArray(payload) && Array.isArray((payload as { items?: unknown[] }).items)) {
    items = (payload as { items: unknown[] }).items;
    source = "Bitwarden";
  } else if (Array.isArray(payload)) {
    items = payload;
  } else {
    return { source: "", rows: [], error: "That file is not a password export we recognize." };
  }
  const rows: ImportRow[] = [];
  for (const item of items) {
    if (!item || typeof item !== "object") continue;
    const rec = item as Record<string, unknown>;
    const parsed =
      "login" in rec
        ? bitwardenItem(rec)
        : rowFromCells(
            String(rec.name || rec.title || ""),
            String(rec.username || ""),
            String(rec.url || rec.uri || ""),
            String(rec.password || ""),
            String(rec.note || rec.notes || ""),
          );
    if (parsed) rows.push(parsed);
    if (rows.length >= MAX_ROWS) break;
  }
  return { source, rows, error: "" };
}

function decodeBytes(data: Uint8Array): string {
  for (const encoding of ["utf-8", "utf-16le"] as const) {
    try {
      const text = new TextDecoder(encoding).decode(data).replace(/^\uFEFF/, "");
      if (text.trim()) return text;
    } catch {
      /* next */
    }
  }
  return new TextDecoder("utf-8").decode(data).replace(/^\uFEFF/, "");
}

export function parseExport(data: string | Uint8Array | ArrayBuffer): ParseResult {
  const raw = typeof data === "string" ? new TextEncoder().encode(data) : data instanceof Uint8Array ? data : new Uint8Array(data);
  if (raw.length >= 4 && raw[0] === 0x03 && raw[1] === 0xd9 && raw[2] === 0xa2 && raw[3] === 0x9a) {
    return { source: "KeePass", rows: [], error: "That is a KeePass database. Export a CSV from KeePass, then drop that file." };
  }
  if (raw.length >= 2 && raw[0] === 0x50 && raw[1] === 0x4b) {
    return { source: "", rows: [], error: "Unzip the export and drop the CSV or JSON inside. Do not convert it to another format." };
  }
  const text = decodeBytes(raw).trim();
  if (!text) return { source: "", rows: [], error: "That file is empty." };
  const stripped = text.replace(/^\s+/, "");
  const lower = stripped.slice(0, 40).toLowerCase();
  if (lower.startsWith("<!doctype") || lower.startsWith("<html")) {
    return { source: "", rows: [], error: "That looks like a web page or bookmarks file. Export a CSV from the password manager." };
  }
  if (stripped.startsWith("<?xml") || lower.startsWith("<xml")) {
    return { source: "", rows: [], error: "That looks like an XML export. Save a CSV from the password manager instead." };
  }
  if (stripped.startsWith("{") || stripped.startsWith("[")) return parseJson(text);
  return parseCsv(text);
}

export function existingSets(rows: Array<{ title?: string; username?: string; url?: string; members?: number; team?: boolean }>) {
  const teamHosts = new Set<string>();
  const teamTitles = new Set<string>();
  const personal = new Set<string>();
  for (const row of rows) {
    const host = siteKey(row.url || "");
    const title = String(row.title || "").trim().toLowerCase();
    const user = String(row.username || "").trim().toLowerCase();
    const members = Number(row.members ?? (row.team ? 2 : 1));
    if (members > 1) {
      if (host) teamHosts.add(host);
      if (title) teamTitles.add(title);
    } else {
      personal.add(`${host}\t${user}`);
    }
  }
  return { teamHosts, teamTitles, personal };
}

export function classify(
  item: ImportRow,
  teamHosts: Set<string>,
  teamTitles: Set<string>,
  personal: Set<string>,
  seen: Set<string>,
): "import" | "team" | "exists" {
  const host = siteKey(item.url);
  const title = item.title.trim().toLowerCase();
  const key = `${host}\t${item.username.trim().toLowerCase()}`;
  if (host && teamHosts.has(host)) return "team";
  if (title && teamTitles.has(title)) return "team";
  if (personal.has(key) || seen.has(key)) return "exists";
  return "import";
}

export function plan(
  rows: ImportRow[],
  teamHosts: Set<string>,
  teamTitles: Set<string>,
  personal: Set<string>,
) {
  const seen = new Set<string>();
  const buckets: Record<"import" | "team" | "exists", ImportRow[]> = { import: [], team: [], exists: [] };
  for (const item of rows) {
    const decision = classify(item, teamHosts, teamTitles, personal, seen);
    buckets[decision].push(item);
    if (decision === "import") seen.add(`${siteKey(item.url)}\t${item.username.trim().toLowerCase()}`);
  }
  return buckets;
}

export function friendlySource(source: string): string {
  const raw = String(source || "").trim();
  if (!raw) return "your password file";
  const lower = raw.toLowerCase();
  const hit = IMPORT_SOURCES.find(
    (sourceRow) => sourceRow.id === lower || sourceRow.label.toLowerCase() === lower,
  );
  if (hit) return hit.label;
  if (lower.includes("bitwarden")) return "Bitwarden";
  if (lower.includes("firefox")) return "Firefox";
  if (lower.includes("safari") || lower.includes("apple")) return "Safari / Apple Passwords";
  if (lower.includes("lastpass")) return "LastPass";
  if (lower.includes("keepass")) return "KeePass";
  if (lower.includes("dashlane")) return "Dashlane";
  if (lower.includes("nordpass")) return "NordPass";
  if (lower.includes("proton")) return "Proton Pass";
  if (lower.includes("keeper")) return "Keeper";
  if (lower.includes("roboform")) return "RoboForm";
  if (lower.includes("1password")) return "1Password";
  if (lower.includes("brave")) return "Brave";
  if (lower.includes("opera")) return "Opera";
  if (lower.includes("edge")) return "Edge";
  if (lower.includes("chrome") || lower.includes("google")) return "Chrome";
  return raw === "password manager" ? "your password file" : raw;
}

export function friendlyParseError(error: string, source = ""): string {
  const origin = friendlySource(source);
  const named = origin !== "your password file";
  const raw = String(error || "").trim();
  if (!raw) {
    return named
      ? `We could not read that file. Export again from ${origin} and drop the new file.`
      : "We could not read that file. Export again and drop the new file.";
  }
  if (/encrypted Bitwarden/i.test(raw)) {
    return "That Bitwarden file is locked. Export again and turn off encryption.";
  }
  if (/KeePass database/i.test(raw)) {
    return "That is a KeePass database. Export a CSV from KeePass or KeePassXC, then drop that file.";
  }
  if (/Unzip/i.test(raw)) {
    return "Open the zip first, then drop the CSV or JSON inside. You do not need to convert it.";
  }
  if (/web page or bookmarks/i.test(raw)) {
    return named
      ? `That looks like bookmarks, not passwords. Export passwords from ${origin}.`
      : "That looks like bookmarks, not passwords. Export passwords, not bookmarks.";
  }
  if (/XML/i.test(raw)) {
    return named
      ? `That XML file is not a password export we can read. Export a CSV from ${origin}.`
      : "That XML file is not a password export we can read. Export a CSV instead.";
  }
  if (/empty/i.test(raw)) {
    return named
      ? `That file is empty. Export again from ${origin} and drop the new file.`
      : "That file is empty. Export again and drop the new file.";
  }
  if (/does not look like a password export|not a password export|no column headers/i.test(raw)) {
    return named
      ? `That is not a password file. Follow the ${origin} steps, then drop the file it saves.`
      : "That is not a password file. Pick where it came from, then drop the file that app saved.";
  }
  return raw;
}

export function summarize(source: string, imported: number, skippedTeam: number, skippedExists: number): string {
  const origin = friendlySource(source);
  const bits = [];
  if (imported) {
    bits.push(`Added ${imported} password${imported === 1 ? "" : "s"} from ${origin} to your Vault.`);
  } else {
    bits.push("Nothing new to add. Those passwords are already in your Vault, or they belong to a company login.");
  }
  if (skippedExists) {
    bits.push(`Skipped ${skippedExists} you already have.`);
  }
  if (skippedTeam) {
    bits.push(`Left ${skippedTeam} company login${skippedTeam === 1 ? "" : "s"} alone.`);
  }
  return bits.join(" ");
}
