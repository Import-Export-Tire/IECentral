/** AES-256-GCM for vault MFA secrets and login passwords. Browser and Convex Web Crypto. */

const IV_BYTES = 12;
const TAG_BYTES = 16;

function keyHex(): string {
  const hex = (process.env.VAULT_ENCRYPTION_KEY || process.env.EMAIL_ENCRYPTION_KEY || "").trim();
  if (hex.length !== 64 || !/^[a-f0-9]+$/i.test(hex)) {
    throw new Error("Vault encryption key is not set");
  }
  return hex;
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

function fromHex(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

export function isVaultCipher(value: string): boolean {
  if (!value) return false;
  const parts = value.split(":");
  if (parts.length !== 3) return false;
  const [iv, tag, data] = parts;
  return (
    iv.length === IV_BYTES * 2 &&
    tag.length === TAG_BYTES * 2 &&
    data.length > 0 &&
    /^[a-f0-9]+$/i.test(iv) &&
    /^[a-f0-9]+$/i.test(tag) &&
    /^[a-f0-9]+$/i.test(data)
  );
}

async function importKey(): Promise<CryptoKey> {
  const raw = fromHex(keyHex());
  return crypto.subtle.importKey("raw", raw as BufferSource, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function encryptSecret(plaintext: string): Promise<string> {
  if (!plaintext) return "";
  const key = await importKey();
  const iv = crypto.getRandomValues(new Uint8Array(IV_BYTES));
  const packed = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(plaintext)),
  );
  const tag = packed.slice(packed.length - TAG_BYTES);
  const data = packed.slice(0, packed.length - TAG_BYTES);
  return `${toHex(iv)}:${toHex(tag)}:${toHex(data)}`;
}

export async function decryptSecret(value: string): Promise<string> {
  if (!value) return "";
  if (!isVaultCipher(value)) return value;
  const [ivHex, tagHex, dataHex] = value.split(":");
  const key = await importKey();
  const iv = fromHex(ivHex);
  const tag = fromHex(tagHex);
  const data = fromHex(dataHex);
  const packed = new Uint8Array(data.length + tag.length);
  packed.set(data, 0);
  packed.set(tag, data.length);
  const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: iv as BufferSource }, key, packed);
  return new TextDecoder().decode(plain);
}
