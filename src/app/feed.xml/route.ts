import { ensureStarted } from "@/lib/db";
import { articlesAll as articles } from "@/lib/articles";
import { listBriefs } from "@/lib/brief";
import { listWeekly } from "@/lib/weekly";

export const dynamic = "force-dynamic";

const baseUrl = "https://www.crisiswatch.ca";


function escape(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function rfc822(iso: string): string {
  return new Date(iso).toUTCString();
}

export async function GET() {
  ensureStarted();

  const items: { at: number; xml: string }[] = [];

  for (const b of listBriefs().slice(0, 30)) {
    const url = `${baseUrl}/brief/${b.date}`;
    items.push({ at: new Date(`${b.date}T11:00:00Z`).getTime(), xml: `    <item>
      <title>${escape(`Daily brief, ${b.dateLabel}: ${b.title}`)}</title>
      <link>${url}</link>
      <guid isPermaLink="true">${url}</guid>
      <pubDate>${rfc822(`${b.date}T11:00:00Z`)}</pubDate>
      <category>Daily brief</category>
      <description>${escape(b.summary)}</description>
    </item>` });
  }

  for (const w of listWeekly().slice(0, 12)) {
    const url = `${baseUrl}/weekly/${w.start}`;
    const published = new Date(`${w.start}T12:00:00Z`);
    published.setUTCDate(published.getUTCDate() + 7);
    items.push({ at: published.getTime(), xml: `    <item>
      <title>${escape(`Weekly recap, ${w.label}: ${w.title}`)}</title>
      <link>${url}</link>
      <guid isPermaLink="true">${url}</guid>
      <pubDate>${rfc822(published.toISOString())}</pubDate>
      <category>Weekly recap</category>
      <description>${escape(w.summary)}</description>
    </item>` });
  }

  for (const a of articles) {
    const url = `${baseUrl}/blog/${a.slug}`;
    items.push({ at: new Date(`${a.datePublished}T12:00:00Z`).getTime(), xml: `    <item>
      <title>${escape(a.title)}</title>
      <link>${url}</link>
      <guid isPermaLink="true">${url}</guid>
      <pubDate>${rfc822(`${a.datePublished}T12:00:00Z`)}</pubDate>
      <category>${escape(a.category)}</category>
      <description>${escape(a.description)}</description>
    </item>` });
  }

  // Third-party headlines stay on the site itself; the feed carries only what we write.

  const lastBuild = rfc822(new Date().toISOString());

  const xml = `<?xml version="1.0" encoding="UTF-8" ?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
  <channel>
    <title>Crisis Watch — Live Iran-US Conflict Updates</title>
    <link>${baseUrl}</link>
    <atom:link href="${baseUrl}/feed.xml" rel="self" type="application/rss+xml" />
    <description>Real-time tracking of the Iran-US conflict: oil prices, Strait of Hormuz blockade, gas prices, war timeline, and global impact.</description>
    <language>en-us</language>
    <lastBuildDate>${lastBuild}</lastBuildDate>
    <ttl>5</ttl>
${items.sort((x, y) => y.at - x.at).map((i) => i.xml).join("\n")}
  </channel>
</rss>
`;

  return new Response(xml, {
    headers: {
      "Content-Type": "application/rss+xml; charset=utf-8",
      "Cache-Control": "public, max-age=300, s-maxage=300, stale-while-revalidate=900",
    },
  });
}
