import { MetadataRoute } from "next";
import { articlesAll as articles } from "@/lib/articles";
import { listBriefs } from "@/lib/brief";
import { listWeekly } from "@/lib/weekly";
import { dbLastRefresh, ensureStarted } from "@/lib/db";

// Briefs are added daily, so the sitemap is built per request.
export const dynamic = "force-dynamic";

export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "https://www.crisiswatch.ca";
  ensureStarted();
  // Dashboards change with every data refresh; fixed pages carry the date of their last edit.
  const edited = new Date("2026-12-25T00:00:00Z");
  const now = edited; // dashboards change by the minute, but their page content was last edited on this date
  void dbLastRefresh;
  const briefs = listBriefs();
  const weeks = listWeekly();
  const newestBrief = briefs[0] ? new Date(briefs[0].generatedAt) : edited;
  const newestWeek = weeks[0] ? new Date(weeks[0].generatedAt) : edited;

  const dashboards: MetadataRoute.Sitemap = [
    {
      url: baseUrl,
      lastModified: now,
      changeFrequency: "hourly",
      priority: 1,
    },
    {
      url: `${baseUrl}/hormuz`,
      lastModified: now,
      changeFrequency: "hourly",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/impact`,
      lastModified: now,
      changeFrequency: "hourly",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/conflict-map`,
      lastModified: now,
      changeFrequency: "hourly",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/oil-energy`,
      lastModified: now,
      changeFrequency: "hourly",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/blog`,
      lastModified: now,
      changeFrequency: "hourly",
      priority: 0.8,
    },
    {
      url: `${baseUrl}/brief`,
      lastModified: newestBrief,
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/timeline`,
      lastModified: newestBrief,
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/weekly`,
      lastModified: newestWeek,
      changeFrequency: "weekly",
      priority: 0.8,
    },
    {
      url: `${baseUrl}/oil-price-today`,
      lastModified: now,
      changeFrequency: "hourly",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/gas-prices-today`,
      lastModified: now,
      changeFrequency: "hourly",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/about`,
      lastModified: edited,
      changeFrequency: "monthly",
      priority: 0.5,
    },
    {
      url: `${baseUrl}/privacy`,
      lastModified: edited,
      changeFrequency: "monthly",
      priority: 0.3,
    },
  ];

  const articlePages: MetadataRoute.Sitemap = articles.map((a) => ({
    url: `${baseUrl}/blog/${a.slug}`,
    lastModified: new Date(`${a.dateModified}T12:00:00Z`),
    changeFrequency: "weekly" as const,
    priority: 0.7,
  }));

  const weeklyPages: MetadataRoute.Sitemap = weeks.map((w) => ({
    url: `${baseUrl}/weekly/${w.start}`,
    lastModified: new Date(w.generatedAt),
    changeFrequency: "monthly" as const,
    priority: 0.7,
  }));

  const briefPages: MetadataRoute.Sitemap = briefs.filter((b) => !b.duplicateOf).map((b) => ({
    url: `${baseUrl}/brief/${b.date}`,
    lastModified: new Date(b.backfilled ? b.generatedAt : b.corrected ? `${b.corrected}T22:00:00Z` : b.generatedAt),
    changeFrequency: "monthly" as const,
    priority: 0.8,
  }));

  return [...dashboards, ...briefPages, ...articlePages, ...weeklyPages];
}
