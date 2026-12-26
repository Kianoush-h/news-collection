import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Breadcrumbs from "@/components/Breadcrumbs";
import SubscribeBox from "@/components/SubscribeBox";
import { ensureStarted } from "@/lib/db";
import { getBrief, listBriefs, type Brief, dateLabel } from "@/lib/brief";
import { getWeekly, weekStart } from "@/lib/weekly";
import { alternates, openGraph, twitter, SITE_URL } from "@/lib/seo";

export const dynamic = "force-dynamic";

/** Cuts on a word boundary so the snippet never ends mid-word. */
function shortText(text: string, max = 155): string {
  const clean = text.replace(/,? according to [a-z0-9.-]+\.(?:com|net|org|tv|ir|co\.uk|ca)\b/gi, "").replace(/\s+/g, " ").replace(/([a-z]{2,}[.!?])([A-Z])/g, "$1 $2").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  // Prefer a whole sentence; fall back to a word boundary.
  // The last sentence end that is not an abbreviation such as "U.S." or "Dr.".
  let sentence = -1;
  for (const m of cut.matchAll(/[.!?](?= [A-Z])/g)) {
    const before = cut.slice(Math.max(0, m.index - 3), m.index);
    if (/[A-Z]\.[A-Z]$|^[A-Z]$|\b(?:Dr|Mr|Mrs|Ms|St|No|vs)$/.test(before)) continue;
    sentence = m.index;
  }
  if (sentence > max - 95) return cut.slice(0, sentence + 1);
  const space = cut.lastIndexOf(" ");
  return `${cut.slice(0, space > max - 40 ? space : max - 1).replace(/[,;:]$/, "")}…`;
}

/** The description: whole sentences when they fit, otherwise the first key point if it reads as one. */
function describe(text: string, keyPoint?: string): string {
  const d = shortText(text);
  if (!d.endsWith("…")) return d;
  const k = keyPoint ? shortText(keyPoint) : "";
  return k.length >= 70 && !k.endsWith("…") ? k : d;
}

/** "Dec 25, 2026" */
function shortDate(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" });
}

/** A brief written later carries the day it was actually written; the rest went out at 06:00 Toronto. */
function publishedAt(b: Brief): string {
  return `${b.date}T11:00:00Z`;
}

/** A corrected brief was last modified on the correction day. */
function modifiedAt(b: Brief): string {
  if (b.backfilled) return b.generatedAt;
  return b.corrected ? `${b.corrected}T22:00:00Z` : b.generatedAt;
}

interface PageProps {
  params: Promise<{ date: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { date } = await params;
  const b = getBrief(date);
  if (!b) return { title: "Brief not found" };
  const path = `/brief/${b.date}`;
  // Full headline, never cut mid-phrase; the date rides along only when the whole thing stays short.
  const head = b.seoTitle ?? b.title;
  const day = shortDate(b.date);
  const title = { absolute: `${head} · ${day}`.length <= 64 ? `${head} · ${day}` : head };
  const base = b.summary.length < 110 && b.keyPoints[0] ? `${b.summary} ${b.keyPoints[0]}` : b.summary;
  // A summary another day also uses gets the date in front, so every page describes itself.
  const twin = listBriefs().some((o) => o.date !== b.date && o.summary.slice(0, 80) === b.summary.slice(0, 80));
  const desc = describe(twin ? `${shortDate(b.date)}: ${base}` : base, b.keyPoints[0]);
  return {
    title,
    description: desc,
    alternates: alternates(b.duplicateOf ? `/brief/${b.duplicateOf}` : path),
    openGraph: {
      ...openGraph({ title: b.title, description: desc, path, type: "article", imagePath: `${path}/opengraph-image` }),
      type: "article",
      publishedTime: publishedAt(b),
      modifiedTime: modifiedAt(b),
      authors: [`${SITE_URL}/about`],
    },
    twitter: twitter({ title: b.title, description: desc, imagePath: `${path}/opengraph-image` }),
  };
}

export default async function BriefPage({ params }: PageProps) {
  ensureStarted();
  const { date } = await params;
  const b = getBrief(date);
  if (!b) notFound();

  const all = listBriefs();
  const idx = all.findIndex((x) => x.date === b.date);
  const newer = idx > 0 ? all[idx - 1] : null;
  const older = idx >= 0 && idx < all.length - 1 ? all[idx + 1] : null;
  const url = `${SITE_URL}/brief/${b.date}`;
  const week = getWeekly(weekStart(b.date));

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    headline: b.title.slice(0, 110),
    description: b.summary,
    image: [`${url}/opengraph-image`],
    datePublished: publishedAt(b),
    dateModified: modifiedAt(b),
    author: { "@type": "Organization", name: "Crisis Watch", url: `${SITE_URL}/about` },
    publisher: { "@type": "Organization", name: "Crisis Watch", logo: { "@type": "ImageObject", url: `${SITE_URL}/icon` } },
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    url,
    articleSection: "Daily brief",
    isBasedOn: b.sources.map((s) => s.url),
  };

  return (
    <article className="max-w-3xl mx-auto px-4 py-8 animate-slide-in">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />

      <div className="mb-6">
        <Breadcrumbs items={[{ name: "Daily Brief", href: "/brief" }, { name: b.dateLabel, href: `/brief/${b.date}` }]} />
      </div>

      <header className="space-y-4 mb-8">
        <div className="flex items-center gap-2 text-xs uppercase tracking-widest text-muted font-semibold">
          <span className="px-2 py-0.5 rounded-full bg-accent-red/10 text-accent-red">Daily brief</span>
          <span>·</span>
          <time dateTime={b.date}>{b.dateLabel}</time>
          {b.backfilled && (
            <>
              <span>·</span>
              <span>Written <time dateTime={b.generatedAt}>{dateLabel(b.backfilled)}</time></span>
            </>
          )}
          <span>·</span>
          <span>{b.readingTime}</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight leading-tight">{b.title}</h1>
        <p className="text-base text-muted-light leading-relaxed">{b.summary}</p>
      </header>

      <section className="mb-8 rounded-2xl border border-card-border bg-card-bg p-5">
        <h2 className="text-xs uppercase tracking-widest text-muted font-bold">Key points</h2>
        <ul className="mt-3 space-y-2 text-[15px] text-foreground/90">
          {b.keyPoints.map((k) => (
            <li key={k} className="flex gap-3">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent-blue" />
              <span>{k}</span>
            </li>
          ))}
        </ul>
      </section>

      <div className="prose-article space-y-5 text-[15px] leading-relaxed text-foreground/85">
        {b.sections.map((s) => (
          <section key={s.heading} className="space-y-3">
            <h2 className="text-lg font-bold tracking-tight text-foreground">{s.heading}</h2>
            {s.paragraphs.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </section>
        ))}
      </div>

      {b.backfilled && (
        <p className="mt-8 rounded-xl border border-card-border bg-card-bg px-4 py-3 text-xs leading-snug text-muted">
          Written on {dateLabel(b.backfilled)} from the headlines and market closes archived for this day; the site had no brief for it at the time.
        </p>
      )}

      {b.corrected && (
        <p className="mt-8 rounded-xl border border-accent-amber/30 bg-accent-amber/5 px-4 py-3 text-xs leading-snug text-accent-amber">
          Correction, {b.corrected}: the market figures in this brief were replaced with the actual closes for the day. The price feed used when it was written had been serving stale values.
        </p>
      )}

      {b.sources.length > 0 && (
        <section className="mt-10 rounded-2xl border border-card-border bg-card-bg p-5">
          <h2 className="text-xs uppercase tracking-widest text-muted font-bold">Sources used</h2>
          <ul className="mt-3 space-y-1.5 text-sm">
            {b.sources.map((s) => (
              <li key={s.url} className="break-words">
                <a href={s.url} target="_blank" rel="noopener nofollow" className="text-accent-blue hover:underline">
                  {s.title}
                </a>
                {s.source && <span className="text-muted"> — {s.source}</span>}
              </li>
            ))}
          </ul>
          <p className="mt-3 text-xs leading-snug text-muted">
            This brief is generated automatically from the headlines above and the live figures on this site, then published without manual editing. Prices are the values shown on the dashboard at generation time.
          </p>
        </section>
      )}

      {week && (
        <p className="mt-8 text-sm text-muted-light">
          The week this brief belongs to, in one page:{" "}
          <Link href={`/weekly/${week.start}`} className="text-accent-blue hover:underline">
            {week.title}
          </Link>
        </p>
      )}

      <div className="mt-10">
        <SubscribeBox source={`brief-${b.date}`} compact />
      </div>

      <nav className="mt-8 flex items-center justify-between text-sm">
        {older ? (
          <Link href={`/brief/${older.date}`} className="text-accent-blue hover:underline">
            ← {older.dateLabel}
          </Link>
        ) : (
          <span />
        )}
        <Link href="/brief" className="text-muted-light hover:text-foreground">
          All briefs
        </Link>
        {newer ? (
          <Link href={`/brief/${newer.date}`} className="text-accent-blue hover:underline">
            {newer.dateLabel} →
          </Link>
        ) : (
          <span />
        )}
      </nav>
    </article>
  );
}
