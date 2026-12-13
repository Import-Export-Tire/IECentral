/** Personal/Shared: the owner. General: Vault admins only. */
export function vaultShowsOwnerNotes(
  kind: string | undefined,
  opts: { isAdmin: boolean; isOwner: boolean },
): boolean {
  return kind ? opts.isAdmin : opts.isOwner;
}
