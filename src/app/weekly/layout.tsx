import type { Metadata } from "next";
import { alternates, openGraph, twitter } from "@/lib/seo";

const title = "Weekly Recap — The Iran-US Conflict, Week by Week";
const description =
  "One article per week on the Iran-US conflict: how the week unfolded, the oil and gas moves, the Strait of Hormuz and the week ahead, from the daily briefs.";

export const metadata: Metadata = {
  title,
  description,
  alternates: alternates("/weekly"),
  openGraph: openGraph({ title, description, path: "/weekly" }),
  twitter: twitter({ title, description, imagePath: "/weekly/opengraph-image" }),
};

export default function WeeklyLayout({ children }: { children: React.ReactNode }) {
  return children;
}
