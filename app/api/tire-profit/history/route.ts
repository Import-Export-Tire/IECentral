/** Daily P&L cache. ?rebuild=1 rebuilds from CSVs. The page never sends rebuild. */
import { NextRequest, NextResponse } from "next/server";
import { loadProfitHistory } from "@/lib/tire-profit/Services/archives";

export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET(request: NextRequest) {
  try {
    const rebuild = request.nextUrl.searchParams.get("rebuild") === "1";
    const history = loadProfitHistory(rebuild);
    return NextResponse.json(history, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : String(error) },
      { status: 500 }
    );
  }
}
