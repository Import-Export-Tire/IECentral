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
  if (h.has("otpauth") && h.has("title")) return "Safari";
  if (h.has("grouping") && h.has("fav")) return "LastPass";
  if (h.has("group") && h.has("title") && h.has("url")) return "KeePass";
  if (h.has("username2") && h.has("otpsecret")) return "Dashlane";
  if ((h.has("name") && h.has("url") && h.has("username") && h.has("password")) || h.has("origin_url")) {
    return "Chrome, Edge, or Google Password Manager";
  }
  if (h.has("title") && (h.has("url") || h.has("website"))) return "1Password or Safari";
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
  if (raw.length >= 2 && raw[0] === 0x50 && raw[1] === 0x4b) {
    return { source: "", rows: [], error: "Unzip the export and upload the CSV or JSON inside." };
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
  const raw = String(source || "").toLowerCase();
  if (raw.includes("chrome") || raw.includes("edge") || raw.includes("google")) return "Chrome";
  if (raw.includes("bitwarden")) return "Bitwarden";
  if (raw.includes("firefox")) return "Firefox";
  if (raw.includes("safari")) return "Safari";
  if (raw.includes("lastpass")) return "LastPass";
  if (raw.includes("keepass")) return "KeePass";
  if (raw.includes("dashlane")) return "Dashlane";
  if (raw.includes("1password")) return "1Password";
  return "your password file";
}

export function friendlyParseError(error: string): string {
  const raw = String(error || "").trim();
  if (!raw) return "We could not read that file. Try exporting again from Chrome.";
  if (/encrypted Bitwarden/i.test(raw)) {
    return "That Bitwarden file is locked. Export again and turn off encryption.";
  }
  if (/Unzip/i.test(raw)) return "Open the zip folder first, then pick the file inside.";
  if (/web page or bookmarks/i.test(raw)) {
    return "That looks like bookmarks, not passwords. In Chrome, export passwords from Settings.";
  }
  if (/XML/i.test(raw)) return "That file type is not supported. Export passwords from Chrome instead.";
  if (/empty/i.test(raw)) return "That file is empty. Export again from Chrome and use the new file.";
  if (/does not look like a password export|not a password export|no column headers/i.test(raw)) {
    return "That is not a password file. Follow the Chrome steps below, then drop the file it downloads.";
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
