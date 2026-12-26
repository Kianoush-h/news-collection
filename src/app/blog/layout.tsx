import type { Metadata } from "next";
import { alternates, openGraph, twitter } from "@/lib/seo";

const title = "Live Headlines — Iran-US Conflict News Feed";
const description =
  "Headlines on the Iran-US conflict from global outlets, refreshed every few minutes, plus our explainers on the Strait of Hormuz, oil prices and shipping.";

export const metadata: Metadata = {
  title,
  description,
  keywords: [
    "Iran war live blog",
    "Iran US conflict updates",
    "Iran war latest news",
    "Strait of Hormuz news",
    "Iran ceasefire updates",
    "oil prices live updates",
    "Iran war breaking news",
  ],
  alternates: alternates("/blog"),
  openGraph: openGraph({ title, description, path: "/blog" }),
  twitter: twitter({ title, description, imagePath: "/blog/opengraph-image" }),
};

export default function BlogLayout({ children }: { children: React.ReactNode }) {
  return children;
}
