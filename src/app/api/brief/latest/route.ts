import { NextResponse } from "next/server";
import { todayAtAGlance } from "@/lib/timeline";

export const dynamic = "force-dynamic";

/** The morning brief, trimmed: the day in a nutshell, three key points and what to watch. */
export async function GET() {
  const glance = todayAtAGlance();
  return NextResponse.json(glance ?? { empty: true }, {
    headers: { "Cache-Control": "public, max-age=300, s-maxage=300, stale-while-revalidate=900" },
  });
}
