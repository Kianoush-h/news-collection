"use client";

import Link from "next/link";
import { useLiveData } from "@/hooks/useLiveData";

interface Glance {
  date: string;
  dateLabel: string;
  day: number;
  watch: string[];
  empty?: boolean;
}

/** "What to watch today" from the morning brief, in place of a fixed countdown. */
export default function WhatToWatch() {
  const { data } = useLiveData<Glance>("/api/brief/latest", 600000);
  if (!data || data.empty || data.watch.length === 0) return null;
  return (
    <div className="relative overflow-hidden rounded-2xl border border-accent-amber/20">
      <div className="absolute inset-0 bg-gradient-to-r from-amber-950/40 via-amber-900/10 to-red-950/30" />
      <div className="relative p-6 sm:p-8">
        <div className="inline-flex items-center gap-2 bg-accent-amber/10 rounded-full px-3 py-1 mb-4">
          <span className="w-1.5 h-1.5 rounded-full bg-accent-amber animate-pulse-live" />
          <span className="text-[10px] text-accent-amber font-bold uppercase tracking-widest">What to watch today</span>
        </div>
        <ul className="space-y-2 max-w-2xl">
          {data.watch.map((w, i) => (
            <li key={i} className="text-sm text-foreground/85 leading-relaxed flex gap-2">
              <span className="text-accent-amber">•</span>
              <span>{w}</span>
            </li>
          ))}
        </ul>
        <div className="text-xs text-muted mt-4">
          From the brief of {data.dateLabel} (day {data.day}).{" "}
          <Link href={`/brief/${data.date}`} className="text-accent-blue hover:underline">
            Read it →
          </Link>
        </div>
      </div>
    </div>
  );
}
