/** Tire/Line page. Reads month shards only. */
import { NextRequest, NextResponse } from "next/server";
import { loadTireLinesInRange, MAX_LINE_MONTHS } from "@/lib/tire-profit/Services/lineCache";
import { querySheetDepth, type SheetView } from "@/lib/tire-profit/Models/lines";
import { STORE_IDS, type StoreId } from "@/lib/tire-profit/Models/oea";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

function isStore(value: string): value is StoreId {
  return STORE_IDS.includes(value as StoreId);
}

function isView(value: string): value is SheetView {
  return value === "tire" || value === "line";
}

export async function GET(request: NextRequest) {
  try {
    const params = request.nextUrl.searchParams;
    const from = params.get("from") || "";
    const to = params.get("to") || "";
    const storeRaw = params.get("store") || "all";
    const viewRaw = params.get("view") || "tire";
    if (!from || !to) {
      return NextResponse.json({ error: "Pick a from and to date." }, { status: 400 });
    }
    if (storeRaw !== "all" && !isStore(storeRaw)) {
      return NextResponse.json({ error: "Unknown store." }, { status: 400 });
    }
    if (!isView(viewRaw)) {
      return NextResponse.json({ error: "View is tire or line." }, { status: 400 });
    }
    const lines = loadTireLinesInRange(from, to);
    const result = querySheetDepth(lines, {
      from,
      to,
      store: storeRaw === "all" ? "all" : storeRaw,
      view: viewRaw,
      q: params.get("q") || "",
      item: params.get("item") || "",
      offset: Number(params.get("offset") || 0) || 0,
      limit: Math.min(100, Math.max(1, Number(params.get("limit") || 100) || 100)),
    });
    return NextResponse.json(result, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const tooLong = message.includes(`${MAX_LINE_MONTHS} months`);
    return NextResponse.json({ error: message }, { status: tooLong ? 400 : 500 });
  }
}
