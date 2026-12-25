import { NextResponse } from "next/server";
import { timeline } from "@/lib/timeline";

export const dynamic = "force-dynamic";

/** One entry per morning brief, newest first. */
export async function GET(request: Request) {
  const limit = Number(new URL(request.url).searchParams.get("limit")) || 0;
  const days = timeline();
  return NextResponse.json({ days: limit > 0 ? days.slice(0, limit) : days, total: days.length }, {
    headers: { "Cache-Control": "public, max-age=300, s-maxage=300, stale-while-revalidate=900" },
  });
}
