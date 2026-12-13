# Password Vault

Tools → **Password Vault** (`/tools/vault`). This is IECentral Password Vault, not the old API-key list.

Where the files live: [ARCHITECTURE.md](ARCHITECTURE.md).

Same idea as Scanner Fleet under Equipment: the menu group is Tools, the URL is under `/tools`, and Settings does not own this page. `/tools/credentials` and `/settings/credentials` redirect here.

## Accounts

IECentral login is the only account. No second username. Anyone who can open the vault already signed into IECentral. Each of those people has their own authenticator. Personal logins stay on their row. Shared logins go to the people you pick, with Read or Write, not to every vault user.

Access is two Feature Permissions on the Users page:

- **Password Vault** (`menu.vault`) — open Password Vault. Regular view is your own logins plus ones people shared with you. Super admin has this by default. Grant it to anyone else the same way as other Tools.
- **Password Vault Admin** (`vault.admin`) — edit the company catalog and reset authenticators. Connor Hill, Cassady Harris, and Terry Myers have this by default. Personal logins stay private even from Password Vault admins.

A Password Vault admin still unlocks with their own authenticator. You only see logins you own or that were shared with you.

## Data

Four Convex tables:

- `vaultMfa` — one authenticator secret per user, stored encrypted, plus when they last unlocked
- `vaultLogins` — title, username, url, encrypted password, notes, owner, optional catalog `kind` and `site`

Password Vault admins get a company catalog on the General tab, plus Personal and Shared lists. Add and delete work the same way as the email cutover app: **+** opens a modal to add a section (or a type inside a section). **−** turns on delete mode, then **Delete** asks “Are you sure you want to delete …?” Saved passwords are not deleted when you take a section or type off the board; they stay on Personal or Shared. Empty cells stay empty until someone saves a real login. Printers and copiers stay on Scanner Fleet, not here.

Catalog layout tables: `vaultCatalogState`, `vaultCatalogSections`, `vaultCatalogItems`. The starter Selling & office / IT & hosting / Stores layout is used until an admin first edits it.
- `vaultShares` — who else can see a login, and whether they have Read or Write
- `vaultHistory` — who changed a login. Summaries name the field, never the password value

The old `credentials` table is still for API keys and deploy keys. The vault does not write there anymore.

Passwords, usernames, notes, and authenticator secrets are AES-256-GCM. Convex seals new values with `VAULT_ENCRYPTION_KEY`. If that is unset, it uses `EMAIL_ENCRYPTION_KEY`. Decrypt tries the vault key first, then the email key, so leftover ciphertext still opens after you split the keys. Opening a login (or Auth → Encrypt leftover logins) rewrites plaintext and email-key ciphertext with the vault key.

Do not set `VAULT_ENCRYPTION_KEY` on production Convex until that decrypt-fallback is published. A new key with the old backend would fail to open passwords sealed with the email key.

Convex checks `menu.vault` or `vault.admin`, checks the authenticator is unlocked, then returns logins you own plus logins shared with you. Password Vault admins do not get other people's personal passwords. Owner can edit, delete, and change who has access. Write can change the login. Read can view and copy.

Unlock lasts 15 minutes on the server. Locking clears that.

Password Vault admins can reset someone else's authenticator after they unlock their own.

## Testing bypass

On localhost the setup and unlock screens have **Skip authenticator (testing)**. Tap it to unlock without a phone. It does not run on page load — reload still shows Enter Code if you locked, so you can test the real authenticator flow. www.iecentral.com does not show the button.

A server-side `000000` code exists only if Convex env `VAULT_MFA_BYPASS=1`. Do not set that on production.

## Flow

1. First open enrolls the authenticator. Later visits unlock with the 6 numbers.
2. Personal logins are only yours. Shared logins are only for the people you add, with Read or Write.
3. Add from Chrome: drop the file Chrome downloads. Personal passwords go in your list. Company logins and ones you already have are skipped.

## Local preview

This folder is the standalone `feat/vault` clone. From `C:\Users\chill\Dev\Projects\IECentral-vault`:

```bash
npm run dev
```

The new tables exist in the code. They are not in production Convex until someone deploys Convex from a logged-in CLI:

```bash
npx convex deploy --yes
```

Set `CONVEX_DEPLOYMENT` first. After this crypto is published, set `VAULT_ENCRYPTION_KEY` on that deployment (64-character hex, different from `EMAIL_ENCRYPTION_KEY`). That is separate from a GitHub PR. Do not push this clone. Do not prod-deploy from this folder.

This branch does not push from here. Publish `feat/vault` yourself, the same way as `feat/scanner-fleet`.
