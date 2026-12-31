/**
 * IECentral Convex health check.
 *
 * Reads convex-contract.json, then:
 *   1. Local: keepModules files, listed functions, assignScanner args
 *   2. Live: function-spec --prod vs the contract, then read-only queries
 *
 * Does not deploy. Does not assign scanners, wipe usage, or log anyone in.
 *
 *   node scripts/checkConvexHealth.mjs
 *   node scripts/checkConvexHealth.mjs --local
 *   node scripts/checkConvexHealth.mjs --live
 */

import { execSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CONTRACT_PATH = path.join(ROOT, "convex-contract.json");
const CONVEX_DIR = path.join(ROOT, "convex");
const VIEWER_EMAILS = new Set([
  "chill@ietires.com",
  "techsupport@ietires.com",
  "terry@ietires.com",
  "george@ietires.com",
  "george@blackandroundconsulting.com",
]);

const args = new Set(process.argv.slice(2));
const runLocal = !args.has("--live") || args.has("--local");
const runLive = !args.has("--local") || args.has("--live");
if (args.has("--help") || args.has("-h")) {
  console.log("Usage: node scripts/checkConvexHealth.mjs [--local] [--live]");
  process.exit(0);
}

const results = [];

function record(ok, label, detail = "") {
  results.push({ ok, label, detail });
  const mark = ok ? "ok  " : "FAIL";
  console.log(`  ${mark}  ${label}${detail ? `  — ${detail}` : ""}`);
}

function loadContract() {
  const contract = JSON.parse(readFileSync(CONTRACT_PATH, "utf8"));
  if (!contract.keepModules || !contract.functions || !contract.url) {
    throw new Error("convex-contract.json is missing keepModules, functions, or url");
  }
  return contract;
}

function moduleFile(name) {
  for (const ext of [".ts", ".js"]) {
    const file = path.join(CONVEX_DIR, `${name}${ext}`);
    if (existsSync(file)) return file;
  }
  return null;
}

function parseFnId(id) {
  const [modWithExt, fn] = String(id).split(":");
  if (!modWithExt || !fn) return null;
  return { module: modWithExt.replace(/\.js$/i, ""), fn };
}

function argsBlockFor(src, fnName) {
  const start = src.search(new RegExp(`export const ${fnName}\\s*=\\s*(query|mutation|action)\\s*\\(`));
  if (start < 0) return null;
  const slice = src.slice(start, start + 4000);
  const argsAt = slice.search(/args\s*:/);
  if (argsAt < 0) return slice.slice(0, 800);
  return slice.slice(argsAt, argsAt + 1500);
}

function argOptional(block, argName) {
  if (new RegExp(`${argName}\\s*:\\s*v\\.optional\\s*\\(`).test(block)) return true;
  if (new RegExp(`${argName}\\s*:\\s*v\\.`).test(block)) return false;
  return null;
}

function checkLocal(contract) {
  console.log("\nLocal folder");
  console.log(`  ${ROOT}`);

  const convexFiles = new Set(readdirSync(CONVEX_DIR));
  if (!convexFiles.has("auth.ts") && !convexFiles.has("auth.js")) {
    record(false, "convex/auth.ts", "login module missing");
  } else {
    record(true, "convex/auth.ts");
  }

  for (const name of contract.keepModules) {
    const file = moduleFile(name);
    record(!!file, `keepModules ${name}`, file ? path.relative(ROOT, file) : "file missing from convex/");
  }

  for (const [id, spec] of Object.entries(contract.functions)) {
    if (spec.live === false) {
      record(true, `${id} (not live yet)`, "skipped");
      continue;
    }
    const parsed = parseFnId(id);
    if (!parsed) {
      record(false, id, "bad functions key");
      continue;
    }
    const file = moduleFile(parsed.module);
    if (!file) {
      record(false, id, `convex/${parsed.module}.ts missing`);
      continue;
    }
    const src = readFileSync(file, "utf8");
    if (!new RegExp(`export const ${parsed.fn}\\s*=`).test(src)) {
      record(false, id, `export const ${parsed.fn} not in ${path.basename(file)}`);
      continue;
    }
    const block = argsBlockFor(src, parsed.fn) || src;
    const never = spec.neverRequired || [];
    const bad = never.filter((arg) => argOptional(block, arg) === false);
    if (bad.length) {
      record(false, id, `${bad.join(", ")} would be required`);
      continue;
    }
    record(true, id);
  }
}

function errorText(body) {
  if (!body || typeof body !== "object") return String(body ?? "");
  return [
    body.errorMessage,
    body.message,
    body.error,
    body.code,
    typeof body.errorData === "string" ? body.errorData : "",
  ]
    .filter(Boolean)
    .join(" ");
}

function toIdentifier(fnPath) {
  const [mod, fn] = String(fnPath).split(":");
  if (!mod || !fn) return null;
  return mod.endsWith(".js") ? `${mod}:${fn}` : `${mod}.js:${fn}`;
}

function loadLiveSpec() {
  const raw = execSync("npx convex function-spec --prod", {
    cwd: ROOT,
    encoding: "utf8",
    timeout: 60_000,
    maxBuffer: 20 * 1024 * 1024,
    shell: true,
    stdio: ["ignore", "pipe", "pipe"],
    env: process.env,
  });
  const start = raw.indexOf("{");
  if (start < 0) throw new Error("function-spec --prod did not return JSON");
  return JSON.parse(raw.slice(start));
}

function specArgs(fn) {
  return fn?.args?.value && typeof fn.args.value === "object" ? fn.args.value : {};
}

function specArgOptional(fn, name) {
  const field = specArgs(fn)[name];
  if (!field) return true;
  return !!field.optional;
}

async function convexCall(url, kind, fnPath, fnArgs) {
  const endpoint = kind === "mutation" ? "/api/mutation" : "/api/query";
  const res = await fetch(`${url}${endpoint}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "Convex-Client": "npm-1.31.6",
    },
    body: JSON.stringify({ path: fnPath, args: fnArgs ?? {}, format: "json" }),
  });
  const text = await res.text();
  let body;
  try {
    body = JSON.parse(text);
  } catch {
    body = { parseError: true, text: text.slice(0, 300) };
  }
  return { httpStatus: res.status, body, text };
}

function summarize(value) {
  if (Array.isArray(value)) return `${value.length} rows`;
  if (value == null) return String(value);
  if (typeof value === "object") {
    const keys = Object.keys(value).filter((k) => !/password|hash|secret|token|pin|code/i.test(k));
    return `object (${keys.join(", ") || "keys omitted"})`;
  }
  return typeof value;
}

async function checkLive(contract) {
  const url = contract.url.replace(/\/$/, "");
  console.log("\nLive Convex");
  console.log(`  ${url}`);

  const smoke = contract.smoke || { queries: [], exist: [] };

  let spec;
  try {
    spec = loadLiveSpec();
  } catch (err) {
    record(false, "npx convex function-spec --prod", err.message || String(err));
    return;
  }
  const byId = new Map((spec.functions || []).map((fn) => [fn.identifier, fn]));
  record(true, "function-spec --prod", `${byId.size} live functions`);
  const checked = new Set();

  for (const [id, specDef] of Object.entries(contract.functions)) {
    if (specDef.live === false) continue;
    checked.add(id);
    const fn = byId.get(id);
    if (!fn) {
      record(false, `live ${id}`, "not on production yet");
      continue;
    }
    const bad = (specDef.neverRequired || []).filter((name) => !specArgOptional(fn, name));
    if (bad.length) {
      record(false, `live ${id}`, `${bad.join(", ")} required on production`);
      continue;
    }
    record(true, `live ${id}`);
  }

  for (const item of smoke.exist || []) {
    const id = toIdentifier(item.path);
    if (checked.has(id)) continue;
    const fn = byId.get(id);
    if (!fn) {
      record(false, `live ${item.path}`, "missing from production");
      continue;
    }
    const bad = (item.mustNotRequire || []).filter((name) => !specArgOptional(fn, name));
    if (bad.length) {
      record(false, `live ${item.path}`, `${bad.join(", ")} required on production`);
      continue;
    }
    record(true, `live ${item.path}`);
  }

  for (const item of smoke.queries || []) {
    const call = await convexCall(url, "query", item.path, item.args || {});
    const err = errorText(call.body);
    if (call.body?.status === "error") {
      record(false, item.path, err || `http ${call.httpStatus}`);
      continue;
    }
    const value = call.body?.status === "success" ? call.body.value : call.body;
    if (item.expect === "array" && !Array.isArray(value)) {
      record(false, item.path, `expected array, got ${summarize(value)}`);
      continue;
    }
    record(true, item.path, summarize(value));
  }

  const usersCall = await convexCall(url, "query", "auth:getAllUsers", {});
  const users =
    usersCall.body?.status === "success" && Array.isArray(usersCall.body.value)
      ? usersCall.body.value
      : [];
  const viewer = users.find((u) => VIEWER_EMAILS.has(String(u?.email || "").toLowerCase()));
  if (!viewer?._id) {
    record(false, "viewer user for Vault/Usage probes", "could not resolve a usage-viewer account");
    return;
  }
  record(true, "viewer user for Vault/Usage probes");

  const withUser = [
    { path: "auth:getUser", args: { userId: viewer._id }, expect: "object" },
    { path: "vault:status", args: { userId: viewer._id }, expect: "object" },
    { path: "vaultCatalog:list", args: { userId: viewer._id }, allowAppError: true },
    {
      path: "equipment:listComputers",
      args: { requestingUserId: viewer._id },
      expect: "array",
    },
    { path: "scannerFleetUsage:listStats", args: { requestingUserId: viewer._id } },
    {
      path: "dashboardSettings:getSettingsWithDefaults",
      args: { userId: viewer._id, userRole: viewer.role || "admin" },
      expect: "object",
    },
  ];

  for (const item of withUser) {
    const call = await convexCall(url, "query", item.path, item.args);
    const err = errorText(call.body);
    if (call.body?.status === "error") {
      if (item.allowAppError) {
        record(true, item.path, "function present (locked or no access)");
        continue;
      }
      record(false, item.path, err || `http ${call.httpStatus}`);
      continue;
    }
    const value = call.body?.status === "success" ? call.body.value : call.body;
    if (item.path === "scannerFleetUsage:listStats") {
      if (value && typeof value === "object" && !Array.isArray(value) && !("windows" in value)) {
        record(
          false,
          item.path,
          "live still serving old listStats (no windows) — this folder is not published yet",
        );
        continue;
      }
      record(true, item.path, value == null ? "null (ok)" : summarize(value));
      continue;
    }
    if (item.expect === "object" && (value == null || typeof value !== "object" || Array.isArray(value))) {
      record(false, item.path, `expected object, got ${summarize(value)}`);
      continue;
    }
    if (item.expect === "array" && !Array.isArray(value)) {
      record(false, item.path, `expected array, got ${summarize(value)}`);
      continue;
    }
    record(true, item.path, summarize(value));
  }
}

async function main() {
  console.log("IECentral Convex health check");
  console.log("Does not deploy. Does not change data.");
  const contract = loadContract();
  record(true, "convex-contract.json", contract.deployment);

  if (runLocal) checkLocal(contract);
  if (runLive) await checkLive(contract);

  const failed = results.filter((r) => !r.ok);
  const passed = results.filter((r) => r.ok);
  console.log(`\n${passed.length} passed, ${failed.length} failed`);
  if (failed.length) {
    console.log("\nFix before treating Convex as healthy:");
    for (const f of failed) console.log(`  - ${f.label}${f.detail ? `: ${f.detail}` : ""}`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
