import { articlesAll as articles } from "@/lib/articles";
import { articleMarkdown } from "@/lib/articles-markdown";
import { briefMarkdown, listBriefs } from "@/lib/brief";
import { weeklyMarkdown, listWeekly } from "@/lib/weekly";

const baseUrl = "https://www.crisiswatch.ca";

export const dynamic = "force-dynamic";

export async function GET() {
  const out: string[] = [];

  out.push(`# Crisis Watch — Full Article Corpus`);
  out.push("");
  out.push(
    `> Full plain-text content of every evergreen explainer published on Crisis Watch (https://www.crisiswatch.ca). Live dashboards are not inlined here because their figures change minute-to-minute — visit the URLs in /llms.txt for current values.`,
  );
  out.push("");
  out.push(`Site: ${baseUrl}`);
  out.push(`Index: ${baseUrl}/llms.txt`);
  out.push(`Sitemap: ${baseUrl}/sitemap.xml`);
  out.push(`About: ${baseUrl}/about`);
  out.push(`Contact: contact@crisiswatch.ca`);
  out.push("");
  out.push("---");
  out.push("");

  const briefs = listBriefs().slice(0, 30);
  if (briefs.length) {
    out.push(`# Daily briefs (most recent ${briefs.length})`);
    out.push("");
    out.push(`> One brief per day, generated at 06:00 America/Toronto from the previous 24 hours of headlines and the live market figures. Index: ${baseUrl}/brief`);
    out.push("");
    for (const b of briefs) {
      out.push(briefMarkdown(b));
      out.push("---");
      out.push("");
    }
  }

  const weeks = listWeekly().slice(0, 12);
  if (weeks.length) {
    out.push(`# Weekly recaps (most recent ${weeks.length})`);
    out.push("");
    out.push(`> One recap per completed week, written on Monday from the week's daily briefs and price moves. Index: ${baseUrl}/weekly`);
    out.push("");
    for (const w of weeks) {
      out.push(weeklyMarkdown(w));
      out.push("---");
      out.push("");
    }
  }

  for (const a of articles) {
    const md = articleMarkdown[a.slug];
    out.push(`# ${a.title}`);
    out.push("");
    out.push(`URL: ${baseUrl}/blog/${a.slug}`);
    out.push(`Category: ${a.category}`);
    out.push(`Published: ${a.datePublished}`);
    out.push(`Last modified: ${a.dateModified}`);
    out.push(`Reading time: ${a.readingTime}`);
    out.push(`Keywords: ${a.keywords.join(", ")}`);
    out.push("");
    out.push(`> ${a.description}`);
    out.push("");
    if (md) {
      out.push(md.trim());
    } else {
      out.push("(Body not available in plain-text form.)");
    }
    out.push("");
    out.push("---");
    out.push("");
  }

  return new Response(out.join("\n"), {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600, s-maxage=3600",
    },
  });
}
