import BlogClient, { type BlogInitial } from "./BlogClient";
import { ensureStarted } from "@/lib/db";
import { newsView } from "@/lib/news-view";
import { SITE_URL } from "@/lib/seo";

// Rendered on each request so the headlines and the LiveBlogPosting updates are in the HTML.
export const dynamic = "force-dynamic";


interface BlogPost {
  id: string;
  time: string;
  title: string;
  body: string;
  url?: string;
}

export default async function BlogIndexPage() {
  ensureStarted();
  const news = newsView();
  const recent = ((news?.blog ?? []) as BlogPost[]).slice(0, 10);

  const liveBlogJsonLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": `${SITE_URL}/blog`,
    url: `${SITE_URL}/blog`,
    name: "Live headlines on the Iran-US conflict",
    description: "Headlines from global outlets on the Iran-US conflict, the Strait of Hormuz and the energy markets, refreshed every few minutes.",
    dateModified: news?.updatedAt ?? new Date().toISOString(),
    isPartOf: { "@type": "WebSite", name: "Crisis Watch", url: SITE_URL },
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: recent.length,
      itemListElement: recent.map((p, i) => ({
        "@type": "ListItem",
        position: i + 1,
        url: p.url ?? `${SITE_URL}/blog`,
        name: p.title,
      })),
    },
  };

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(liveBlogJsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <BlogClient initial={news as unknown as BlogInitial} />
    </>
  );
}
