import type { Metadata } from "next";
import Link from "next/link";
import Breadcrumbs from "@/components/Breadcrumbs";
import LiveChart from "@/components/LiveChartLazy";
import SubscribeBox from "@/components/SubscribeBox";
import { dbGet, ensureStarted } from "@/lib/db";
import { latestBrief, dateLabel, todayInToronto } from "@/lib/brief";
import { alternates, openGraph, twitter, SITE_URL } from "@/lib/seo";

export const dynamic = "force-dynamic";

interface Quote {
  price: number;
  change: number;
  changePct: number;
}
interface Prices {
  oil?: { brent?: Quote; wti?: Quote };
  gasoline?: Quote;
  naturalGas?: Quote;
  updatedAt?: string;
}
interface Point {
  time: string;
  value: number;
}

function changeOver(points: Point[], days: number): { abs: number; pct: number } | null {
  if (points.length < days + 1) return null;
  const now = points[points.length - 1].value;
  const then = points[points.length - 1 - days].value;
  if (!now || !then) return null;
  return { abs: now - then, pct: ((now - then) / then) * 100 };
}

const fmt = (n: number | undefined, d = 2) => (n == null ? "—" : `$${n.toFixed(d)}`);
const signed = (n: number, d = 2, prefix = "$") => `${n >= 0 ? "+" : "-"}${prefix}${Math.abs(n).toFixed(d)}`;
const signedPct = (n: number) => `${n >= 0 ? "+" : ""}${n.toFixed(1)}%`;

function load() {
  ensureStarted();
  const prices = dbGet<Prices>("prices");
  const brentHist = dbGet<Point[]>("history:BZ=F") ?? [];
  const wtiHist = dbGet<Point[]>("history:CL=F") ?? [];
  const brief = latestBrief();
  const today = todayInToronto();
  const day = Math.max(1, Math.floor((new Date(`${today}T12:00:00Z`).getTime() - new Date("2026-02-28T12:00:00Z").getTime()) / 86400000) + 1);
  return { prices, brentHist, wtiHist, brief, today, day };
}

/** "Dec 26" */
function shortDay(date: string): string {
  return new Date(`${date}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", timeZone: "UTC" });
}

export async function generateMetadata(): Promise<Metadata> {
  const { prices, today } = load();
  const brent = prices?.oil?.brent;
  const title = brent
    ? `Oil Price Today: Brent ${fmt(brent.price)} (${shortDay(today)})`
    : `Oil Price Today: Brent and WTI (${shortDay(today)})`;
  const description = brent
    ? `Brent crude is ${fmt(brent.price)} a barrel today, ${signed(brent.change)} (${signedPct(brent.changePct)}) on the day. WTI, 60-day chart, the week and the month, and what moved oil, updated every 5 minutes.`
    : "Today's Brent and WTI crude oil prices with the 60-day chart, the week and the month in one glance, and what moved oil, updated every 5 minutes.";
  return {
    title,
    description,
    keywords: ["Brent crude price today", "oil price today", "WTI price today", "crude oil price", "Iran war oil price", "Brent chart"],
    alternates: alternates("/oil-price-today"),
    openGraph: openGraph({ title, description, path: "/oil-price-today" }),
    twitter: twitter({ title, description, imagePath: "/oil-price-today/opengraph-image" }),
  };
}

const FAQ = [
  {
    q: "What is Brent crude?",
    a: "Brent is the price of light sweet crude oil loaded in the North Sea and the benchmark for roughly two thirds of the world's seaborne oil. Gulf exports that pass through the Strait of Hormuz are priced off Brent-linked markers, which is why it reacts first to a Strait disruption.",
  },
  {
    q: "Why is Brent higher than WTI?",
    a: "WTI is priced at Cushing, Oklahoma, inland in the United States, and has to be moved by pipeline to the coast before it can be shipped. Brent is seaborne. When a supply shock hits the seaborne market, Brent rises more and the gap between the two widens.",
  },
  {
    q: "How does the oil price reach the pump?",
    a: "Crude is roughly half of the retail price of a gallon of gasoline in the United States; refining, distribution, retail margins and taxes make up the rest. A $10 move in crude is worth about 24 cents a gallon, and it takes one to three weeks to show up at the pump.",
  },
  {
    q: "Where do these prices come from?",
    a: "Front-month Brent (BZ=F) and WTI (CL=F) futures from Yahoo Finance, refreshed every five minutes while markets are open. The last point on the chart is the live price; earlier points are daily closes.",
  },
];

export default function OilPriceTodayPage() {
  const { prices, brentHist, wtiHist, brief, today, day } = load();
  const brent = prices?.oil?.brent;
  const wti = prices?.oil?.wti;
  const w7 = changeOver(brentHist, 5); // five trading days
  const m30 = changeOver(brentHist, 21); // about a month of trading days
  const high60 = brentHist.length ? Math.max(...brentHist.map((p) => p.value)) : null;
  const low60 = brentHist.length ? Math.min(...brentHist.map((p) => p.value)) : null;
  const spread = brent && wti ? brent.price - wti.price : null;
  const markets = brief?.sections.find((s) => /market/i.test(s.heading));
  const url = `${SITE_URL}/oil-price-today`;

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
    },
    {
      "@context": "https://schema.org",
      "@type": "WebPage",
      name: `Brent crude oil price today, ${dateLabel(today)}`,
      url,
      dateModified: prices?.updatedAt ?? new Date().toISOString(),
      isPartOf: { "@type": "WebSite", name: "Crisis Watch", url: SITE_URL },
    },
  ];

  return (
    <div className="space-y-6 animate-slide-in">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <Breadcrumbs items={[{ name: "Oil & Energy", href: "/oil-energy" }, { name: "Oil price today", href: "/oil-price-today" }]} />

      <header>
        <p className="text-xs font-bold uppercase tracking-widest text-accent-amber mb-2">Updated every 5 minutes</p>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight">Brent crude oil price today, {dateLabel(today)}</h1>
        <p className="text-muted text-sm mt-2 max-w-2xl">
          The number, how it got here over the week and the month, and what moved it, in one page. Day {day} of the Iran-US conflict.
        </p>
      </header>

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4" aria-label="Today's prices">
        <div className="glass-card p-5 border-accent-amber/30">
          <div className="text-xs uppercase tracking-widest text-muted">Brent crude</div>
          <div className="mt-2 text-3xl font-bold tabular-nums">{fmt(brent?.price)}</div>
          {brent && (
            <div className={`mt-1 text-sm font-semibold tabular-nums ${brent.change >= 0 ? "text-accent-red" : "text-accent-green"}`}>
              {signed(brent.change)} ({signedPct(brent.changePct)}) today
            </div>
          )}
        </div>
        <div className="glass-card p-5">
          <div className="text-xs uppercase tracking-widest text-muted">WTI crude</div>
          <div className="mt-2 text-3xl font-bold tabular-nums">{fmt(wti?.price)}</div>
          {wti && (
            <div className={`mt-1 text-sm font-semibold tabular-nums ${wti.change >= 0 ? "text-accent-red" : "text-accent-green"}`}>
              {signed(wti.change)} ({signedPct(wti.changePct)}) today
            </div>
          )}
        </div>
        <div className="glass-card p-5">
          <div className="text-xs uppercase tracking-widest text-muted">Brent, this week</div>
          <div className="mt-2 text-3xl font-bold tabular-nums">{w7 ? signedPct(w7.pct) : "—"}</div>
          {w7 && <div className="mt-1 text-sm text-muted tabular-nums">{signed(w7.abs)} over 5 trading days</div>}
        </div>
        <div className="glass-card p-5">
          <div className="text-xs uppercase tracking-widest text-muted">Brent, this month</div>
          <div className="mt-2 text-3xl font-bold tabular-nums">{m30 ? signedPct(m30.pct) : "—"}</div>
          {m30 && <div className="mt-1 text-sm text-muted tabular-nums">{signed(m30.abs)} over 21 trading days</div>}
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <LiveChart data={brentHist} title="Brent Crude Oil" subtitle="Price per barrel, 60 days" color="#ff3b3b" unit="$" height={240} />
        <LiveChart data={wtiHist} title="WTI Crude Oil" subtitle="Price per barrel, 60 days" color="#ffb020" unit="$" height={240} />
      </div>

      <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="glass-card p-5">
          <div className="text-xs uppercase tracking-widest text-muted">60-day range</div>
          <div className="mt-2 text-lg font-bold tabular-nums">
            {low60 != null ? fmt(low60) : "—"} <span className="text-muted font-normal">to</span> {high60 != null ? fmt(high60) : "—"}
          </div>
          <p className="text-xs text-muted mt-1">Lowest and highest daily close of the last 60 days.</p>
        </div>
        <div className="glass-card p-5">
          <div className="text-xs uppercase tracking-widest text-muted">Brent minus WTI</div>
          <div className="mt-2 text-lg font-bold tabular-nums">{spread != null ? signed(spread) : "—"}</div>
          <p className="text-xs text-muted mt-1">The gap widens when the seaborne market is under more stress than the US inland market.</p>
        </div>
        <div className="glass-card p-5">
          <div className="text-xs uppercase tracking-widest text-muted">Gasoline futures</div>
          <div className="mt-2 text-lg font-bold tabular-nums">{prices?.gasoline ? `${fmt(prices.gasoline.price)} / gal` : "—"}</div>
          <p className="text-xs text-muted mt-1">
            RBOB, the wholesale gasoline contract. See{" "}
            <Link href="/gas-prices-today" className="text-accent-blue hover:underline">
              gas prices today
            </Link>
            .
          </p>
        </div>
      </section>

      {markets && brief && (
        <section className="glass-card p-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-3">
            <h2 className="text-sm font-bold">What moved oil today</h2>
            <Link href={`/brief/${brief.date}`} className="text-xs text-accent-blue hover:underline">
              From the brief of {brief.dateLabel} →
            </Link>
          </div>
          <div className="space-y-3 text-sm text-foreground/85 leading-relaxed">
            {markets.paragraphs.map((p, i) => (
              <p key={i}>{p}</p>
            ))}
          </div>
        </section>
      )}

      <section className="glass-card p-5">
        <h2 className="text-sm font-bold mb-3">Questions people ask</h2>
        <dl className="space-y-4">
          {FAQ.map((f) => (
            <div key={f.q}>
              <dt className="text-sm font-semibold">{f.q}</dt>
              <dd className="text-sm text-muted leading-relaxed mt-1">{f.a}</dd>
            </div>
          ))}
        </dl>
        <p className="text-xs text-muted mt-4">
          Background:{" "}
          <Link href="/blog/brent-vs-wti-gulf-crisis" className="text-accent-blue hover:underline">
            why Brent and WTI split during a Gulf crisis
          </Link>{" "}
          and{" "}
          <Link href="/blog/how-iran-us-war-affects-gas-prices" className="text-accent-blue hover:underline">
            how the war reaches the pump
          </Link>
          .
        </p>
      </section>

      <SubscribeBox source="oil-price-today" compact />
    </div>
  );
}
