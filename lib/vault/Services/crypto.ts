/** AES-256-GCM for vault MFA secrets, passwords, usernames, and notes. Browser and Convex Web Crypto. */

const IV_BYTES = 12;
const TAG_BYTES = 16;

function readKeyHex(raw: string | undefined): string {
  const hex = (raw || "").trim();
  if (hex.length !== 64 || !/^[a-f0-9]+$/i.test(hex)) return "";
  return hex;
}

function vaultKeyHex(): string {
  return readKeyHex(process.env.VAULT_ENCRYPTION_KEY);
}

function emailKeyHex(): string {
  return readKeyHex(process.env.EMAIL_ENCRYPTION_KEY);
}

/** Seal with the vault key when set, otherwise the email key. */
function encryptKeyHex(): string {
  const hex = vaultKeyHex() || emailKeyHex();
  if (!hex) throw new Error("Vault encryption key is not set");
  return hex;
}

export function vaultUsesDedicatedKey(): boolean {
  return Boolean(vaultKeyHex());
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

async function importKeyFromHex(hex: string): Promise<CryptoKey> {
  const raw = fromHex(hex);
  return crypto.subtle.importKey("raw", raw as BufferSource, "AES-GCM", false, ["encrypt", "decrypt"]);
}

async function decryptWithKeyHex(value: string, hex: string): Promise<string | null> {
  try {
    const [ivHex, tagHex, dataHex] = value.split(":");
    const key = await importKeyFromHex(hex);
    const iv = fromHex(ivHex);
    const tag = fromHex(tagHex);
    const data = fromHex(dataHex);
    const packed = new Uint8Array(data.length + tag.length);
    packed.set(data, 0);
    packed.set(tag, data.length);
    const plain = await crypto.subtle.decrypt({ name: "AES-GCM", iv: iv as BufferSource }, key, packed);
    return new TextDecoder().decode(plain);
  } catch {
    return null;
  }
}

export async function encryptSecret(plaintext: string): Promise<string> {
  if (!plaintext) return "";
  const key = await importKeyFromHex(encryptKeyHex());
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
  const vault = vaultKeyHex();
  const email = emailKeyHex();
  if (vault) {
    const plain = await decryptWithKeyHex(value, vault);
    if (plain !== null) return plain;
  }
  if (email && email !== vault) {
    const plain = await decryptWithKeyHex(value, email);
    if (plain !== null) return plain;
  }
  throw new Error("Could not decrypt vault secret");
}

/** Plaintext leftover, or ciphertext still sealed with the email key after the vault key exists. */
export async function secretNeedsRewrap(stored: string): Promise<boolean> {
  if (!stored) return false;
  if (!isVaultCipher(stored)) return true;
  const vault = vaultKeyHex();
  if (!vault) return false;
  if ((await decryptWithKeyHex(stored, vault)) !== null) return false;
  const email = emailKeyHex();
  if (email && email !== vault && (await decryptWithKeyHex(stored, email)) !== null) return true;
  return false;
}

export async function rewrapSecret(stored: string): Promise<{ value: string; changed: boolean }> {
  if (!stored) return { value: "", changed: false };
  if (!(await secretNeedsRewrap(stored))) return { value: stored, changed: false };
  const next = await encryptSecret(await decryptSecret(stored));
  return { value: next, changed: next !== stored };
}

export type VaultLoginSecrets = {
  username: string;
  password: string;
  notes: string;
  ownerNotes: string;
};

export const EMPTY_VAULT_SECRETS: VaultLoginSecrets = {
  username: "",
  password: "",
  notes: "",
  ownerNotes: "",
};

/** Password and notes stay off the list. Username is decrypted for collapsed rows. */
export function listLoginSecrets(): VaultLoginSecrets {
  return { ...EMPTY_VAULT_SECRETS };
}

/** List payload with the username filled in. Password and notes stay empty. */
export async function listLoginFields(row: Pick<VaultLoginSecrets, "username">): Promise<VaultLoginSecrets> {
  let username = "";
  try {
    username = row.username ? await decryptSecret(row.username) : "";
  } catch {
    username = "";
  }
  return { ...EMPTY_VAULT_SECRETS, username };
}

export function listPayloadHasSecrets(row: Partial<VaultLoginSecrets> | null | undefined): boolean {
  if (!row) return false;
  return Boolean(row.password || row.notes || row.ownerNotes);
}

export async function encryptLoginSecrets(fields: VaultLoginSecrets): Promise<VaultLoginSecrets> {
  return {
    username: await encryptSecret(fields.username.trim()),
    password: await encryptSecret(fields.password.trim()),
    notes: await encryptSecret(fields.notes.trim()),
    ownerNotes: await encryptSecret(fields.ownerNotes.trim()),
  };
}

export async function decryptLoginSecrets(fields: VaultLoginSecrets): Promise<VaultLoginSecrets> {
  return {
    username: await decryptSecret(fields.username),
    password: await decryptSecret(fields.password),
    notes: await decryptSecret(fields.notes),
    ownerNotes: await decryptSecret(fields.ownerNotes),
  };
}

export async function rewrapLoginSecrets(
  fields: VaultLoginSecrets,
): Promise<{ fields: VaultLoginSecrets; changed: boolean }> {
  const username = await rewrapSecret(fields.username);
  const password = await rewrapSecret(fields.password);
  const notes = await rewrapSecret(fields.notes);
  const ownerNotes = await rewrapSecret(fields.ownerNotes);
  return {
    fields: {
      username: username.value,
      password: password.value,
      notes: notes.value,
      ownerNotes: ownerNotes.value,
    },
    changed: username.changed || password.changed || notes.changed || ownerNotes.changed,
  };
}
