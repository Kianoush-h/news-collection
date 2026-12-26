import { buildOgImage, OG_SIZE, OG_CONTENT_TYPE } from "@/lib/og-image-builder";
import { ensureStarted } from "@/lib/db";
import { latestBrief } from "@/lib/brief";

export const alt = "Crisis Watch daily brief";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
export const dynamic = "force-dynamic";

export default async function OGImage() {
  ensureStarted();
  const b = latestBrief();
  return buildOgImage({
    eyebrow: "Daily brief, every morning",
    title: b ? b.title : "The Iran-US conflict, every morning",
    subtitle: b ? `Latest: ${b.dateLabel}. Overnight developments, markets, the Strait and what to watch.` : "Overnight developments, markets, the Strait and what to watch.",
    accent: "red",
    badge: "BRIEF",
  });
}
