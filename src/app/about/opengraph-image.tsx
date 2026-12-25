import { buildOgImage, OG_SIZE, OG_CONTENT_TYPE } from "@/lib/og-image-builder";

export const alt = "About Crisis Watch — Methodology and Sources";
export const size = OG_SIZE;
export const contentType = OG_CONTENT_TYPE;

export default async function OGImage() {
  return buildOgImage({
    eyebrow: "About",
    title: "Methodology, data sources, editorial policy",
    subtitle:
      "How Crisis Watch builds its dashboards from Google News, BBC, Al Jazeera, GDELT, Yahoo Finance and NASA FIRMS.",
    accent: "blue",
    badge: "METHODOLOGY",
  });
}
