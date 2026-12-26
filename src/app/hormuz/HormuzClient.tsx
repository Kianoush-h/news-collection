"use client";

import type { InitialData } from "@/lib/initial";

import Link from "next/link";
import StatCard from "@/components/StatCard";
import LiveChart from "@/components/LiveChartLazy";
import { IconOil, IconShip, IconAnchor, IconClock } from "@/components/Icons";
import { useLiveData, useFetchOnce } from "@/hooks/useLiveData";
import ShareButton from "@/components/ShareButton";
import dynamic from "next/dynamic";

const HormuzMap = dynamic(() => import("@/components/HormuzMap"), {
  ssr: false,
  loading: () => (
    <div className="h-[560px] glass-card flex items-center justify-center text-muted text-sm text-center px-6">Interactive map of the Strait of Hormuz: the shipping lane, the Gulf export terminals and the latest thermal hotspots. It loads in the browser.</div>
  ),
});
import Breadcrumbs from "@/components/Breadcrumbs";

const hormuzPlaceJsonLd = {
  "@context": "https://schema.org",
  "@type": "Place",
  name: "Strait of Hormuz",
  description:
    "The Strait of Hormuz is a 21-mile-wide waterway between Iran and Oman through which roughly 20% of the world's oil and a third of seaborne LNG transit. As of 2026 the strait is under IRGC naval blockade.",
  geo: {
    "@type": "GeoCoordinates",
    latitude: 26.5667,
    longitude: 56.25,
  },
  containedInPlace: {
    "@type": "Place",
    name: "Persian Gulf",
  },
  url: "https://www.crisiswatch.ca/hormuz",
};

interface MetaData {
  dayOfBlockade: number;
  straitStatus: { status: string; oilFlow: string; oilFlowDetail: string; shipsRerouted: number; shipsWaiting: number; avgDelay: string };
  shipTrackingData: { name: string; before: number | string; now: number | string; status: string }[];
}

interface HistoryData {
  data: { time: string; value: number }[];
}

export default function HormuzClient({ initial }: { initial: InitialData }) {
  const { data: meta } = useLiveData<MetaData>("/api/meta", 3600000, initial.meta as unknown as MetaData);
  const { data: oilHistory } = useFetchOnce<HistoryData>("/api/history?symbol=BZ=F&days=60", initial.histories["BZ=F"] ?? null);
  const strait = meta?.straitStatus;

  return (
    <div className="space-y-6 animate-slide-in">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(hormuzPlaceJsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <Breadcrumbs items={[{ name: "Strait of Hormuz", href: "/hormuz" }]} />
      {/* Page Header */}
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight">
            <span className="gradient-text-blue">Strait of Hormuz</span> Tracker
          </h1>
          <p className="text-muted text-sm mt-1">
            Real-time monitoring of the world&apos;s most critical oil chokepoint
          </p>
        </div>
        <ShareButton title="Strait of Hormuz Live Tracker — Ship Blockade & Oil Flow" variant="pill" />
      </div>

      {/* Static intro — crawler-readable summary */}
      <section className="glass-card p-5 text-sm leading-relaxed text-foreground/80">
        <p>
          The Strait of Hormuz is the 21-mile-wide waterway through which
          roughly 20% of the world&apos;s oil and about a third of seaborne LNG
          transit. As of 2026 the strait is under IRGC naval blockade,
          forcing major oil tankers around the Cape of Good Hope and adding
          roughly 14 days to Asia-Europe routes. For the underlying
          geography and history, see our explainer on{" "}
          <Link
            href="/blog/strait-of-hormuz-oil-chokepoint"
            className="text-accent-blue hover:underline"
          >
            why the Strait is the world&apos;s most critical oil chokepoint
          </Link>{" "}
          and our reference page on{" "}
          <Link
            href="/blog/world-oil-percentage-strait-of-hormuz"
            className="text-accent-blue hover:underline"
          >
            what percentage of world oil passes through Hormuz
          </Link>
          . For the resulting market move, see the{" "}
          <Link href="/oil-energy" className="text-accent-blue hover:underline">
            Oil &amp; Energy dashboard
          </Link>
          .
        </p>
      </section>

      {/* Blockade Status Banner */}
      <div className="relative overflow-hidden rounded-2xl border border-accent-red/20">
        <div className="absolute inset-0 bg-gradient-to-r from-red-950/40 to-transparent" />
        <div className="relative px-5 py-4">
          <div className="flex items-center gap-3 mb-2">
            <span className="flex h-5 w-5 items-center justify-center">
              <span className="absolute h-3 w-3 rounded-full bg-accent-red/40 animate-ping" />
              <span className="relative h-2 w-2 rounded-full bg-accent-red" />
            </span>
            <span className="font-bold text-accent-red text-sm tracking-wide">
              STRAIT STATUS: {strait?.status ?? "—"}
            </span>
            <span className="text-xs text-muted">
              Day {meta?.dayOfBlockade ?? "—"} of IRGC naval blockade
            </span>
          </div>
          <p className="text-sm text-foreground/70 leading-relaxed">
            The status is a model, not vessel tracking: half the score is the Brent premium over a $75 baseline,
            half is the share of the last 36 hours of conflict coverage that is about tankers, the Strait and the
            blockade. Below 30 reads OPEN, 30 to 70 RESTRICTED, above 70 CLOSED. See the{" "}
            <Link href="/about" className="text-accent-blue hover:underline">methodology</Link>.
          </p>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          label="Oil Flow"
          value={strait?.oilFlow ?? "—"}
          change={strait?.oilFlowDetail ?? ""}
          changeType="up"
          icon={<IconOil className="w-4 h-4" />}
          accentColor="red"
        />
        <StatCard
          label="Ships Rerouted"
          value={strait ? `${strait.shipsRerouted}` : "—"}
          change="Via Cape of Good Hope"
          icon={<IconShip className="w-4 h-4" />}
          accentColor="cyan"
        />
        <StatCard
          label="Ships Waiting"
          value={strait ? `${strait.shipsWaiting}` : "—"}
          change="Anchored off Oman"
          icon={<IconAnchor className="w-4 h-4" />}
          accentColor="amber"
        />
        <StatCard
          label="Avg Delay"
          value={strait?.avgDelay ?? "—"}
          change="Via alternative route"
          changeType="up"
          icon={<IconClock className="w-4 h-4" />}
          accentColor="red"
        />
      </div>

      {/* Map */}
      <HormuzMap />

      {/* Chart */}
      <LiveChart
        data={oilHistory?.data ?? []}
        title="Brent Crude Oil Price"
        subtitle="Impact on oil prices since blockade"
        color="#00d4ff"
        unit="$"
        height={260}
      />

      {/* Traffic Table */}
      <div className="glass-card overflow-hidden">
        <div className="px-5 py-4 border-b border-card-border">
          <h2 className="text-sm font-bold">Shipping Traffic Comparison</h2>
          <p className="text-xs text-muted mt-0.5">Pre-conflict vs current figures</p>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-card-border">
                <th className="text-left px-5 py-3 text-xs text-muted font-semibold uppercase tracking-wider">Metric</th>
                <th className="text-right px-5 py-3 text-xs text-muted font-semibold uppercase tracking-wider">Pre-Conflict</th>
                <th className="text-right px-5 py-3 text-xs text-muted font-semibold uppercase tracking-wider">Current</th>
                <th className="text-right px-5 py-3 text-xs text-muted font-semibold uppercase tracking-wider">Status</th>
              </tr>
            </thead>
            <tbody>
              {(meta?.shipTrackingData ?? []).map((row) => (
                <tr key={row.name} className="border-b border-card-border table-row-hover">
                  <td className="px-5 py-3.5 font-medium text-foreground/90">{row.name}</td>
                  <td className="px-5 py-3.5 text-right font-mono text-muted tabular-nums">{row.before}</td>
                  <td className="px-5 py-3.5 text-right font-mono font-bold tabular-nums">{row.now}</td>
                  <td className="px-5 py-3.5 text-right">
                    <span className={`inline-flex text-xs px-2 py-1 rounded-full font-bold uppercase tracking-wider ${
                      row.status === "critical"
                        ? "bg-accent-red/10 text-accent-red"
                        : "bg-accent-amber/10 text-accent-amber"
                    }`}>
                      {row.status}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
