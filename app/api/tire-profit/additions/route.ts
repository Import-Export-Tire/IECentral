/** Drop overlay: list, add, remove. Does not write the daily cache. */
import { NextRequest, NextResponse } from "next/server";
import { claimNumbersToSkip, readAdditions, writeAdditions } from "@/lib/tire-profit/Services/additions";
import { integrateFile, type DropSlot } from "@/lib/tire-profit/Services/integrate";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

const SLOTS = new Set<DropSlot>(["oea", "fedex", "fees", "claims"]);

export async function GET() {
  return NextResponse.json({ files: readAdditions() });
}

export async function POST(request: NextRequest) {
  const form = await request.formData();
  const slot = String(form.get("slot") || "");
  const file = form.get("file");
  if (!SLOTS.has(slot as DropSlot) || !(file instanceof File)) {
    return NextResponse.json({ error: "Choose a file." }, { status: 400 });
  }
  try {
    const existing = readAdditions();
    const added = await integrateFile(slot as DropSlot, file, {
      skipClaimNumbers: slot === "claims" ? claimNumbersToSkip(existing) : undefined,
    });
    const files = [...existing.filter((item) => item.id !== added.id), added];
    writeAdditions(files);
    return NextResponse.json({ files });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : String(error) }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest) {
  const id = request.nextUrl.searchParams.get("id") || "";
  const files = readAdditions().filter((item) => item.id !== id);
  writeAdditions(files);
  return NextResponse.json({ files });
}
