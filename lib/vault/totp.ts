/** RFC 6238 TOTP. Same shape as IET Vault / Hub. Browser and Node Web Crypto. */

export const STEP = 30;
export const DIGITS = 6;
export const WINDOW = 1;
export const ISSUER = "IECentral Vault";

const ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function toBase32(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += ALPHABET[(value << (5 - bits)) & 31];
  return out;
}

export function fromBase32(secret: string): Uint8Array {
  const clean = String(secret || "")
    .trim()
    .replace(/ /g, "")
    .toUpperCase()
    .replace(/=+$/g, "");
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const idx = ALPHABET.indexOf(ch);
    if (idx < 0) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Uint8Array.from(out);
}

export function newSecret(): string {
  const bytes = new Uint8Array(20);
  crypto.getRandomValues(bytes);
  return toBase32(bytes);
}

function packStep(step: number): ArrayBuffer {
  const buf = new ArrayBuffer(8);
  new DataView(buf).setBigUint64(0, BigInt(step));
  return buf;
}

export async function codeAt(secret: string, step: number): Promise<string> {
  const keyBytes = fromBase32(secret);
  const key = await crypto.subtle.importKey(
    "raw",
    keyBytes as BufferSource,
    { name: "HMAC", hash: "SHA-1" },
    false,
    ["sign"],
  );
  const sig = new Uint8Array(await crypto.subtle.sign("HMAC", key, packStep(step)));
  const offset = sig[sig.length - 1] & 0x0f;
  const view = new DataView(sig.buffer, sig.byteOffset, sig.byteLength);
  const number = view.getUint32(offset) & 0x7fffffff;
  return String(number % 10 ** DIGITS).padStart(DIGITS, "0");
}

export function currentStep(now = Date.now() / 1000): number {
  return Math.floor(now / STEP);
}

export async function nowCode(secret: string, now?: number): Promise<string> {
  return codeAt(secret, currentStep(now));
}

export async function verify(
  secret: string,
  code: string,
  lastStep: number | null = null,
  now?: number,
): Promise<number | null> {
  const cleaned = String(code || "").replace(/ /g, "").trim();
  if (cleaned.length !== DIGITS || !/^\d+$/.test(cleaned)) return null;
  const base = currentStep(now);
  for (let delta = -WINDOW; delta <= WINDOW; delta += 1) {
    const step = base + delta;
    if (lastStep != null && step <= lastStep) continue;
    if ((await codeAt(secret, step)) === cleaned) return step;
  }
  return null;
}

export function otpauthUri(secret: string, account: string, issuer = ISSUER): string {
  const label = encodeURIComponent(`${issuer}:${account}`);
  return (
    `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent(issuer)}` +
    `&algorithm=SHA1&digits=${DIGITS}&period=${STEP}`
  );
}

export function prettySecret(secret: string): string {
  const s = String(secret || "");
  const parts = [];
  for (let i = 0; i < s.length; i += 4) parts.push(s.slice(i, i + 4));
  return parts.join(" ");
}
