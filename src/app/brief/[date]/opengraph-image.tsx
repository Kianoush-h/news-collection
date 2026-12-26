import { buildOgImage, OG_SIZE, OG_CONTENT_TYPE } from "@/lib/og-image-builder";
import { getBrief } from "@/lib/brief";
import { dayOfConflict } from "@/lib/timeline";

export const alt = "Crisis Watch daily brief";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
export const dynamic = "force-dynamic";

/** Each brief shares with its own headline and date, not the site card. */
export default async function OGImage({ params }: { params: Promise<{ date: string }> }) {
  const { date } = await params;
  const b = getBrief(date);
  if (!b) return buildOgImage({ eyebrow: "Daily brief", title: "Crisis Watch", accent: "red", badge: "BRIEF" });
  return buildOgImage({
    eyebrow: `Daily brief · ${b.dateLabel}`,
    title: b.title,
    subtitle: b.summary.length > 180 ? `${b.summary.slice(0, 177).trimEnd()}…` : b.summary,
    accent: "red",
    badge: `DAY ${dayOfConflict(b.date)}`,
  });
}
