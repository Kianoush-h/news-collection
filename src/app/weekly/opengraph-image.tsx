import { buildOgImage, OG_SIZE, OG_CONTENT_TYPE } from "@/lib/og-image-builder";

export const alt = "Crisis Watch weekly recap";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default async function OGImage() {
  return buildOgImage({
    eyebrow: "Weekly recap",
    title: "The conflict, week by week",
    subtitle: "How each week unfolded, the market moves, the Strait, and the week ahead.",
    accent: "amber",
    badge: "WEEKLY",
  });
}
