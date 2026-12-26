import Link from "next/link";
import Breadcrumbs from "@/components/Breadcrumbs";
import { ensureStarted } from "@/lib/db";
import { timeline, type DayKind } from "@/lib/timeline";
import { SITE_URL } from "@/lib/seo";

export const dynamic = "force-dynamic";

const KIND_LABEL: Record<DayKind, string> = {
  strike: "Military",
  shipping: "Shipping",
  diplomacy: "Diplomacy",
  markets: "Markets",
  quiet: "Quiet day",
};

const KIND_CLASS: Record<DayKind, { dot: string; chip: string }> = {
  strike: { dot: "bg-accent-red", chip: "bg-red-500/10 text-accent-red" },
  shipping: { dot: "bg-accent-cyan", chip: "bg-cyan-500/10 text-accent-cyan" },
  diplomacy: { dot: "bg-accent-blue", chip: "bg-blue-500/10 text-accent-blue" },
  markets: { dot: "bg-accent-amber", chip: "bg-amber-500/10 text-accent-amber" },
  quiet: { dot: "bg-muted", chip: "bg-white/5 text-muted" },
};

function monthKey(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
}

export default function TimelinePage() {
  ensureStarted();
  const days = timeline();
  const months = new Map<string, typeof days>();
  for (const day of days) {
    const key = monthKey(day.date);
    if (!months.has(key)) months.set(key, []);
    months.get(key)!.push(day);
  }
  const counts = days.reduce<Record<string, number>>((acc, d) => ({ ...acc, [d.kind]: (acc[d.kind] ?? 0) + 1 }), {});

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Iran-US conflict timeline",
    description: "One entry per day, from the Crisis Watch morning briefs.",
    url: `${SITE_URL}/timeline`,
    numberOfItems: days.length,
    itemListElement: days.slice(0, 60).map((d, i) => ({
      "@type": "ListItem",
      position: i + 1,
      name: `Day ${d.day}: ${d.title}`,
      url: `${SITE_URL}/brief/${d.date}`,
    })),
  };

  return (
    <div className="space-y-6 animate-slide-in">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <Breadcrumbs items={[{ name: "Timeline", href: "/timeline" }]} />
      <div>
        <p className="text-xs font-bold uppercase tracking-widest text-accent-red mb-2">Timeline</p>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight">The conflict, day by day</h1>
        <p className="text-muted text-sm mt-2 max-w-2xl">
          One entry per day since the morning briefs began: the day&apos;s headline, the key points and what to watch.
          Every entry links to its full brief with sources. The conflict began on February 28, 2026; the briefs, and so this archive, start on October 30 (day 245).
        </p>
      </div>

      {days.length === 0 && (
        <div className="glass-card p-6 text-sm text-muted">No briefs yet. The first entry appears after the next morning brief.</div>
      )}

      {days.length > 0 && (
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          {(["strike", "shipping", "diplomacy", "markets", "quiet"] as DayKind[]).map((kind) => (
            <div key={kind} className="glass-card px-4 py-3">
              <div className="text-xs uppercase tracking-widest text-muted">{kind === "quiet" ? "Quiet days" : `${KIND_LABEL[kind]} days`}</div>
              <div className="text-xl font-bold mt-1 tabular-nums">{counts[kind] ?? 0}</div>
            </div>
          ))}
        </div>
      )}

      {[...months.entries()].map(([month, list]) => (
        <section key={month} className="glass-card overflow-hidden">
          <div className="px-5 py-4 border-b border-card-border flex items-baseline justify-between">
            <h2 className="text-sm font-bold">{month}</h2>
            <span className="text-xs text-muted">{list.length} days</span>
          </div>
          <div className="p-5">
            <div className="relative">
              <div className="absolute left-[18px] top-2 bottom-2 w-px bg-gradient-to-b from-accent-red via-accent-amber to-accent-blue" />
              <ol className="space-y-7">
                {list.map((d) => (
                  <li key={d.date} className="relative flex gap-4 pl-10">
                    <div className={`absolute left-[13px] top-1.5 w-3 h-3 rounded-full ${KIND_CLASS[d.kind].dot} ring-[3px] ring-background`} />
                    <div className="flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className="text-xs font-mono text-muted-light tabular-nums">Day {d.day}</span>
                        <span className="text-xs text-muted">{d.dateLabel}</span>
                        <span className={`text-xs px-1.5 py-0.5 rounded-full font-bold uppercase tracking-wider ${KIND_CLASS[d.kind].chip}`}>
                          {KIND_LABEL[d.kind]}
                        </span>
                      </div>
                      <h3 className="text-sm font-semibold">
                        <Link href={`/brief/${d.date}`} className="hover:text-accent-blue transition-colors">
                          {d.title}
                        </Link>
                      </h3>
                      {d.keyPoints.length > 0 && (
                        <ul className="mt-2 space-y-1">
                          {d.keyPoints.map((k, i) => (
                            <li key={i} className="text-xs text-muted leading-relaxed flex gap-2">
                              <span className="text-accent-blue">•</span>
                              <span>{k}</span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>
      ))}
    </div>
  );
}
