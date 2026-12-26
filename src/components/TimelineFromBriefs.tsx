"use client";

import Link from "next/link";
import { useLiveData } from "@/hooks/useLiveData";

type DayKind = "strike" | "shipping" | "diplomacy" | "markets" | "quiet";

interface TimelineDay {
  date: string;
  dateLabel: string;
  day: number;
  title: string;
  keyPoints: string[];
  kind: DayKind;
}

const LABEL: Record<DayKind, string> = { strike: "Military", shipping: "Shipping", diplomacy: "Diplomacy", markets: "Markets", quiet: "Quiet" };
const DOT: Record<DayKind, string> = { strike: "bg-accent-red", shipping: "bg-accent-cyan", diplomacy: "bg-accent-blue", markets: "bg-accent-amber", quiet: "bg-muted" };
const CHIP: Record<DayKind, string> = {
  strike: "bg-red-500/10 text-accent-red",
  shipping: "bg-cyan-500/10 text-accent-cyan",
  diplomacy: "bg-blue-500/10 text-accent-blue",
  markets: "bg-amber-500/10 text-accent-amber",
  quiet: "bg-white/5 text-muted",
};

/** The last days of the conflict, one line per day, from the morning briefs. */
export default function TimelineFromBriefs({ limit = 14, initial }: { limit?: number; initial?: { days: TimelineDay[]; total: number } | null }) {
  const { data } = useLiveData<{ days: TimelineDay[]; total: number }>(`/api/timeline?limit=${limit}`, 600000, initial ?? null);
  const days = data?.days ?? [];
  return (
    <div className="glass-card overflow-hidden">
      <div className="px-5 py-4 border-b border-card-border flex items-baseline justify-between gap-3 flex-wrap">
        <div>
          <h2 className="text-sm font-bold">Conflict Timeline</h2>
          <p className="text-xs text-muted mt-0.5">One entry per day, from the morning briefs. Each links to the full brief and its sources.</p>
        </div>
        <Link href="/timeline" className="text-xs text-accent-blue hover:underline">
          All {data?.total ?? ""} days →
        </Link>
      </div>
      <div className="p-5">
        {days.length === 0 && <p className="text-sm text-muted">Loading…</p>}
        {days.length > 0 && (
          <div className="relative">
            <div className="absolute left-[18px] top-2 bottom-2 w-px bg-gradient-to-b from-accent-red via-accent-amber to-accent-blue" />
            <ol className="space-y-7">
              {days.map((d, i) => (
                <li key={d.date} className="relative flex gap-4 pl-10 animate-slide-in" style={{ animationDelay: `${i * 40}ms` }}>
                  <div className={`absolute left-[13px] top-1.5 w-3 h-3 rounded-full ${DOT[d.kind]} ring-[3px] ring-background`} />
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="text-xs font-mono text-muted-light tabular-nums">Day {d.day}</span>
                      <span className="text-xs text-muted">{d.dateLabel}</span>
                      <span className={`text-xs px-1.5 py-0.5 rounded-full font-bold uppercase tracking-wider ${CHIP[d.kind]}`}>{LABEL[d.kind]}</span>
                    </div>
                    <h3 className="text-sm font-semibold">
                      <Link href={`/brief/${d.date}`} className="hover:text-accent-blue transition-colors">
                        {d.title}
                      </Link>
                    </h3>
                    {d.keyPoints[0] && <p className="text-xs text-muted leading-relaxed mt-1">{d.keyPoints[0]}</p>}
                  </div>
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </div>
  );
}
