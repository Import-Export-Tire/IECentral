import { readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { NextRequest } from "next/server";

export const runtime = "nodejs";
export const maxDuration = 60;
export const dynamic = "force-dynamic";

const CATALOG_PATH = join(process.cwd(), "data/fedex-audit/seller-catalog.json");

let gzipped: Buffer | null = null;

function catalogBody() {
  if (!gzipped) gzipped = gzipSync(readFileSync(CATALOG_PATH));
  return gzipped;
}

function isSameOrigin(request: NextRequest) {
  const site = request.headers.get("sec-fetch-site");
  if (site === "same-origin" || site === "same-site") return true;
  const origin = request.headers.get("origin");
  return origin === request.nextUrl.origin;
}

export async function GET(request: NextRequest) {
  if (!isSameOrigin(request)) {
    return new Response("forbidden", { status: 403 });
  }
  try {
    return new Response(new Uint8Array(catalogBody()), {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Encoding": "gzip",
        "Cache-Control": "private, max-age=3600",
      },
    });
  } catch {
    return new Response("catalog unavailable", { status: 500 });
  }
}
