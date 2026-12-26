import { buildOgImage, OG_SIZE, OG_CONTENT_TYPE } from "@/lib/og-image-builder";
import { getWeekly } from "@/lib/weekly";

export const alt = "Crisis Watch weekly recap";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
export const dynamic = "force-dynamic";

export default async function OGImage({ params }: { params: Promise<{ start: string }> }) {
  const { start } = await params;
  const w = getWeekly(start);
  if (!w) return buildOgImage({ eyebrow: "Weekly recap", title: "Crisis Watch", accent: "amber", badge: "WEEKLY" });
  return buildOgImage({
    eyebrow: `Weekly recap · ${w.label}`,
    title: w.title,
    subtitle: w.summary.length > 180 ? `${w.summary.slice(0, 177).trimEnd()}…` : w.summary,
    accent: "amber",
    badge: w.brent ? `BRENT ${w.brent.pct >= 0 ? "+" : ""}${w.brent.pct.toFixed(1)}%` : "WEEKLY",
  });
}
