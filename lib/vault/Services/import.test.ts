import { describe, it, expect } from "vitest";
import {
  IMPORT_SOURCES,
  friendlyParseError,
  friendlySource,
  parseExport,
  existingSets,
  plan,
  summarize,
} from "./import";

describe("vault import", () => {
  it("lists the top six browsers and top six password apps", () => {
    const browsers = IMPORT_SOURCES.filter((source) => source.kind === "browser").map((source) => source.id);
    const managers = IMPORT_SOURCES.filter((source) => source.kind === "manager").map((source) => source.id);
    expect(browsers).toEqual(["chrome", "edge", "firefox", "safari", "brave", "opera"]);
    expect(managers).toEqual(["1password", "bitwarden", "lastpass", "dashlane", "nordpass", "keeper"]);
    expect(IMPORT_SOURCES.map((source) => source.id)).not.toContain("proton");
    expect(IMPORT_SOURCES.map((source) => source.id)).not.toContain("roboform");
    expect(IMPORT_SOURCES.map((source) => source.id)).not.toContain("keepass");
  });

  it("Chrome CSV import skips team sites and existing personal", () => {
    const csv = [
      "name,url,username,password,note",
      "Comcast,https://www.business.comcast.com/login,it@ietires.com,chrome-stale,skip me",
      "Gmail,https://mail.google.com,admin@gmail.com,gmail-pass-1,personal mail",
      "App,android://com.foo,nouser,secret,skip scheme",
    ].join("\n");
    const parsed = parseExport(csv);
    expect(parsed.error).toBe("");
    expect(parsed.source).toBe("Chrome");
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

  it("reads Firefox, LastPass, Bitwarden, and Safari files as they are", () => {
    const firefox = parseExport(
      [
        "url,username,password,httpRealm,formActionOrigin,guid",
        "https://mail.google.com,admin@gmail.com,gmail-pass-1,,,",
      ].join("\n"),
    );
    expect(firefox.error).toBe("");
    expect(firefox.source).toBe("Firefox");
    expect(firefox.rows[0]?.title).toBe("mail.google.com");

    const lastpass = parseExport(
      [
        "url,username,password,extra,name,grouping,fav",
        "https://mail.google.com,admin@gmail.com,gmail-pass-1,,Gmail,Email,0",
      ].join("\n"),
    );
    expect(lastpass.source).toBe("LastPass");
    expect(lastpass.rows[0]?.title).toBe("Gmail");

    const bitwarden = parseExport(
      [
        "folder,favorite,type,name,notes,fields,reprompt,login_uri,login_username,login_password,login_totp",
        ",0,login,Gmail,,,,https://mail.google.com,admin@gmail.com,gmail-pass-1,",
      ].join("\n"),
    );
    expect(bitwarden.source).toBe("Bitwarden");
    expect(bitwarden.rows[0]?.username).toBe("admin@gmail.com");

    const safari = parseExport(
      ["Title,URL,Username,Password,Notes,OTPAuth", "Gmail,https://mail.google.com,admin@gmail.com,gmail-pass-1,,"].join(
        "\n",
      ),
    );
    expect(safari.source).toBe("Safari / Apple Passwords");
    expect(safari.rows[0]?.title).toBe("Gmail");
  });

  it("rejects encrypted Bitwarden JSON", () => {
    const parsed = parseExport('{"encrypted":true,"items":[]}');
    expect(parsed.error).toMatch(/encrypted Bitwarden/i);
    expect(friendlyParseError(parsed.error)).toMatch(/turn off encryption/i);
  });

  it("names each source instead of collapsing everything to Chrome", () => {
    expect(friendlySource("Chrome")).toBe("Chrome");
    expect(friendlySource("Edge")).toBe("Edge");
    expect(friendlySource("Bitwarden")).toBe("Bitwarden");
    expect(friendlySource("Safari / Apple Passwords")).toBe("Safari / Apple Passwords");
    expect(summarize("Firefox", 2, 1, 3)).toBe(
      "Added 2 passwords from Firefox to your Vault. Skipped 3 you already have. Left 1 company login alone.",
    );
    expect(friendlyParseError("That file is empty.", "1Password")).toMatch(/1Password/);
    expect(friendlyParseError("That file is empty.")).not.toMatch(/Chrome/);
  });
});
