import { describe, expect, it } from "vitest";
import { createVaultLogin, vaultCreatePayload } from "./createLogin";

const base = {
  userId: "u1",
  title: "Office printer",
  username: "admin",
  url: "",
  password: "x",
  notes: "",
  ownerNotes: "",
  shares: [] as { userId: string; access: "read" | "write" }[],
};

describe("vaultCreatePayload", () => {
  it("omits kind and site when they are empty", () => {
    expect(vaultCreatePayload({ ...base })).not.toHaveProperty("kind");
    expect(vaultCreatePayload({ ...base })).not.toHaveProperty("site");
  });

  it("clears shares on catalog logins", () => {
    expect(vaultCreatePayload({ ...base, kind: "new-login", site: "R25", shares: [{ userId: "p", access: "read" }] }).shares).toEqual(
      [],
    );
  });
});

describe("createVaultLogin", () => {
  it("returns the first create when catalog save works", async () => {
    const id = await createVaultLogin(
      {
        create: async () => "ok",
        update: async () => {
          throw new Error("should not update");
        },
      },
      { ...base, kind: "new-login", site: "R25" },
    );
    expect(id).toBe("ok");
  });

  it("saves personal then attaches kind when catalog create fails", async () => {
    const calls: string[] = [];
    const id = await createVaultLogin(
      {
        create: async (args) => {
          calls.push(args.kind ? `kind:${args.kind}` : "personal");
          if (args.kind) throw new Error("Server Error");
          return "id1";
        },
        update: async (args) => {
          calls.push(`update:${args.kind}:${args.site}`);
        },
      },
      { ...base, kind: "new-login", site: "R25" },
    );
    expect(id).toBe("id1");
    expect(calls).toEqual(["kind:new-login", "personal", "update:new-login:R25"]);
  });

  it("does not retry personal creates", async () => {
    await expect(
      createVaultLogin(
        {
          create: async () => {
            throw new Error("Server Error");
          },
          update: async () => undefined,
        },
        base,
      ),
    ).rejects.toThrow("Server Error");
  });
});
