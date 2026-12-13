# Password Vault security (for George)

Updated: 7 December 2026  
Product: IECentral → Tools → Password Vault (`/tools/vault`)  
Audience: George (Black and Round)  
This is a living list. It is updated when a new control ships.

Connor, Cassady, and Terry are Password Vault admins by default. Everyone else is **Basic** unless an admin sets them to **None**.

---

## What is in place today

1. **IECentral login first.** Vault is not a public page. You have to be signed into IECentral.
2. **Feature permission: Admin / Basic / None.** Users → Feature Permissions. Admin can edit General and reset authenticators. Basic opens the vault and sees the company catalog plus their own Personal/Shared. None cannot open Password Vault.
3. **Default is Basic, not None.** Only a Vault admin can set someone to None (for example an outside consultant).
4. **Authenticator (TOTP).** RFC 6238, six digits, 30-second step, one-step window. Issuer `IECentral Vault`. The same step cannot be reused (`lastTotpStep`).
5. **Passwords, usernames, notes, owner notes, and authenticator secrets encrypted at rest.** AES-256-GCM. New writes use `VAULT_ENCRYPTION_KEY` on Convex. If that is unset, Convex uses `EMAIL_ENCRYPTION_KEY`. Decrypt tries the vault key, then the email key. Opening a login encrypts leftover plaintext on that row. Auth → Encrypt leftover logins walks every login. Empty fields stay empty. Title and website stay plaintext so search still works.
6. **Personal logins stay personal.** A Vault admin cannot open another person’s Personal tab. Sharing is person-to-person, Read or Write.
7. **General is the company catalog.** Same layout for every Basic and Admin user, except Admin-only slots (below).
8. **History on each login.** Field names only (username, password, notes). The password *value* is never written to history.
9. **Idle and Lock are the same clock: 5 minutes.** The UI warns in the last 30 seconds. **Lock** and idle both kill *this browser’s* server session (`unlockedUntil` is no longer a 15-minute account-wide pass). Stay unlocked and activity extend *this* session, not every device.
10. **Lock kills this session.** It does not leave the API unlocked after the door closes.
11. **Wrong codes lock the authenticator.** Five consecutive bad TOTP codes. After that, Unlock is blocked until a Password Vault admin resets the authenticator from Auth. That reset does not show passwords.
12. **Unlock is bound to this browser.** A device session token is stored only in this browser. The server stores a hash, not the raw token. Laptop A unlocking does not unlock laptop B on the same account. Cap of eight live device sessions per person.
13. **Sensitive actions are logged** (General and Shared passwords only, never Personal):
    - Unlock on this browser
    - Failed unlock (wrong code is not stored; remaining tries are)
    - Opening a General or Shared login (password is in the field, even as dots)
    - Show password
    - Copy password
    - Lock every browser
    - Encrypt leftover logins (admin)
    - Admin authenticator reset
    - Admin / Basic / None changes on Users
    Admins can read that list on Auth → Security log.
14. **Admin-only General slots.** AWS, GitHub, Vercel, Netlify, Convex, GoDaddy/DNS, Scanner MDM, UniFi, and the HQ IT PC are hidden from Basic. Wi-Fi, doors, cameras, desk computers, selling portals, FedEx, JMK, Comcast, mailboxes, and vendor support stay Basic.
15. **ADP, QuickBooks, bank, and Microsoft 365 are not in General.** Payroll and accounting stay out of the catalog. If ADP came back it would be Admin-only.
16. **Skip MFA and Idle test buttons are localhost only.** Production does not show them. Server `000000` bypass is off unless `VAULT_MFA_BYPASS=1` (must never be on production).
17. **Name-confirm for authenticator reset.** Prevents accidental resets. Reset does not reveal that person’s vault passwords.
18. **Convex overlay text is stripped** so a failed code does not dump internal server errors onto the unlock screen.
19. **One login at a time in the browser.** Opening General does not decrypt the catalog. The list only has names, websites, and locations. Opening a row decrypts that one login. Closing the row drops it. Opening, show, and copy on General and Shared are logged.
20. **Sign out of IECentral kills this vault session.** Sidebar Sign out clears the browser token and asks the server to drop this device, same as Lock. Someone else using that PC, or you signing back in, has to unlock again.
21. **Deactivate or None kills every device session.** Turning the account off, or setting Password Vault to None, drops all `vaultSessions` for that person immediately. It does not wait for the five-minute timer.
22. **Lock every browser** (Auth). Kills every device session for you, or for someone an admin picks, without resetting the authenticator. Stolen laptop, phone still in your pocket: lock all, then unlock on the phone.
23. **Dedicated vault key.** `VAULT_ENCRYPTION_KEY` is a 32-byte AES-256 key that lives only in Convex env, not in the app or git. It is not the email key. See “The vault encryption key” below.

---

## The vault encryption key

Password Vault seals secrets with AES-256-GCM. The sealing key is a 32-byte random value stored only as the Convex environment variable `VAULT_ENCRYPTION_KEY` (64 hex characters). It is not in the frontend, not in git, and not in this file. Connor holds the value.

Until that variable is set, Convex falls back to `EMAIL_ENCRYPTION_KEY` (IMAP passwords and Zoom tokens). Decrypt tries the vault key first, then the email key, so older ciphertext still opens after the keys are split.

New writes use the vault key. Opening a login, or Auth → Encrypt leftover logins, rewrites plaintext usernames/notes and email-key ciphertext with the vault key. After that, an email-key leak does not open vault rows.

Connor sets `VAULT_ENCRYPTION_KEY` on the Convex deployment **when publishing this crypto**, not before. Setting a new key on the old backend would fail to open passwords already sealed with the email key.

---

## What we do not claim

- This is **not** zero-knowledge. The server can decrypt a login in order to show it after a valid unlock. It does not send every password to the tab.
- Unlock is **not** wired through Convex Auth; the client still passes `userId` the same way the rest of IECentral does.
- Titles and websites stay plaintext so people can search the list without opening every row.
- The live website (`www.iecentral.com/tools/vault`) is not the unpublished frontend. Decrypt-on-open, leftover encrypt, dedicated vault key, sign-out, deactivate/None session drop, device sessions, lockout, audit, and Admin-only catalog need a Convex publish from Connor (not a replace-all from this clone). Set `VAULT_ENCRYPTION_KEY` on Convex when that crypto is published, not before.

---

## Why each General password exists

Everyone-Basic is a product choice for **floor and office operations**. Cloud root, DNS, and deploy consoles are **Admin-only**. Payroll and bank are **not in the catalog**.

### Selling & office (Basic)

**Walmart supplier**  
Company Seller Center, not one person’s account. Warehouse and office use it in the selling day. Storefront, not cloud root.

**Amazon seller**  
Company Seller Central for listings and orders. Blast radius is marketplace operations, not AWS.

**eBay seller**  
Company seller login. Same class as the other marketplaces.

**Simple Tire**  
B2B tire portal used in the office and warehouses. Sales operations.

**FedEx Billing Online**  
Company freight billing. People who ship need invoices. This is a carrier portal, not the company bank.

### IT & hosting

**Scanner / MDM admin — Admin**  
One company MDM for the gun fleet, so it belongs on General. The console can lock or wipe scanners, so it is not Basic.

**JMK / ZTerm — Basic**  
Warehouse terminal on the floor. Shared plant login, not cloud admin.

**GoDaddy / DNS — Admin**  
Company domains. DNS takeover takes email and websites down.

**UniFi console — Admin**  
Network controller for every site. Site Wi-Fi keys stay Basic; the controller does not.

**Comcast business — Basic**  
ISP account for outages. Office managers already call Comcast. Not the UniFi console.

**GitHub — Admin**  
Company source and secrets.

**Netlify — Admin**  
Company hosting. A deploy replaces a live site.

**Vercel — Admin**  
IECentral production hosting. A deploy replaces the live app.

**Convex — Admin**  
IECentral live database and backend.

**AWS — Admin**  
Company cloud. Everyone-Basic would mean any Vault user could open AWS.

**Shared mailbox — Basic**  
info@ / sales@ style inboxes. Office work. Repeatable slots.

**Vendor support — Basic**  
Vendor portals the company shares. Support tickets, not payroll.

### Locations

**Site computer — Basic**  
Windows logins for desks at each warehouse and store. Empty slots stay so a new PC has a place. Whoever sits there needs the password. That is the point of General.

**IT PC (HQ) — Admin**  
Still a company PC, so it lives on General under HQ. That box holds admin tools, not a counter PC.

**Wi-Fi — Basic**  
Each building has a network key people need on day one. Company-wide on purpose. UniFi stays Admin.

**Door / alarm / gate — Basic**  
Staff have to open the building. PINs are per location.

**Camera / NVR — Basic**  
Each site’s cameras are a company system. Hide a person with None if they should not see cameras.

### Intentionally not in General

**ADP** — Payroll. Not a General slot. If it returned it would be Admin-only.  
**QuickBooks** — Accounting / bank-adjacent. Left out.  
**Microsoft 365** — Tenant admin is too broad for everyone-Basic.  
**Indeed** — Hiring, not a floor password.  
**ATD, TireTrack, IE Price** — Removed from the live catalog.

---

## How to answer “who saw AWS?”

1. AWS is Admin-only, so Basic users never get that row.
2. Security log (Auth, Vault admins): unlock, failed unlock, open/show/copy on AWS, lock every browser, plus who was set to Admin or None.
3. The login’s own change log also records open, show/copy, and field edits. The password value is not stored there.

Personal passwords are excluded from open/show/copy logging on purpose.

---

## Publish note for Connor

Do not `npx convex deploy` from `IECentral-vault`. That replace-all push can drop Scanner Fleet. Publish `vault` (including `loadSecrets`, `lockAllSessions`, `rewrapStoredSecrets`), `vaultCatalog`, and the `vaultSessions` / `vaultAudit` tables together with `keepModules` intact. After that publish, set `VAULT_ENCRYPTION_KEY` on the Convex deployment (64 hex chars, not the email key), then run Auth → Encrypt leftover logins. Until publish, localhost still talks to production Convex.
