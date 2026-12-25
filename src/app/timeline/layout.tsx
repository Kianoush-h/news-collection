import type { Metadata } from "next";
import { alternates, openGraph, twitter } from "@/lib/seo";

const title = "Iran-US Conflict Timeline — Day by Day";
const description =
  "The Iran-US conflict day by day since February 28, 2026: each day's headline, key points and what came next, built from the morning briefs.";

export const metadata: Metadata = {
  title,
  description,
  keywords: ["Iran US conflict timeline", "Iran war timeline 2026", "Strait of Hormuz blockade timeline", "day by day Iran war"],
  alternates: alternates("/timeline"),
  openGraph: openGraph({ title, description, path: "/timeline" }),
  twitter: twitter({ title, description }),
};

export default function TimelineLayout({ children }: { children: React.ReactNode }) {
  return children;
}
