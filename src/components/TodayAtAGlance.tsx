"use client";

import Link from "next/link";
import { useLiveData } from "@/hooks/useLiveData";

interface Glance {
  date: string;
  dateLabel: string;
  day: number;
  title: string;
  summary: string;
  keyPoints: string[];
  watch: string[];
  empty?: boolean;
}

/** The morning brief in one card: the day in a nutshell, the key points and what to watch. */
export default function TodayAtAGlance({ initial }: { initial?: Glance | null } = {}) {
  const { data } = useLiveData<Glance>("/api/brief/latest", 600000, (initial as Glance | null) ?? null);
  if (!data) return <section className="glass-card p-5 min-h-[220px]" aria-hidden="true" />;
  if (data.empty) return null;
  return (
    <section className="glass-card p-5 border-accent-blue/20" aria-labelledby="glance-title">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <div className="flex items-center gap-2">
          <span className="text-[10px] font-bold uppercase tracking-widest text-accent-blue">Today at a glance</span>
          <span className="text-[11px] text-muted">
            Day {data.day} · {data.dateLabel} · from the morning brief
          </span>
        </div>
        <Link href={`/brief/${data.date}`} className="text-xs text-accent-blue hover:underline">
          Read the brief →
        </Link>
      </div>
      <h2 id="glance-title" className="text-base sm:text-lg font-bold leading-snug">
        {data.title}
      </h2>
      <p className="text-sm text-foreground/80 leading-relaxed mt-2">{data.summary}</p>
      <div className="grid md:grid-cols-2 gap-4 mt-4">
        <div>
          <div className="text-[10px] uppercase tracking-widest text-muted mb-2">Key points</div>
          <ul className="space-y-1.5">
            {data.keyPoints.map((k, i) => (
              <li key={i} className="text-xs text-foreground/85 leading-relaxed flex gap-2">
                <span className="text-accent-blue">•</span>
                <span>{k}</span>
              </li>
            ))}
          </ul>
        </div>
        {data.watch.length > 0 && (
          <div>
            <div className="text-[10px] uppercase tracking-widest text-muted mb-2">What to watch today</div>
            <ul className="space-y-1.5">
              {data.watch.map((w, i) => (
                <li key={i} className="text-xs text-foreground/85 leading-relaxed flex gap-2">
                  <span className="text-accent-amber">•</span>
                  <span>{w}</span>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </section>
  );
}
