import { readFile } from "fs/promises";
import path from "path";
import { NextRequest, NextResponse } from "next/server";
import { ConvexHttpClient } from "convex/browser";
import { api } from "@/convex/_generated/api";
import { Id } from "@/convex/_generated/dataModel";
import { codeAt, currentStep, nowCode } from "@/lib/vault/totp";

function isLocalHost(request: NextRequest): boolean {
  const host = (request.headers.get("host") || "").split(":")[0].toLowerCase();
  if (host === "localhost" || host === "127.0.0.1") return true;
  const origin = request.headers.get("origin") || "";
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/i.test(origin);
}

async function readDevSecret(userId: string): Promise<string | null> {
  const file = path.join(process.cwd(), ".local", "vault-dev-skip");
  try {
    const raw = (await readFile(file, "utf8")).trim();
    if (!raw) return null;
    if (raw.startsWith("{")) {
      const parsed = JSON.parse(raw) as { userId?: string; secret?: string };
      if (parsed.userId && parsed.userId !== userId) return null;
      return parsed.secret?.replace(/ /g, "").trim() || null;
    }
    return raw.replace(/ /g, "").trim();
  } catch {
    return null;
  }
}

export async function POST(request: NextRequest) {
  if (process.env.NODE_ENV === "production" && !isLocalHost(request)) {
    return new NextResponse(null, { status: 404 });
  }
  if (!isLocalHost(request)) {
    return new NextResponse(null, { status: 404 });
  }
  const url = process.env.NEXT_PUBLIC_CONVEX_URL;
  if (!url) return NextResponse.json({ ok: false }, { status: 500 });

  let userId = "";
  try {
    const body = (await request.json()) as { userId?: string };
    userId = String(body.userId || "").trim();
  } catch {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  if (!userId) return NextResponse.json({ ok: false }, { status: 400 });

  const secret = await readDevSecret(userId);
  if (!secret) return NextResponse.json({ ok: false }, { status: 404 });

  const client = new ConvexHttpClient(url);
  const id = userId as Id<"users">;
  const base = currentStep();
  try {
    const result = await client.mutation(api.vault.unlock, { userId: id, code: await nowCode(secret) });
    return NextResponse.json({ ok: true, sessionToken: (result as { sessionToken?: string })?.sessionToken });
  } catch {
    try {
      const result = await client.mutation(api.vault.unlock, {
        userId: id,
        code: await codeAt(secret, base + 1),
      });
      return NextResponse.json({ ok: true, sessionToken: (result as { sessionToken?: string })?.sessionToken });
    } catch {
      return NextResponse.json({ ok: false }, { status: 401 });
    }
  }
}
