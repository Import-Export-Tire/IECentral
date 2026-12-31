import { describe, it, expect } from "vitest";
import { friendlyParseError, friendlySource, parseExport, existingSets, plan, summarize } from "./import";

describe("vault import", () => {
  it("Chrome CSV import skips team sites and existing personal", () => {
    const csv = [
      "name,url,username,password,note",
      "Comcast,https://www.business.comcast.com/login,it@ietires.com,chrome-stale,skip me",
      "Gmail,https://mail.google.com,admin@gmail.com,gmail-pass-1,personal mail",
      "App,android://com.foo,nouser,secret,skip scheme",
    ].join("\n");
    const parsed = parseExport(csv);
    expect(parsed.error).toBe("");
    expect(parsed.source).toBe("Chrome, Edge, or Google Password Manager");
    const existing = [
      { title: "Comcast business portal", username: "it@ietires.com", url: "https://business.comcast.com", members: 2 },
    ];
    const { teamHosts, teamTitles, personal } = existingSets(existing);
    const buckets = plan(parsed.rows, teamHosts, teamTitles, personal);
    expect(buckets.import).toHaveLength(1);
    expect(buckets.import[0].title).toBe("Gmail");
    expect(buckets.team).toHaveLength(1);
    expect(buckets.team[0].title).toMatch(/Comcast/i);
  });

  it("rejects encrypted Bitwarden JSON", () => {
    const parsed = parseExport('{"encrypted":true,"items":[]}');
    expect(parsed.error).toMatch(/encrypted Bitwarden/i);
    expect(friendlyParseError(parsed.error)).toMatch(/turn off encryption/i);
  });

  it("uses plain language for Chrome files and skip counts", () => {
    expect(friendlySource("Chrome, Edge, or Google Password Manager")).toBe("Chrome");
    expect(summarize("Chrome, Edge, or Google Password Manager", 2, 1, 3)).toBe(
      "Added 2 passwords from Chrome to your Vault. Skipped 3 you already have. Left 1 company login alone.",
    );
  });
});
