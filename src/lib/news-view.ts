import { dbGet } from "./db";
import { relativeTime } from "./news-sources";

export interface TickerItem { id: number; at?: string; time: string; source: string; headline: string; urgency: string; url?: string }
export interface NewsView { ticker: TickerItem[]; blog: unknown[]; metrics?: unknown; updatedAt?: string }

/** The stored feed with "x min ago" worked out now, the same object /api/news serves. */
export function newsView(): NewsView | null {
  const news = dbGet<NewsView>("news");
  if (!news) return null;
  return { ...news, ticker: (news.ticker ?? []).map((item) => ({ ...item, time: item.at ? relativeTime(item.at) : item.time })) };
}
