// Headlines from several public RSS feeds, so the live feed keeps moving when one source
// rate-limits us. No API keys. Only stories that are plainly about the conflict are kept.

export interface Headline {
  title: string;
  url: string;
  source: string;
  /** ISO time the story was published or seen. */
  at: string;
}

const FEEDS: { name: string; url: string }[] = [
  { name: "Google News", url: "https://news.google.com/rss/search?q=Iran+OR+Hormuz+OR+%22Persian+Gulf%22+when:1d&hl=en-US&gl=US&ceid=US:en" },
  { name: "Google News", url: "https://news.google.com/rss/search?q=%22Strait+of+Hormuz%22+OR+tanker+OR+IRGC+when:2d&hl=en-US&gl=US&ceid=US:en" },
  { name: "Google News", url: "https://news.google.com/rss/search?q=Iran+ceasefire+OR+sanctions+OR+Pentagon+OR+CENTCOM+when:2d&hl=en-US&gl=US&ceid=US:en" },
  { name: "Al Jazeera", url: "https://www.aljazeera.com/xml/rss/all.xml" },
  { name: "BBC", url: "https://feeds.bbci.co.uk/news/world/middle_east/rss.xml" },
];

/** A story has to mention the conflict in its title; everything else is noise for this site. */
export const RELEVANT = /\b(iran|iranian|tehran|hormuz|persian gulf|gulf of oman|irgc|revolutionary guard|tanker|houthi|strait|ceasefire|centcom|pentagon|hegseth|israel|israeli|brent|opec|oil price|crude|gulf state|bahrain|qatar|kuwait|saudi|uae|emirates|oman|iraq|lebanon|hezbollah|missile|drone strike|airstrike|navy|naval|blockade|sanction)\b/i;
const NOISE = /\b(horoscope|recipe|celebrity|lottery|cookies for santa|luxury housing|real estate listing)\b/i;

const STRONG = /\b(iran|iranian|tehran|hormuz|persian gulf|gulf of oman|irgc|revolutionary guard|houthi|houthis|centcom|pentagon|hegseth|israel|israeli|opec|brent|oil price|oil prices|crude|bahrain|qatar|kuwait|saudi|uae|emirates|oman|iraq|lebanon|hezbollah|blockade|sanctions?|gulf state|red sea|yemen|middle east)\b/i;

/** A story needs a conflict actor or place; "tanker", "navy" or "missile" alone can be anything. */
export function isRelevant(title: string): boolean {
  return RELEVANT.test(title) && STRONG.test(title) && !NOISE.test(title);
}

const decode = (s: string) =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
    .replace(/\s+/g, " ")
    .trim();

const tag = (xml: string, name: string): string => {
  const m = xml.match(new RegExp(`<${name}[^>]*>([\\s\\S]*?)</${name}>`, "i"));
  return m ? decode(m[1]) : "";
};

/** Some feeds tokenise punctuation ("2 . 8 %", "U . S .", "Saudi - led"); this puts it back together. */
export function detokenise(s: string): string {
  return s
    .replace(/(\d) ?\. ?(\d)/g, "$1.$2")
    .replace(/(\d) , (\d{3})\b/g, "$1,$2")
    .replace(/(\d) %/g, "$1%")
    .replace(/\b([A-Z]) \. ([A-Z]) \.(?= |$)/g, "$1.$2.")
    .replace(/\b([A-Z]) \. ([A-Z]) \. ([A-Z]) \.(?= |$)/g, "$1.$2.$3.")
    .replace(/ ([,.;:!?])(?= |$)/g, "$1")
    .replace(/(\w) - (\w)/g, "$1-$2")
    .replace(/ ' (s|t|re|ll|ve|d|m)\b/g, "'$1")
    .replace(/\( /g, "(").replace(/ \)/g, ")")
    .replace(/\s{2,}/g, " ")
    .trim();
}

/** Outlet names glued to a headline ("… - Outlet", "Outlet..Headline") go. */
export function tidyTitle(title: string): string {
  let t = detokenise(title.replace(/\s+/g, " ").trim());
  const dash = t.lastIndexOf(" - ");
  if (dash > 20 && t.length - dash <= 45 && !/\d/.test(t.slice(dash + 3))) t = t.slice(0, dash).trim();
  t = t.replace(/^[A-Z][\w' ]{2,30}\.\.\s*/, "");
  return t;
}

/** Parses the <item>s of an RSS 2.0 feed without a dependency. */
export function parseRss(xml: string, feedName: string): Headline[] {
  const items = xml.split(/<item[\s>]/i).slice(1);
  const out: Headline[] = [];
  for (const raw of items) {
    const item = raw.split(/<\/item>/i)[0];
    let title = tag(item, "title");
    const link = tag(item, "link") || (item.match(/<guid[^>]*>([^<]+)<\/guid>/i)?.[1] ?? "");
    const pub = tag(item, "pubDate") || tag(item, "dc:date");
    let source = tag(item, "source") || feedName;
    // Google News puts " - Outlet" at the end of the title and the outlet in <source>.
    const dash = title.lastIndexOf(" - ");
    if (feedName === "Google News" && dash > 20) {
      if (!tag(item, "source")) source = title.slice(dash + 3).trim();
      title = title.slice(0, dash).trim();
    }
    title = tidyTitle(title);
    const when = pub ? new Date(pub) : new Date();
    if (!title || !link || Number.isNaN(when.getTime())) continue;
    out.push({ title, url: link.trim(), source: source.replace(/^www\./, "").slice(0, 40), at: when.toISOString() });
  }
  return out;
}

async function fetchFeed(feed: { name: string; url: string }): Promise<Headline[]> {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const res = await fetch(feed.url, {
      signal: controller.signal,
      headers: { "User-Agent": "CrisisWatch/1.0 (https://www.crisiswatch.ca)", Accept: "application/rss+xml, application/xml, text/xml" },
    });
    if (!res.ok) {
      console.error(`[RSS] ${feed.name} returned ${res.status}`);
      return [];
    }
    return parseRss(await res.text(), feed.name);
  } catch (e) {
    console.error(`[RSS] ${feed.name} failed:`, e instanceof Error ? e.message : e);
    return [];
  } finally {
    clearTimeout(timeout);
  }
}

const STOP = new Set(["a", "an", "the", "of", "in", "on", "at", "to", "as", "for", "and", "or", "with", "by", "from", "is", "are", "its", "it", "s", "amid", "after", "over", "says", "say", "said", "new", "latest", "live", "news", "update", "updates"]);

/** The meaningful words of a headline, for comparing two headlines about the same event. */
export function wordSet(title: string): Set<string> {
  return new Set(
    title
      .toLowerCase()
      .replace(/[^a-z0-9 ]/g, " ")
      .split(/\s+/)
      .filter((w) => w.length > 2 && !STOP.has(w))
      .map((w) => w.replace(/(ies|es|s)$/, "")),
  );
}

/** Two headlines are the same story when most of their meaningful words overlap. */
export function sameStory(a: Set<string>, b: Set<string>): boolean {
  if (a.size === 0 || b.size === 0) return false;
  let shared = 0;
  for (const w of a) if (b.has(w)) shared++;
  const smaller = Math.min(a.size, b.size);
  return shared / smaller >= 0.6 && shared >= 3;
}

/** Keeps the first (newest) of each story; later near-duplicates from other outlets are dropped. */
export function dedupeStories(list: Headline[]): Headline[] {
  const kept: { h: Headline; words: Set<string> }[] = [];
  for (const h of list) {
    const words = wordSet(h.title);
    if (kept.some((k) => sameStory(k.words, words))) continue;
    kept.push({ h, words });
  }
  return kept.map((k) => k.h);
}

/** Every relevant headline from every feed, newest first, duplicates removed, at most 36 hours old. */
export async function fetchRssHeadlines(): Promise<Headline[]> {
  const lists = await Promise.all(FEEDS.map(fetchFeed));
  const cutoff = Date.now() - 36 * 3600 * 1000;
  const seen = new Set<string>();
  const out: Headline[] = [];
  for (const h of lists.flat()) {
    if (!isRelevant(h.title) || new Date(h.at).getTime() < cutoff) continue;
    const key = h.title.toLowerCase().replace(/[^a-z0-9 ]/g, "").slice(0, 60);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(h);
  }
  out.sort((a, b) => b.at.localeCompare(a.at));
  console.log(`[RSS] ${out.length} relevant headlines from ${lists.filter((l) => l.length).length} feeds`);
  return out;
}

/** "9 min ago", "3 hr ago", "2 days ago": computed when the page is served, never stored. */
export function relativeTime(iso: string, now = Date.now()): string {
  const min = Math.max(0, Math.round((now - new Date(iso).getTime()) / 60000));
  if (min < 1) return "just now";
  if (min < 60) return `${min} min ago`;
  const hr = Math.round(min / 60);
  if (hr < 24) return `${hr} hr ago`;
  const d = Math.round(hr / 24);
  return `${d} day${d === 1 ? "" : "s"} ago`;
}
