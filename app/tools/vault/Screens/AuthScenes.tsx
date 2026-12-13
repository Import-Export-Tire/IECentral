"use client";

import { SetupSheet, UnlockSheet } from "../AuthGate";
import TireSpinner from "../TireSpinner";
import { otpauthUri } from "@/lib/vault/totp";
import { isVaultLockoutMessage } from "@/lib/vault/lockout";
import { vaultMfaBypassUi } from "@/lib/vault/bypass";
import type { VaultScene, VaultStatus } from "../App/types";

export function VaultLockedScenes({
  shown,
  leaving,
  pendingSecret,
  account,
  code,
  mfaError,
  status,
  onCode,
  onSetup,
  onUnlock,
  onSkip,
  closing,
}: {
  shown: VaultScene;
  leaving: boolean;
  pendingSecret: string;
  account: string;
  code: string;
  mfaError: string;
  status: VaultStatus | undefined;
  onCode: (value: string) => void;
  onSetup: () => void;
  onUnlock: () => void;
  onSkip?: () => void;
  closing: boolean;
}) {
  const skip = vaultMfaBypassUi() ? onSkip : undefined;
  return (
    <div className={`vault-scene${leaving ? " is-out" : shown === "boot" ? " is-boot" : ""}`} key={shown}>
      {shown === "boot" ? <TireSpinner label="Loading Password Vault" /> : null}
      {shown === "setup" && pendingSecret ? (
        <SetupSheet
          secret={pendingSecret}
          uri={otpauthUri(pendingSecret, account)}
          code={code}
          error={mfaError}
          onCode={onCode}
          onSubmit={onSetup}
          onSkip={skip}
        />
      ) : null}
      {shown === "unlock" ? (
        <UnlockSheet
          code={code}
          error={mfaError}
          locked={!!status?.codesLocked || isVaultLockoutMessage(mfaError)}
          onCode={onCode}
          onSubmit={onUnlock}
          onSkip={skip}
        />
      ) : null}
      {shown === "loading" ? (
        <TireSpinner label={closing ? "Closing vault…" : "Opening vault…"} />
      ) : null}
    </div>
  );
}
