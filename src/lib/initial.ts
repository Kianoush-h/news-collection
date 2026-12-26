import { dbGet, ensureStarted } from "./db";
import { buildMeta, type MetaView } from "./meta";
import { newsView, type NewsView } from "./news-view";
import { todayAtAGlance } from "./timeline";

export interface HistoryView { data: { time: string; value: number }[] }

/** What a dashboard needs for its first paint, read from the store at request time. */
export function initialData(symbols: string[] = []) {
  ensureStarted();
  const histories: Record<string, HistoryView> = {};
  for (const sym of symbols) histories[sym] = { data: dbGet<{ time: string; value: number }[]>(`history:${sym}`) ?? [] };
  return {
    prices: dbGet<Record<string, unknown>>("prices"),
    meta: buildMeta() as MetaView,
    news: newsView() as NewsView | null,
    histories,
    glance: todayAtAGlance(),
  };
}
export type InitialData = ReturnType<typeof initialData>;
