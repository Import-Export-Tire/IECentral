export type LoginFields = {
  title: string;
  username: string;
  url: string;
  password: string;
  notes: string;
  ownerNotes?: string;
};

export type ShareSnap = {
  userId: string;
  access: "read" | "write";
  name?: string;
};

function label(row: ShareSnap): string {
  const who = row.name?.trim() || "someone";
  return `${row.access === "write" ? "Write" : "Read"} for ${who}`;
}

export function describeFieldChanges(before: LoginFields, after: LoginFields): string {
  const bits: string[] = [];
  if (before.title !== after.title) bits.push("name");
  if (before.username !== after.username) bits.push("username");
  if (before.url !== after.url) bits.push("website");
  if (before.password !== after.password) bits.push("password");
  if (before.notes !== after.notes) bits.push("notes");
  if ((before.ownerNotes ?? "") !== (after.ownerNotes ?? "")) bits.push("owner notes");
  if (!bits.length) return "Saved with no field changes";
  if (bits.length === 1) return `Changed ${bits[0]}`;
  const last = bits[bits.length - 1];
  return `Changed ${bits.slice(0, -1).join(", ")} and ${last}`;
}

export function describeShareChanges(before: ShareSnap[], after: ShareSnap[]): string {
  const prev = new Map(before.map((row) => [row.userId, row]));
  const next = new Map(after.map((row) => [row.userId, row]));
  const bits: string[] = [];
  for (const row of after) {
    const old = prev.get(row.userId);
    if (!old) bits.push(`Added ${label(row)}`);
    else if (old.access !== row.access) bits.push(`Changed to ${label(row)}`);
  }
  for (const row of before) {
    if (!next.has(row.userId)) bits.push(`Removed ${label(row)}`);
  }
  if (!bits.length) return "Saved sharing with no people changes";
  return bits.join(". ");
}
