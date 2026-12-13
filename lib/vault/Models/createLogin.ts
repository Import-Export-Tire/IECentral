/** Live `vault.create` can throw on catalog kinds (unpublished catalog log). Save personal, then attach kind. */

export type VaultShareWrite = { userId: string; access: "read" | "write" };

export type VaultCreateInput = {
  userId: string;
  sessionToken?: string;
  title: string;
  username: string;
  url: string;
  password: string;
  notes: string;
  ownerNotes: string;
  kind?: string;
  site?: string;
  shares: VaultShareWrite[];
};

export type VaultCreatePayload = {
  userId: string;
  sessionToken?: string;
  title: string;
  username: string;
  url: string;
  password: string;
  notes: string;
  ownerNotes: string;
  shares: VaultShareWrite[];
  kind?: string;
  site?: string;
};

export function vaultCreatePayload(row: VaultCreateInput): VaultCreatePayload {
  return {
    userId: row.userId,
    ...(row.sessionToken ? { sessionToken: row.sessionToken } : {}),
    title: row.title,
    username: row.username,
    url: row.url,
    password: row.password,
    notes: row.notes,
    ownerNotes: row.ownerNotes,
    shares: row.kind ? [] : row.shares,
    ...(row.kind ? { kind: row.kind } : {}),
    ...(row.site ? { site: row.site } : {}),
  };
}

export async function createVaultLogin<TId>(
  fns: {
    create: (args: VaultCreatePayload) => Promise<TId>;
    update: (args: Omit<VaultCreatePayload, "shares"> & { id: TId }) => Promise<unknown>;
  },
  row: VaultCreateInput,
): Promise<TId> {
  const full = vaultCreatePayload(row);
  try {
    return await fns.create(full);
  } catch (err) {
    if (!row.kind) throw err;
    const id = await fns.create(vaultCreatePayload({ ...row, kind: undefined, site: undefined, shares: [] }));
    const { shares: _shares, ...fields } = full;
    await fns.update({ ...fields, id });
    return id;
  }
}
