import { buildOgImage, OG_SIZE, OG_CONTENT_TYPE } from "@/lib/og-image-builder";

export const alt = "Iran-US conflict timeline, day by day";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default async function OGImage() {
  return buildOgImage({
    eyebrow: "Timeline",
    title: "The conflict, day by day",
    subtitle: "Each day's headline and key points since October 30, 2026 (day 245), from the morning briefs.",
    accent: "red",
    badge: "DAY BY DAY",
  });
}
