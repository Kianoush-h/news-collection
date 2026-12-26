import { NextRequest, NextResponse } from "next/server";
import { ensureStarted } from "@/lib/db";
import { ensureTodaysBrief, listBriefs, backfillBrief, retitleBriefs, fillMissingSources } from "@/lib/brief";
import { retitleWeekly } from "@/lib/weekly";

export const dynamic = "force-dynamic";

/**
 * Operator trigger: write (or rewrite) today's brief now instead of waiting
 * for the 06:00 run. Needs ?key= matching BRIEF_ADMIN_KEY. Without the key
 * it only reports what exists.
 */
export async function GET(req: NextRequest) {
  ensureStarted();
  const key = req.nextUrl.searchParams.get("key");
  const admin = process.env.BRIEF_ADMIN_KEY;
  if (!admin || key !== admin) {
    return NextResponse.json({ briefs: listBriefs().map((b) => ({ date: b.date, title: b.title })) });
  }
  if (req.nextUrl.searchParams.get("sources") === "1") {
    return NextResponse.json({ ok: true, filled: await fillMissingSources() });
  }
  if (req.nextUrl.searchParams.get("retitle") === "1") {
    const briefs = await retitleBriefs();
    const weeks = await retitleWeekly();
    return NextResponse.json({ ok: true, briefs, weeks });
  }
  const past = req.nextUrl.searchParams.get("date");
  if (past) {
    try {
      const b = await backfillBrief(past, { replace: req.nextUrl.searchParams.get("regen") === "1" });
      return NextResponse.json({ ok: true, date: b.date, title: b.title, readingTime: b.readingTime, sources: b.sources.length, backfilled: b.backfilled ?? null });
    } catch (e) {
      return NextResponse.json({ ok: false, error: e instanceof Error ? e.message : String(e) }, { status: 503 });
    }
  }
  const regenerate = req.nextUrl.searchParams.get("regen") === "1";
  const brief = await ensureTodaysBrief({ force: true, regenerate });
  if (!brief) return NextResponse.json({ ok: false, error: "generation failed or not enough data; see server log" }, { status: 503 });
  return NextResponse.json({ ok: true, date: brief.date, title: brief.title, readingTime: brief.readingTime, sources: brief.sources.length });
}
