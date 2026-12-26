import type { Metadata } from "next";
import Link from "next/link";
import Breadcrumbs from "@/components/Breadcrumbs";
import LiveChart from "@/components/LiveChartLazy";
import SubscribeBox from "@/components/SubscribeBox";
import { dbGet, ensureStarted } from "@/lib/db";
import { dateLabel, todayInToronto } from "@/lib/brief";
import { alternates, openGraph, twitter, SITE_URL } from "@/lib/seo";

export const dynamic = "force-dynamic";

interface Quote {
  price: number;
  change: number;
  changePct: number;
}
interface Prices {
  gasoline?: Quote;
  oil?: { brent?: Quote };
  updatedAt?: string;
}
interface StateRow {
  state: string;
  price: number;
  change: string;
}
interface Point {
  time: string;
  value: number;
}

const FEDERAL_TAX = 0.184;

function load() {
  ensureStarted();
  const prices = dbGet<Prices>("prices");
  const states = dbGet<StateRow[]>("derived:gasByState") ?? [];
  const rbobHist = dbGet<Point[]>("history:RB=F") ?? [];
  return { prices, states, rbobHist, today: todayInToronto() };
}

const fmt = (n: number | undefined) => (n == null ? "—" : `$${n.toFixed(2)}`);

export async function generateMetadata(): Promise<Metadata> {
  const { prices, states, today } = load();
  const top = states[0];
  const title = `Gas Prices Today by State (${dateLabel(today).replace(/, \d{4}$/, "")})`;
  const description = top
    ? `Estimated pump prices today in the ten most expensive US states, led by ${top.state} at ${fmt(top.price)} a gallon, from live RBOB futures (${fmt(prices?.gasoline?.price)}) plus state taxes.`
    : "Estimated US pump prices today by state, from the live RBOB gasoline futures price plus each state's fuel taxes. Updated every 5 minutes.";
  return {
    title,
    description,
    keywords: ["gas prices today", "gas prices by state", "California gas price today", "gasoline price today", "Iran war gas prices", "RBOB futures"],
    alternates: alternates("/gas-prices-today"),
    openGraph: openGraph({ title, description, path: "/gas-prices-today" }),
    twitter: twitter({ title, description, imagePath: "/gas-prices-today/opengraph-image" }),
  };
}

const FAQ = [
  {
    q: "Are these the prices at the pump right now?",
    a: "They are estimates, not a survey of stations. Each figure is the live wholesale gasoline price (RBOB futures) with a typical rack and retail margin added, plus the federal tax of 18.4 cents and that state's own fuel taxes. Real street prices vary by a few tens of cents between stations and lag the wholesale market by one to three weeks.",
  },
  {
    q: "Why is California always the highest?",
    a: "California has the highest state fuel taxes and fees in the country and requires a cleaner-burning gasoline blend that few refineries outside the state make, so it cannot import cheap supply quickly when something goes wrong.",
  },
  {
    q: "How fast does a crude oil move reach the pump?",
    a: "Wholesale gasoline reacts to crude within hours. Station prices follow over one to three weeks on the way up and more slowly on the way down, which is why the chart on this page runs ahead of what you pay.",
  },
  {
    q: "What does the Strait of Hormuz have to do with US gas prices?",
    a: "The United States imports little Gulf crude, but oil is one global market. When Gulf barrels are at risk, every seaborne barrel reprices, Brent rises, US refiners pay more, and the pump follows.",
  },
];

export default function GasPricesTodayPage() {
  const { prices, states, rbobHist, today } = load();
  const rbob = prices?.gasoline;
  const url = `${SITE_URL}/gas-prices-today`;

  const jsonLd = [
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: FAQ.map((f) => ({ "@type": "Question", name: f.q, acceptedAnswer: { "@type": "Answer", text: f.a } })),
    },
    {
      "@context": "https://schema.org",
      "@type": "Dataset",
      name: `Estimated US gas prices by state, ${dateLabel(today)}`,
      description: "Estimated retail gasoline prices for the ten most expensive US states, derived from RBOB gasoline futures plus state and federal fuel taxes.",
      url,
      dateModified: prices?.updatedAt ?? new Date().toISOString(),
      creator: { "@type": "Organization", name: "Crisis Watch", url: SITE_URL },
      license: "https://creativecommons.org/licenses/by/4.0/",
      temporalCoverage: today,
      spatialCoverage: { "@type": "Place", name: "United States" },
      keywords: ["gas prices", "gasoline", "RBOB", "fuel tax", "Iran-US conflict"],
      variableMeasured: "Estimated retail gasoline price per gallon, USD",
    },
  ];

  return (
    <div className="space-y-6 animate-slide-in">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }} />
      <Breadcrumbs items={[{ name: "War Impact", href: "/impact" }, { name: "Gas prices today", href: "/gas-prices-today" }]} />

      <header>
        <p className="text-xs font-bold uppercase tracking-widest text-accent-amber mb-2">Estimates, updated every 5 minutes</p>
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight">US gas prices today by state, {dateLabel(today)}</h1>
        <p className="text-muted text-sm mt-2 max-w-2xl">
          What a gallon likely costs in the ten most expensive states right now, worked out from the live wholesale gasoline price and each state&apos;s taxes.
          These are estimates, not station surveys; the method is below the table.
        </p>
      </header>

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="glass-card p-5 border-accent-amber/30">
          <div className="text-xs uppercase tracking-widest text-muted">Wholesale gasoline (RBOB)</div>
          <div className="mt-2 text-3xl font-bold tabular-nums">{fmt(rbob?.price)}</div>
          {rbob && (
            <div className={`mt-1 text-sm font-semibold tabular-nums ${rbob.change >= 0 ? "text-accent-red" : "text-accent-green"}`}>
              {rbob.change >= 0 ? "+" : "-"}${Math.abs(rbob.change).toFixed(2)} ({rbob.changePct >= 0 ? "+" : ""}{rbob.changePct.toFixed(1)}%) today
            </div>
          )}
        </div>
        <div className="glass-card p-5">
          <div className="text-xs uppercase tracking-widest text-muted">Most expensive state</div>
          <div className="mt-2 text-3xl font-bold tabular-nums">{states[0] ? fmt(states[0].price) : "—"}</div>
          <div className="mt-1 text-sm text-muted">{states[0]?.state ?? ""}</div>
        </div>
        <div className="glass-card p-5">
          <div className="text-xs uppercase tracking-widest text-muted">Tenth most expensive</div>
          <div className="mt-2 text-3xl font-bold tabular-nums">{states[9] ? fmt(states[9].price) : "—"}</div>
          <div className="mt-1 text-sm text-muted">{states[9]?.state ?? ""}</div>
        </div>
        <div className="glass-card p-5">
          <div className="text-xs uppercase tracking-widest text-muted">Brent crude</div>
          <div className="mt-2 text-3xl font-bold tabular-nums">{fmt(prices?.oil?.brent?.price)}</div>
          <div className="mt-1 text-sm text-muted">
            <Link href="/oil-price-today" className="text-accent-blue hover:underline">
              Oil price today →
            </Link>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="glass-card overflow-hidden">
          <div className="px-5 py-4 border-b border-card-border">
            <h2 className="text-sm font-bold">Estimated price per gallon by state</h2>
            <p className="text-xs text-muted mt-0.5">Ten most expensive states; change is against a pre-conflict wholesale price of $2.80</p>
          </div>
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-card-border">
                <th className="text-left px-5 py-3 text-xs text-muted font-semibold uppercase tracking-wider">State</th>
                <th className="text-right px-5 py-3 text-xs text-muted font-semibold uppercase tracking-wider">Est. price</th>
                <th className="text-right px-5 py-3 text-xs text-muted font-semibold uppercase tracking-wider">Since Feb 27</th>
              </tr>
            </thead>
            <tbody>
              {states.map((row) => (
                <tr key={row.state} className="border-b border-card-border">
                  <td className="px-5 py-2.5 font-medium">{row.state}</td>
                  <td className="px-5 py-2.5 text-right font-mono font-bold tabular-nums">{`$${row.price.toFixed(2)}`}</td>
                  <td className={`px-5 py-2.5 text-right font-mono tabular-nums text-xs ${row.change.startsWith("+") ? "text-accent-red" : "text-accent-green"}`}>{row.change}</td>
                </tr>
              ))}
              {states.length === 0 && (
                <tr>
                  <td colSpan={3} className="px-5 py-6 text-center text-muted">Loading the latest wholesale price…</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <LiveChart data={rbobHist} title="RBOB Gasoline Futures" subtitle="Wholesale price per gallon, 60 days" color="#ffb020" unit="$" height={300} />
      </div>

      <section className="glass-card p-5 text-sm leading-relaxed text-foreground/80">
        <h2 className="text-sm font-bold mb-2">How the estimate is made</h2>
        <p>
          Estimated pump price = RBOB futures price × a typical rack markup + distribution and retail margin + federal tax (${FEDERAL_TAX.toFixed(3)}) + the state&apos;s
          own fuel taxes and fees. The state tax table covers the ten states with the highest taxes, which is why those are the ten shown. The RBOB price is the live
          front-month contract from Yahoo Finance. The number is a guide to direction and gaps between states, not a quote for a particular station.
        </p>
      </section>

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
          <Link href="/blog/how-iran-us-war-affects-gas-prices" className="text-accent-blue hover:underline">
            how the Iran-US war affects gas prices at the pump
          </Link>
          .
        </p>
      </section>

      <SubscribeBox source="gas-prices-today" compact />
    </div>
  );
}
