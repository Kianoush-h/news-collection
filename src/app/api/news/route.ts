import { NextResponse } from "next/server";
import { dbGet, ensureStarted } from "@/lib/db";
import { relativeTime } from "@/lib/news-sources";

export async function GET() {
  ensureStarted();
  const news = dbGet("news");
  if (!news) {
    return NextResponse.json(
      { ticker: [], blog: [], error: "Data loading", updatedAt: new Date().toISOString() },
      { status: 503 },
    );
  }
  // "9 hr ago" is worked out now, not when the story was fetched.
  const fresh = news as { ticker?: { at?: string; time?: string }[]; blog?: unknown[] };
  const body = {
    ...fresh,
    ticker: (fresh.ticker ?? []).map((item) => ({ ...item, time: item.at ? relativeTime(item.at) : item.time })),
  };
  return NextResponse.json(body, {
    headers: {
      "Cache-Control": "public, max-age=60, s-maxage=60, stale-while-revalidate=180",
    },
  });
}
