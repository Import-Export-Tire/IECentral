/** Office IECentral logins for Vault permissions. Not warehouse scanner/employee portal accounts. */
export function isVaultDirectoryUser(user: {
  isActive?: boolean;
  email?: string | null;
  passwordHash?: string | null;
  role?: string | null;
}): boolean {
  if (user.isActive === false) return false;
  if (!(user.email || "").trim()) return false;
  if (!user.passwordHash) return false;
  return user.role !== "employee";
}
