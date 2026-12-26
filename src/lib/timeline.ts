// The conflict, day by day, built from the morning briefs that are already on disk. One entry per
// brief: the day's headline, the key points, and the kind of day it was. Nothing is invented here;
// a day without a brief is simply absent.
import { listBriefs, type Brief } from "./brief";

export type DayKind = "strike" | "shipping" | "diplomacy" | "markets" | "quiet";

export interface TimelineDay {
  date: string;
  dateLabel: string;
  /** Day N of the conflict (28 Feb 2026 = day 1). */
  day: number;
  title: string;
  summary: string;
  keyPoints: string[];
  kind: DayKind;
  watch: string[];
}

export const CONFLICT_START = "2026-02-28";

export function dayOfConflict(date: string): number {
  const ms = new Date(`${date}T12:00:00Z`).getTime() - new Date(`${CONFLICT_START}T12:00:00Z`).getTime();
  return Math.floor(ms / 86400000) + 1;
}

const KINDS: [DayKind, RegExp][] = [
  ["strike", /\b(strike|strikes|missile|drone|airstrike|bomb|explosion|attack|shelling|killed)\b/i],
  ["shipping", /\b(tanker|vessel|ship|shipping|strait|hormuz|blockade|maritime|seafarer|navy|naval)\b/i],
  ["diplomacy", /\b(ceasefire|talks|negotiat|summit|envoy|diplomat|sanction|deal|agreement|mediat|un security council)\b/i],
  ["markets", /\b(brent|wti|oil price|crude|energy markets|gasoline|vix|stocks|rally|surge)\b/i],
];

export function kindOf(text: string): DayKind {
  for (const [kind, re] of KINDS) if (re.test(text)) return kind;
  return "quiet";
}

export function timelineFromBrief(b: Brief): TimelineDay {
  const watch = b.sections.find((s) => /watch/i.test(s.heading))?.paragraphs ?? [];
  return {
    date: b.date,
    dateLabel: b.dateLabel,
    day: dayOfConflict(b.date),
    title: b.title,
    summary: b.summary,
    keyPoints: (b.keyPoints.filter((k) => !/modelled oil flow|restricted status/i.test(k)).length >= 2 ? b.keyPoints.filter((k) => !/modelled oil flow|restricted status/i.test(k)) : b.keyPoints).slice(0, 3),
    kind: kindOf(`${b.title} ${b.keyPoints.slice(0, 2).join(" ")}`),
    watch,
  };
}

/** Newest first. */
export function timeline(): TimelineDay[] {
  return listBriefs().map(timelineFromBrief);
}

/** The latest brief, trimmed for the home page: the day in a nutshell and what to watch. */
export function todayAtAGlance(): (TimelineDay & { generatedAt: string }) | null {
  const [latest] = listBriefs();
  return latest ? { ...timelineFromBrief(latest), generatedAt: latest.generatedAt } : null;
}
