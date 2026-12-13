# Where Password Vault lives

```
Screens         app/tools/vault (tabs, unlock, import, Auth)
page.tsx        opens the vault, unlocks, saves
lib/vault/Models        login types, catalog, who can see what
lib/vault/Services      encryption, authenticator, this-browser session, import
convex/vault.ts         unlock, logins, passwords
convex/vaultCatalog.ts  General board
convex/vaultGate.ts     this-browser session
```

`page.tsx` holds session, unlock, import, and save. The other files under `app/tools/vault` draw the screens.

`lib/vault/*.ts` (the files sitting next to Models/ and Services/) just re-export so older imports still work.

## Model

```
login           Personal vs Shared vs General
catalog         company sections and slots
grants          who may see a General slot
access          menu.vault / vault.admin
history         field names in the change log (never the password value)
lockout         five bad codes
favorites       hearted logins
siteDesks       computers per warehouse
cameraSheet     NVR rows
```

## Services

```
crypto          AES-256-GCM
totp            authenticator
session         5-minute unlock
deviceSession   this-browser token
import          Chrome / password-manager file
bypass          localhost Skip only
```

## Backend

Jump around `vault.ts` with `MARK:`. Keep it one file — Convex uses the file name as the API. `vaultGate.ts` is unlock for this browser. `vaultCatalog.ts` is General.

## Tests

```
npm test
```
