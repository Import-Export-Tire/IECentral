import type { Id } from "@/convex/_generated/dataModel";
import type { Scope } from "@/lib/vault/model";

export type VaultView = "list" | "import" | "auth";
export type VaultScene = "boot" | "setup" | "unlock" | "loading" | "vault";
export type VaultScope = Scope;

export type VaultStatus = {
  access: boolean;
  enrolled: boolean;
  unlocked: boolean;
  codesLocked?: boolean;
  isAdmin: boolean;
  canReset: boolean;
};

export type VaultPerson = { id: Id<"users">; name: string; email: string };

export type VaultEnrolledPerson = VaultPerson & {
  enrolledAt: number;
  isYou: boolean;
  codesLocked: boolean;
};

export function issuedSessionToken(result: unknown): string {
  if (!result || typeof result !== "object" || !("sessionToken" in result)) return "";
  const token = (result as { sessionToken?: unknown }).sessionToken;
  return typeof token === "string" ? token : "";
}
