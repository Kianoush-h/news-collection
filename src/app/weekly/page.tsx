import Link from "next/link";
import Breadcrumbs from "@/components/Breadcrumbs";
import SubscribeBox from "@/components/SubscribeBox";
import { ensureStarted } from "@/lib/db";
import { listWeekly } from "@/lib/weekly";
import { SITE_URL } from "@/lib/seo";

export const dynamic = "force-dynamic";

function move(p: { pct: number } | null): string {
  if (!p) return "";
  return `${p.pct >= 0 ? "+" : ""}${p.pct.toFixed(1)}%`;
}

export default function WeeklyIndexPage() {
  ensureStarted();
  const weeks = listWeekly();
  const [latest, ...rest] = weeks;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "Crisis Watch weekly recap",
    url: `${SITE_URL}/weekly`,
    hasPart: weeks.slice(0, 30).map((w) => ({
      "@type": "NewsArticle",
      headline: w.title,
      datePublished: new Date(new Date(`${w.end}T12:00:00Z`).getTime() + 86400000).toISOString(),
      url: `${SITE_URL}/weekly/${w.start}`,
    })),
  };

  return (
    <div className="max-w-3xl mx-auto px-4 py-8 space-y-8 animate-slide-in">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <Breadcrumbs items={[{ name: "Weekly Recap", href: "/weekly" }]} />

      <header className="space-y-3">
        <div className="text-[10px] uppercase tracking-widest text-accent-amber font-bold">Weekly recap</div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight leading-tight">The conflict, week by week</h1>
        <p className="text-sm text-muted-light leading-relaxed">
          Written every Monday morning from the week&apos;s seven daily briefs and the price moves. Each recap links to the briefs it came from.
        </p>
      </header>

      {latest ? (
        <Link
          href={`/weekly/${latest.start}`}
          className="block rounded-2xl border border-card-border bg-card-bg p-5 sm:p-6 transition-colors hover:border-card-border-hover"
        >
          <div className="flex items-center gap-2 text-[10px] uppercase tracking-widest text-muted font-semibold">
            <span className="px-2 py-0.5 rounded-full bg-accent-amber/10 text-accent-amber">Latest week</span>
            <span>{latest.label}</span>
            <span>·</span>
            <span>{latest.readingTime}</span>
          </div>
          <h2 className="mt-3 text-xl font-bold tracking-tight leading-snug">{latest.title}</h2>
          <p className="mt-2 text-sm text-muted-light leading-relaxed">{latest.summary}</p>
          {latest.brent && (
            <p className="mt-3 text-xs text-muted">
              Brent over the week: ${latest.brent.start.toFixed(2)} to ${latest.brent.end.toFixed(2)} ({move(latest.brent)})
            </p>
          )}
          <span className="mt-4 inline-block text-sm font-semibold text-accent-blue">Read the recap →</span>
        </Link>
      ) : (
        <div className="rounded-2xl border border-card-border bg-card-bg p-6 text-sm text-muted-light">
          The first recap is written on Monday morning after a full week of briefs.
        </div>
      )}

      <SubscribeBox source="weekly-index" />

      {rest.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-bold uppercase tracking-widest text-muted">Earlier weeks</h2>
          <ul className="divide-y divide-card-border rounded-2xl border border-card-border bg-card-bg">
            {rest.map((w) => (
              <li key={w.start}>
                <Link href={`/weekly/${w.start}`} className="flex flex-wrap items-baseline gap-x-4 gap-y-1 px-5 py-3.5 hover:bg-white/[0.03]">
                  <span className="w-52 shrink-0 text-xs text-muted tabular-nums">{w.label}</span>
                  <span className="text-sm font-medium leading-snug">{w.title}</span>
                  {w.brent && <span className="ml-auto text-xs text-muted tabular-nums">Brent {move(w.brent)}</span>}
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
