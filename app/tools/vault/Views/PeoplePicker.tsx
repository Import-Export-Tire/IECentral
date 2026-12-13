"use client";

import { useMemo, useState } from "react";
import { Id } from "@/convex/_generated/dataModel";
import Button from "@/components/ui/Button";
import type { VaultGrant } from "@/lib/vault/grants";
import { VAULT_PLACEHOLDERS, VaultSearch } from "../Fields";
import type { VaultPerson } from "../App/types";

function personMatches(name: string, email: string, needle: string) {
  if (!needle) return true;
  return `${name} ${email}`.toLowerCase().includes(needle);
}

function PersonRow({
  name,
  email,
  action,
  onAction,
}: {
  name: string;
  email: string;
  action: "Add" | "Delete";
  onAction: () => void;
}) {
  return (
    <li className="flex items-center gap-2 rounded-[12px] px-3 py-2" style={{ background: "var(--input-bg)" }}>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium theme-text-primary">{name}</p>
        {email ? <p className="truncate text-xs theme-text-tertiary">{email}</p> : null}
      </div>
      <Button type="button" size="sm" onClick={onAction}>
        {action}
      </Button>
    </li>
  );
}

export function PeoplePicker({
  current,
  people,
  onChange,
}: {
  current: VaultGrant[];
  people: VaultPerson[];
  onChange: (userIds: Id<"users">[]) => void | Promise<void>;
}) {
  const [search, setSearch] = useState("");
  const [ids, setIds] = useState<Id<"users">[]>(() => current.map((row) => row.userId as Id<"users">));
  const [busyId, setBusyId] = useState<string | null>(null);
  const names = useMemo(() => {
    const map = new Map<string, VaultPerson>();
    for (const person of people) map.set(person.id, person);
    for (const row of current) {
      if (!map.has(row.userId)) {
        map.set(row.userId, { id: row.userId as Id<"users">, name: row.name, email: row.email });
      }
    }
    return map;
  }, [people, current]);
  const taken = new Set(ids);
  const needle = search.trim().toLowerCase();
  const added = ids
    .map((id) => names.get(id))
    .filter((row): row is VaultPerson => !!row && personMatches(row.name, row.email, needle));
  const available = people.filter(
    (person) => !taken.has(person.id) && personMatches(person.name, person.email, needle),
  );

  async function apply(next: Id<"users">[], who: string) {
    const prev = ids;
    setIds(next);
    setBusyId(who);
    try {
      await onChange(next);
    } catch {
      setIds(prev);
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-3">
      <VaultSearch
        value={search}
        onChange={setSearch}
        placeholder={VAULT_PLACEHOLDERS.searchPeople}
      />
      <div className="max-h-72 space-y-4 overflow-y-auto pr-0.5">
        <div>
          <p className="mb-2 text-[13px] font-semibold theme-text-tertiary">Added</p>
          {added.length === 0 ? (
            <p className="text-sm theme-text-secondary">Nobody yet.</p>
          ) : (
            <ul className="space-y-2">
              {added.map((row) => (
                <PersonRow
                  key={row.id}
                  name={row.name}
                  email={row.email}
                  action="Delete"
                  onAction={() => {
                    if (busyId) return;
                    void apply(
                      ids.filter((id) => id !== row.id),
                      row.id,
                    );
                  }}
                />
              ))}
            </ul>
          )}
        </div>
        <div>
          <p className="mb-2 text-[13px] font-semibold theme-text-tertiary">Not added yet</p>
          {available.length === 0 ? (
            <p className="text-sm theme-text-secondary">{needle ? "No matches." : "Everyone is already added."}</p>
          ) : (
            <ul className="space-y-2">
              {available.map((person) => (
                <PersonRow
                  key={person.id}
                  name={person.name}
                  email={person.email}
                  action="Add"
                  onAction={() => {
                    if (busyId) return;
                    void apply([...ids, person.id], person.id);
                  }}
                />
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
}
