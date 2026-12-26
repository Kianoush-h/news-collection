import { NextResponse } from "next/server";
import { ensureStarted } from "@/lib/db";
import { newsView } from "@/lib/news-view";

export async function GET() {
  ensureStarted();
  const news = newsView();
  if (!news) {
    return NextResponse.json(
      { ticker: [], blog: [], error: "Data loading", updatedAt: new Date().toISOString() },
      { status: 503 },
    );
  }
  return NextResponse.json(news, {
    headers: {
      "Cache-Control": "public, max-age=60, s-maxage=60, stale-while-revalidate=180",
    },
  });
}
