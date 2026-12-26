import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import Breadcrumbs from "@/components/Breadcrumbs";
import SubscribeBox from "@/components/SubscribeBox";
import { ensureStarted } from "@/lib/db";
import { getWeekly, listWeekly, type WeeklyPrice } from "@/lib/weekly";
import { alternates, openGraph, twitter, SITE_URL } from "@/lib/seo";

export const dynamic = "force-dynamic";

/** A recap is dated the morning after the week it covers, not the moment it was (re)generated. */
function publishedAt(end: string): string {
  const d = new Date(`${end}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString();
}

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

interface PageProps {
  params: Promise<{ start: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  const { start } = await params;
  const w = getWeekly(start);
  if (!w) return { title: "Recap not found" };
  const path = `/weekly/${w.start}`;
  // The week label leads so it survives in search results; the headline follows in full.
  const weekOf = new Date(`${w.start}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
  const head = w.seoTitle ?? w.title;
  const year = w.start.slice(0, 4);
  const long = `${head} · Week of ${weekOf}, ${year}`;
  const short = `${head} · ${weekOf}, ${year}`;
  const title = { absolute: long.length <= 64 ? long : short.length <= 64 ? short : head };
  const desc = describe(w.summary.length < 110 && w.keyPoints?.[0] ? `${w.summary} ${w.keyPoints[0]}` : w.summary, w.keyPoints?.[0]);
  return {
    title,
    description: desc,
    alternates: alternates(path),
    openGraph: {
      ...openGraph({ title: w.title, description: desc, path, type: "article", imagePath: `${path}/opengraph-image` }),
      type: "article",
      publishedTime: publishedAt(w.end),
      modifiedTime: w.generatedAt,
      authors: [`${SITE_URL}/about`],
    },
    twitter: twitter({ title: w.title, description: desc, imagePath: `${path}/opengraph-image` }),
  };
}

function PriceCell({ name, p, unit = "$" }: { name: string; p: WeeklyPrice | null; unit?: string }) {
  if (!p) return null;
  const up = p.pct >= 0;
  return (
    <div className="rounded-xl border border-card-border bg-card-bg px-4 py-3">
      <div className="text-xs uppercase tracking-widest text-muted">{name}</div>
      <div className="mt-1 text-sm font-mono tabular-nums">
        {unit}{p.start.toFixed(2)} <span className="text-muted">to</span> {unit}{p.end.toFixed(2)}
      </div>
      <div className={`text-xs font-semibold tabular-nums ${up ? "text-accent-red" : "text-accent-green"}`}>
        {up ? "+" : ""}{p.pct.toFixed(1)}% over the week
      </div>
    </div>
  );
}

export default async function WeeklyPage({ params }: PageProps) {
  ensureStarted();
  const { start } = await params;
  const w = getWeekly(start);
  if (!w) notFound();

  const all = listWeekly();
  const idx = all.findIndex((x) => x.start === w.start);
  const newer = idx > 0 ? all[idx - 1] : null;
  const older = idx >= 0 && idx < all.length - 1 ? all[idx + 1] : null;
  const url = `${SITE_URL}/weekly/${w.start}`;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    headline: w.title.slice(0, 110),
    description: w.summary,
    image: [`${url}/opengraph-image`],
    datePublished: publishedAt(w.end),
    dateModified: w.generatedAt,
    author: { "@type": "Organization", name: "Crisis Watch", url: `${SITE_URL}/about` },
    publisher: { "@type": "Organization", name: "Crisis Watch", logo: { "@type": "ImageObject", url: `${SITE_URL}/icon` } },
    mainEntityOfPage: { "@type": "WebPage", "@id": url },
    url,
    articleSection: "Weekly recap",
    isBasedOn: w.days.map((d) => `${SITE_URL}/brief/${d.date}`),
  };

  return (
    <article className="max-w-3xl mx-auto px-4 py-8 animate-slide-in">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />

      <div className="mb-6">
        <Breadcrumbs items={[{ name: "Weekly Recap", href: "/weekly" }, { name: w.label, href: `/weekly/${w.start}` }]} />
      </div>

      <header className="space-y-4 mb-8">
        <div className="flex flex-wrap items-center gap-2 text-xs uppercase tracking-widest text-muted font-semibold">
          <span className="px-2 py-0.5 rounded-full bg-accent-amber/10 text-accent-amber">Weekly recap</span>
          <span>·</span>
          <span>{w.label}</span>
          <span>·</span>
          <span>Published <time dateTime={publishedAt(w.end)}>{new Date(publishedAt(w.end)).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric", timeZone: "UTC" })}</time></span>
          <span>·</span>
          <span>Days {w.days[0]?.day} to {w.days[w.days.length - 1]?.day}</span>
          <span>·</span>
          <span>{w.readingTime}</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight leading-tight">{w.title}</h1>
        <p className="text-base text-muted-light leading-relaxed">{w.summary}</p>
      </header>

      <section className="mb-8 rounded-2xl border border-card-border bg-card-bg p-5">
        <h2 className="text-xs uppercase tracking-widest text-muted font-bold">Key points</h2>
        <ul className="mt-3 space-y-2 text-[15px] text-foreground/90">
          {w.keyPoints.map((k) => (
            <li key={k} className="flex gap-3">
              <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-accent-blue" />
              <span>{k}</span>
            </li>
          ))}
        </ul>
      </section>

      {(w.brent || w.wti || w.gasoline) && (
        <section className="mb-8 grid grid-cols-1 sm:grid-cols-3 gap-3">
          <PriceCell name="Brent crude" p={w.brent} />
          <PriceCell name="WTI crude" p={w.wti} />
          <PriceCell name="RBOB gasoline" p={w.gasoline} />
        </section>
      )}

      <div className="prose-article space-y-5 text-[15px] leading-relaxed text-foreground/85">
        {w.sections.map((s) => (
          <section key={s.heading} className="space-y-3">
            <h2 className="text-lg font-bold tracking-tight text-foreground">{s.heading}</h2>
            {s.paragraphs.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </section>
        ))}
      </div>

      <section className="mt-10 rounded-2xl border border-card-border bg-card-bg p-5">
        <h2 className="text-xs uppercase tracking-widest text-muted font-bold">The week&apos;s daily briefs</h2>
        <ul className="mt-3 space-y-1.5 text-sm">
          {w.days.map((d) => (
            <li key={d.date} className="flex gap-3">
              <span className="w-32 shrink-0 text-xs text-muted tabular-nums">{d.dateLabel}</span>
              <Link href={`/brief/${d.date}`} className="text-accent-blue hover:underline leading-snug">
                {d.title}
              </Link>
            </li>
          ))}
        </ul>
        <p className="mt-3 text-xs leading-snug text-muted">
          This recap is generated automatically from the briefs above and the price histories on this site, then published without manual editing.
        </p>
      </section>

      <div className="mt-10">
        <SubscribeBox source={`weekly-${w.start}`} compact />
      </div>

      <nav className="mt-8 flex items-center justify-between text-sm">
        {older ? (
          <Link href={`/weekly/${older.start}`} className="text-accent-blue hover:underline">
            ← {older.label}
          </Link>
        ) : (
          <span />
        )}
        <Link href="/weekly" className="text-muted-light hover:text-foreground">
          All weeks
        </Link>
        {newer ? (
          <Link href={`/weekly/${newer.start}`} className="text-accent-blue hover:underline">
            {newer.label} →
          </Link>
        ) : (
          <span />
        )}
      </nav>
    </article>
  );
}
