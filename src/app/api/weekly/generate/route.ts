import { NextResponse } from "next/server";
import { ensureStarted } from "@/lib/db";
import { ensureWeekly, missingWeeks, isWeekSlug } from "@/lib/weekly";

export const dynamic = "force-dynamic";

/**
 * Admin: writes the next missing weekly recap (or a given week with ?week=YYYY-MM-DD
 * to regenerate it). Needs ?key= matching BRIEF_ADMIN_KEY. ?all=1 keeps going until
 * every completed week has a recap.
 */
export async function GET(request: Request) {
  ensureStarted();
  const url = new URL(request.url);
  const admin = process.env.BRIEF_ADMIN_KEY;
  if (!admin || url.searchParams.get("key") !== admin) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }
  const week = url.searchParams.get("week") ?? undefined;
  if (week && !isWeekSlug(week)) {
    return NextResponse.json({ error: "week must be a Monday as YYYY-MM-DD" }, { status: 400 });
  }
  const all = url.searchParams.get("all") === "1";
  const written: string[] = [];
  if (week) {
    const w = await ensureWeekly({ regenerate: week });
    if (w) written.push(w.start);
  } else {
    do {
      const w = await ensureWeekly({ force: true });
      if (!w) break;
      written.push(w.start);
    } while (all && missingWeeks().length > 0 && written.length < 12);
  }
  return NextResponse.json({ ok: true, written, missing: missingWeeks() });
}
