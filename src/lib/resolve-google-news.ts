import { dbGet, dbSet } from "./db";

// Google News RSS links are redirectors (news.google.com/rss/articles/...). Readers, crawlers and our own
// "Sources used" lists deserve the publisher's address, so each one is decoded once and remembered.
const CACHE_KEY = "gnews:resolved";
const MAX_CACHE = 600;
const UA = "Mozilla/5.0 (compatible; CrisisWatch/1.0; +https://www.crisiswatch.ca)";

export function isGoogleNewsLink(url: string): boolean {
  return /^https?:\/\/news\.google\.com\/rss\/articles\//.test(url);
}

async function decodeOne(url: string): Promise<string | null> {
  const id = url.split("/articles/")[1]?.split("?")[0];
  if (!id) return null;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  try {
    const page = await fetch(`https://news.google.com/rss/articles/${id}`, { headers: { "User-Agent": UA }, signal: controller.signal });
    const html = await page.text();
    const sig = html.match(/data-n-a-sg="([^"]+)"/)?.[1];
    const ts = html.match(/data-n-a-ts="([^"]+)"/)?.[1];
    if (!sig || !ts) return null;
    const inner = JSON.stringify([
      "garturlreq",
      [["X", "X", ["X", "X"], null, null, 1, 1, "US:en", null, 1, null, null, null, null, null, 0, 1], "X", "X", 1, [1, 1, 1], 1, 1, null, 0, 0, null, 0],
      id,
      Number(ts),
      sig,
    ]);
    const body = "f.req=" + encodeURIComponent(JSON.stringify([[["Fbv4je", inner, null, "generic"]]]));
    const res = await fetch("https://news.google.com/_/DotsSplashUi/data/batchexecute", {
      method: "POST",
      headers: { "User-Agent": UA, "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
      body,
      signal: controller.signal,
    });
    const text = await res.text();
    const m = text.match(/https?:\/\/(?!news\.google)[^"\\\s]+/);
    return m ? m[0] : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Publisher URLs for a batch of links; unknown Google links are decoded (a few per call), the rest pass through. */
export async function resolveGoogleNewsLinks(urls: string[], budget = 25): Promise<Map<string, string>> {
  const cache = dbGet<Record<string, string>>(CACHE_KEY) ?? {};
  const out = new Map<string, string>();
  let spent = 0;
  let changed = false;
  for (const u of urls) {
    if (!isGoogleNewsLink(u)) { out.set(u, u); continue; }
    if (cache[u]) { out.set(u, cache[u]); continue; }
    if (spent >= budget) { out.set(u, u); continue; }
    spent++;
    const real = await decodeOne(u);
    if (real) { cache[u] = real; out.set(u, real); changed = true; } else out.set(u, u);
  }
  if (changed) {
    const keys = Object.keys(cache);
    if (keys.length > MAX_CACHE) for (const k of keys.slice(0, keys.length - MAX_CACHE)) delete cache[k];
    dbSet(CACHE_KEY, cache);
  }
  return out;
}
