import { buildOgImage, OG_SIZE, OG_CONTENT_TYPE } from "@/lib/og-image-builder";
import { dbGet, ensureStarted } from "@/lib/db";

export const alt = "Oil price today: Brent and WTI";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;
export const dynamic = "force-dynamic";

export default async function OGImage() {
  ensureStarted();
  const prices = dbGet<{ oil?: { brent?: { price: number; changePct: number } } }>("prices");
  const brent = prices?.oil?.brent;
  return buildOgImage({
    eyebrow: "Oil price today",
    title: brent ? `Brent $${brent.price.toFixed(2)} (${brent.changePct >= 0 ? "+" : ""}${brent.changePct.toFixed(1)}%)` : "Brent and WTI, live",
    subtitle: "Live Brent and WTI prices with the Strait of Hormuz premium, 60-day chart and what moves them.",
    accent: "amber",
    badge: "LIVE",
  });
}
