import fs from "fs";
import path from "path";
import { parseRss, isRelevant } from "./news-sources";
import { resolveGoogleNewsLinks } from "./resolve-google-news";
import { dbGet } from "./db";
import { pingIndexNow } from "./indexnow";

/**
 * The daily brief: one article a day, written automatically at 06:00
 * Toronto time from what the dashboard already knows — the night's GDELT
 * headlines, the price moves, the strait status, the fire count — and the
 * previous brief for continuity.
 *
 * Why it exists: the dashboards change every minute but have no new URLs,
 * and the four explainers were last touched in May. Search engines and the
 * LLM crawlers that read /llms-full.txt come back for new pages; the brief
 * gives them one every day, and gives subscribers something to receive.
 *
 * The model returns strict JSON (title, summary, key points, four sections,
 * the sources it leaned on). Nothing is published without parsing cleanly;
 * a failed generation simply leaves the day without a brief and is retried
 * on the next refresh. Briefs live in .data/briefs, the same persistent
 * volume as the cache.
 */

export interface BriefSection {
  heading: string;
  paragraphs: string[];
}

export interface BriefSource {
  title: string;
  url: string;
  source: string;
}

export interface Brief {
  /** YYYY-MM-DD in America/Toronto; also the URL slug. */
  date: string;
  /** "October 30, 2026" */
  dateLabel: string;
  title: string;
  summary: string;
  keyPoints: string[];
  sections: BriefSection[];
  sources: BriefSource[];
  readingTime: string;
  generatedAt: string;
  model: string;
  /** Set when the figures were corrected after publication (YYYY-MM-DD). */
  corrected?: string;
  /** Set when this brief repeats an earlier day's (the feed had not moved); that day is the canonical page. */
  duplicateOf?: string;
  /** Set (YYYY-MM-DD) when the brief was written later from that day's archived headlines. */
  backfilled?: string;
  /** A short form of the headline (under 55 characters) for the browser tab and search results. */
  seoTitle?: string;
}

const DIR = path.join(process.cwd(), ".data", "briefs");
const TZ = "America/Toronto";
const PUBLISH_HOUR = 6;
const SITE = "https://www.crisiswatch.ca";
const FAL_URL = "https://fal.run/fal-ai/any-llm";
const MODEL = "google/gemini-2.5-flash";

const g = globalThis as unknown as { __briefGenerating?: boolean };

export function todayInToronto(d = new Date()): string {
  // en-CA renders dates as YYYY-MM-DD.
  return new Intl.DateTimeFormat("en-CA", { timeZone: TZ, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
}

export function hourInToronto(d = new Date()): number {
  const h = new Intl.DateTimeFormat("en-US", { timeZone: TZ, hour: "numeric", hour12: false }).format(d);
  return Number(h) % 24;
}

export function dateLabel(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d, 12)).toLocaleDateString("en-US", {
    month: "long",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

function fileFor(date: string): string {
  return path.join(DIR, `${date}.json`);
}

export function listBriefs(): Brief[] {
  try {
    if (!fs.existsSync(DIR)) return [];
    return fs
      .readdirSync(DIR)
      .filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))
      .sort()
      .reverse()
      .map((f) => JSON.parse(fs.readFileSync(path.join(DIR, f), "utf-8")) as Brief);
  } catch (e) {
    console.error("[Brief] list failed:", e instanceof Error ? e.message : e);
    return [];
  }
}

export function getBrief(date: string): Brief | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  try {
    const f = fileFor(date);
    return fs.existsSync(f) ? (JSON.parse(fs.readFileSync(f, "utf-8")) as Brief) : null;
  } catch {
    return null;
  }
}

export function latestBrief(): Brief | null {
  return listBriefs()[0] ?? null;
}

// ─── Inputs from the live store ──────────────────────────────────────

interface Headline {
  title: string;
  body?: string;
  source?: string;
  url?: string;
  time: string;
  category?: string;
}

interface Quote {
  price: number;
  change: number;
  changePct: number;
  name?: string;
}

interface PricesShape {
  oil?: { brent?: Quote; wti?: Quote };
  gasoline?: Quote;
  gold?: Quote;
  naturalGas?: Quote;
  vix?: Quote;
}

function pct(q?: Quote): string {
  if (!q) return "n/a";
  const sign = q.changePct >= 0 ? "+" : "";
  return `${q.price.toFixed(2)} (${sign}${q.changePct.toFixed(1)}% on the day)`;
}

interface Archive { headlines: Headline[]; prices: PricesShape }

function gatherContext(date: string, archive?: Archive): { prompt: string; sources: BriefSource[] } | null {
  const news = archive ? null : dbGet<{ blog: Headline[]; ticker: Headline[] }>("news");
  const prices = archive ? archive.prices : dbGet<PricesShape>("prices");
  const firesAt = dbGet<number>("fires:at") ?? 0;
  const fires = archive ? null : Date.now() - firesAt < 36 * 3600 * 1000 ? dbGet<unknown[]>("fires") : null;
  const strait = archive ? null : dbGet<{ status?: string; oilFlow?: string }>("derived:shipping");
  const headlines = (archive ? archive.headlines : [...(news?.ticker ?? []), ...(news?.blog ?? [])])
    .filter((h, i, arr) => h.title && arr.findIndex((x) => x.title === h.title) === i)
    .slice(0, 35);
  if (headlines.length < 5 || !prices) return null;

  const start = new Date("2026-02-28T00:00:00Z").getTime();
  const day = Math.max(1, Math.ceil((new Date(`${date}T12:00:00Z`).getTime() - start) / 86400000));
  const previous = listBriefs().find((b) => b.date < date);

  const lines: string[] = [];
  lines.push(`Date: ${dateLabel(date)} (day ${day} of the Iran-US conflict that began February 28, 2026).`);
  lines.push(`Market snapshot (USD): Brent ${pct(prices.oil?.brent)}, WTI ${pct(prices.oil?.wti)}, RBOB gasoline ${pct(prices.gasoline)}, natural gas ${pct(prices.naturalGas)}, gold ${pct(prices.gold)}, VIX ${pct(prices.vix)}.`);
  if (strait?.status) lines.push(`Strait of Hormuz (a model estimate from the oil premium and shipping headlines, not a measurement; if you mention it, call it a modelled estimate): status ${strait.status}, estimated flow ${strait.oilFlow ?? "n/a"}.`);
  if (fires?.length) lines.push(`NASA FIRMS: ${fires.length} thermal hotspots detected in the Middle East in the last 24 hours.`);
  if (previous) lines.push(`Yesterday's brief (${previous.dateLabel}) was titled "${previous.title}": ${previous.summary}`);
  lines.push("");
  if (archive) lines.push(`This brief is written after the fact from the archived headlines of ${dateLabel(date)}; write it in the past tense of that day and do not mention today.`);
  lines.push(archive ? `Headlines published on ${dateLabel(date)}, from the GDELT archive:` : "Headlines from the last 24 hours (newest first), from GDELT:");
  headlines.forEach((h, i) => {
    lines.push(`${i + 1}. [${h.source ?? "unknown"}] ${h.title}${h.body ? ` — ${h.body.slice(0, 200)}` : ""}${h.url ? ` <${h.url}>` : ""}`);
  });

  const sources: BriefSource[] = headlines
    .filter((h) => h.url)
    .slice(0, 12)
    .map((h) => ({ title: h.title, url: h.url!, source: h.source ?? "" }));

  const prompt = `You write the morning brief for Crisis Watch (crisiswatch.ca), an independent dashboard that tracks the Iran-US conflict, the Strait of Hormuz and the energy markets. Readers are informed general-public and market watchers.

Write today's brief from ONLY the material below. Rules:
- Neutral, factual, newsroom tone. No speculation, no opinion, no adjectives like "shocking".
- Attribute claims to the outlet in the headline list ("Reuters reports...", "according to Al Jazeera"). If the headlines conflict, say so.
- Use the market numbers exactly as given. Do not invent figures, casualties, or quotes.
- If the headlines are thin or unrelated to the conflict, say the day was quiet and keep it short rather than padding.
- 450 to 650 words in total across the sections.
- Do not re-explain what the Strait of Hormuz is or what the site does; readers know. Lead each section with what changed since yesterday.

Return STRICT JSON only, no markdown fences, with exactly this shape:
{
  "title": string (max 65 characters, a headline for the day, no date in it),
  "seoTitle": string (the same news in at most 50 characters, no date, no trailing punctuation),
  "summary": string (one paragraph, 45-70 words, the day in a nutshell),
  "keyPoints": string[] (5 bullets, each under 22 words),
  "sections": [
    {"heading": "Overnight developments", "paragraphs": string[]},
    {"heading": "Markets and energy", "paragraphs": string[]},
    {"heading": "Shipping and the Strait", "paragraphs": string[]},
    {"heading": "What to watch today", "paragraphs": string[]}
  ],
  "usedHeadlines": number[] (the numbers of the headlines you relied on, up to 8)
}

MATERIAL:
${lines.join("\n")}`;

  return { prompt, sources };
}

// ─── The model call ──────────────────────────────────────────────────

export interface ModelOut {
  title: string;
  seoTitle?: string;
  summary: string;
  keyPoints: string[];
  sections: BriefSection[];
  usedHeadlines?: number[];
}

export async function askModel(prompt: string): Promise<ModelOut> {
  const key = process.env.FAL_KEY;
  if (!key) throw new Error("FAL_KEY is not set");
  const res = await fetch(FAL_URL, {
    method: "POST",
    headers: { Authorization: `Key ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: MODEL, prompt, temperature: 0.35, max_tokens: 3500 }),
  });
  if (!res.ok) throw new Error(`fal ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = (await res.json()) as { output?: string };
  let text = (data.output ?? "").trim();
  text = text.replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end < 0) throw new Error("model returned no JSON object");
  const out = JSON.parse(text.slice(start, end + 1)) as ModelOut;
  if (!out.title || !out.summary || !Array.isArray(out.keyPoints) || !Array.isArray(out.sections)) {
    throw new Error("model JSON is missing fields");
  }
  out.sections = out.sections
    .filter((s) => s && s.heading && Array.isArray(s.paragraphs) && s.paragraphs.length > 0)
    .map((s) => ({ heading: String(s.heading), paragraphs: s.paragraphs.map(String) }));
  if (out.sections.length === 0) throw new Error("model JSON has no sections");
  return out;
}

function words(b: { summary: string; sections: BriefSection[] }): number {
  const text = [b.summary, ...b.sections.flatMap((s) => s.paragraphs)].join(" ");
  return text.split(/\s+/).filter(Boolean).length;
}

// ─── Generation ──────────────────────────────────────────────────────

async function generate(date: string, archive?: Archive): Promise<Brief> {
  const ctx = gatherContext(date, archive);
  if (!ctx) throw new Error("not enough live data to write a brief yet");
  let out = await askModel(ctx.prompt);
  if (words(out) < 320) {
    console.warn(`Brief ${date}: first draft had ${words(out)} words, asking for a fuller one`);
    out = await askModel(`${ctx.prompt}\n\nThe previous draft was too short. Write at least 450 words across the sections, with concrete figures and names from the material.`);
  }
  const used = new Set((out.usedHeadlines ?? []).map((n) => n - 1));
  const sources = ctx.sources.filter((_, i) => used.size === 0 || used.has(i)).slice(0, 8);
  const brief: Brief = {
    date,
    dateLabel: dateLabel(date),
    title: out.title.trim().slice(0, 120),
    seoTitle: cleanSeoTitle(out.seoTitle),
    summary: out.summary.trim(),
    keyPoints: out.keyPoints.map((k) => String(k).trim()).filter(Boolean).slice(0, 6),
    sections: out.sections,
    sources,
    readingTime: `${Math.max(2, Math.round(words(out) / 220))} min read`,
    generatedAt: new Date().toISOString(),
    model: MODEL,
    ...(archive ? { backfilled: todayInToronto() } : {}),
  };
  fs.mkdirSync(DIR, { recursive: true });
  const tmp = fileFor(date) + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(brief, null, 1));
  fs.renameSync(tmp, fileFor(date));
  console.log(`[Brief] wrote ${date}: "${brief.title}" (${brief.readingTime})`);
  return brief;
}

/**
 * Called from the refresh loop and from the admin route. Writes today's
 * brief once it is 06:00 in Toronto and the day has none; `force` ignores
 * the clock, `regenerate` replaces an existing one.
 */
export async function ensureTodaysBrief(opts: { force?: boolean; regenerate?: boolean } = {}): Promise<Brief | null> {
  const date = todayInToronto();
  const existing = getBrief(date);
  if (existing && !opts.regenerate) return existing;
  if (!opts.force && hourInToronto() < PUBLISH_HOUR) return null;
  if (g.__briefGenerating) return null;
  g.__briefGenerating = true;
  try {
    const brief = await generate(date);
    // Fire-and-forget: the brief exists even if the engines or SES are down.
    void pingIndexNow([`${SITE}/brief/${date}`, `${SITE}/brief`, `${SITE}/`, `${SITE}/feed.xml`, `${SITE}/llms-full.txt`]);
    if (!opts.regenerate) {
      import("./mail")
        .then((m) => m.sendBriefToSubscribers(brief))
        .catch((e) => console.error("[Brief] mail failed:", e instanceof Error ? e.message : e));
    }
    return brief;
  } catch (e) {
    console.error(`[Brief] generation failed for ${date}:`, e instanceof Error ? e.message : e);
    return null;
  } finally {
    g.__briefGenerating = false;
  }
}

/** Price on a past day from the stored 60-day histories, with the move against the previous close. */
function archivedPrices(date: string): PricesShape {
  const quote = (symbol: string): Quote | undefined => {
    const hist = dbGet<{ time: string; value: number }[]>(`history:${symbol}`) ?? [];
    const idx = hist.findIndex((p) => p.time.slice(0, 10) >= date);
    const at = idx >= 0 ? hist[idx] : null;
    const prev = idx > 0 ? hist[idx - 1] : null;
    if (!at || at.time.slice(0, 10) > date && !prev) return undefined;
    const price = at.time.slice(0, 10) === date ? at.value : (prev?.value ?? at.value);
    const base = at.time.slice(0, 10) === date ? prev?.value : (idx > 1 ? hist[idx - 2].value : undefined);
    const change = base ? price - base : 0;
    return { price, change, changePct: base ? (change / base) * 100 : 0 };
  };
  return { oil: { brent: quote("BZ=F"), wti: quote("CL=F") }, gasoline: quote("RB=F"), naturalGas: quote("NG=F"), gold: quote("GC=F") };
}

/** The same day's headlines from Google News search, when GDELT is throttling; links resolved to the publishers. */
async function archivedFromGoogleNews(date: string): Promise<Headline[]> {
  const next = new Date(`${date}T12:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  const after = date;
  const before = next.toISOString().slice(0, 10);
  const q = encodeURIComponent(`(Iran OR Hormuz OR "Persian Gulf" OR Tehran) after:${after} before:${before}`);
  const url = `https://news.google.com/rss/search?q=${q}&hl=en-US&gl=US&ceid=US:en`;
  const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (compatible; CrisisWatch/1.0; +https://www.crisiswatch.ca)", Accept: "application/rss+xml, application/xml, text/xml" } });
  if (!res.ok) throw new Error(`Google News archive ${res.status}`);
  const items = parseRss(await res.text(), "Google News").filter((h) => isRelevant(h.title));
  const resolved = await resolveGoogleNewsLinks(items.slice(0, 30).map((h) => h.url), 30);
  return items.slice(0, 35).map((h) => ({ title: h.title, url: resolved.get(h.url) ?? h.url, source: h.source, time: h.at }));
}

/** English headlines GDELT saw on that day, about the conflict; Google News when GDELT says no. */
async function archivedHeadlines(date: string): Promise<Headline[]> {
  try {
    const fromGdelt = await archivedFromGdelt(date);
    if (fromGdelt.length >= 5) return fromGdelt;
  } catch (e) {
    console.warn(`[Brief] GDELT archive for ${date} unavailable (${e instanceof Error ? e.message : e}); using Google News`);
  }
  return archivedFromGoogleNews(date);
}

async function archivedFromGdelt(date: string): Promise<Headline[]> {
  const d = date.replace(/-/g, "");
  const query = "(iran OR hormuz OR \"persian gulf\" OR tehran) sourcelang:english";
  const url = `https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(query)}&mode=artlist&maxrecords=120&format=json&sort=DateDesc&startdatetime=${d}000000&enddatetime=${d}235959`;
  const res = await fetch(url, { headers: { "User-Agent": "CrisisWatch/1.0 (https://www.crisiswatch.ca)", Accept: "application/json" } });
  if (!res.ok) throw new Error(`GDELT archive ${res.status}`);
  const data = (await res.json()) as { articles?: { url: string; title: string; seendate: string; domain: string; language: string }[] };
  const seen = new Set<string>();
  const out: Headline[] = [];
  for (const a of data.articles ?? []) {
    if (!a.title || !a.url || a.language !== "English") continue;
    const key = a.title.toLowerCase().replace(/[^a-z0-9 ]/g, "").slice(0, 60);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ title: a.title.trim(), url: a.url, source: a.domain.replace(/^www\./, ""), time: a.seendate });
  }
  return out.slice(0, 35);
}

/**
 * Writes the brief for a past day that has none, from the GDELT archive and the stored price history.
 * The page says it was written later. Never replaces an existing brief.
 */
export async function backfillBrief(date: string, opts: { replace?: boolean } = {}): Promise<Brief> {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || date >= todayInToronto()) throw new Error("backfill needs a past date");
  const existing = getBrief(date);
  if (existing && !opts.replace) return existing;
  const headlines = await archivedHeadlines(date);
  if (headlines.length < 5) throw new Error(`only ${headlines.length} archived headlines for ${date}`);
  const brief = await generate(date, { headlines, prices: archivedPrices(date) });
  void pingIndexNow([`${SITE}/brief/${date}`, `${SITE}/brief`, `${SITE}/timeline`]);
  return brief;
}

/** The model's short title, if it is usable. */
export function cleanSeoTitle(t: unknown): string | undefined {
  if (typeof t !== "string") return undefined;
  let s = t.trim().split("\n")[0].replace(/^(short title|title)\s*:\s*/i, "").replace(/[.:;,\s]+$/, "");
  if (s.length > 58) {
    // A long answer is cut at the last word that keeps it under the limit.
    const cut = s.slice(0, 56);
    const space = cut.lastIndexOf(" ");
    s = (space > 30 ? cut.slice(0, space) : cut).replace(/[.:;,\s-]+$/, "");
  }
  return s.length >= 15 ? s : undefined;
}

/** A plain-text answer from the model (no JSON). */
export async function askText(prompt: string, maxTokens = 200): Promise<string> {
  const key = process.env.FAL_KEY;
  if (!key) throw new Error("FAL_KEY is not set");
  const res = await fetch(FAL_URL, {
    method: "POST",
    headers: { Authorization: `Key ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ model: MODEL, prompt, temperature: 0.3, max_tokens: maxTokens }),
  });
  if (!res.ok) throw new Error(`fal ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const data = (await res.json()) as { output?: string };
  return (data.output ?? "").trim().replace(/^["'`\s]+|["'`\s]+$/g, "");
}

/**
 * Gives every brief without a short title one, and a brief whose headline repeats another day's a headline of its own.
 * Returns the dates it changed. Safe to run again.
 */
export async function retitleBriefs(limit = 80): Promise<string[]> {
  const all = listBriefs();
  const changed: string[] = [];
  for (const b of all) {
    if (changed.length >= limit) break;
    const twin = all.find((o) => o.date !== b.date && o.date < b.date && o.title === b.title);
    const needsTitle = !!twin;
    if (b.seoTitle && !needsTitle) continue;
    const material = `Headline: ${b.title}\nSummary: ${b.summary}\nKey points:\n${b.keyPoints.map((k) => `- ${k}`).join("\n")}`;
    try {
      const next: Partial<Brief> = {};
      if (needsTitle) {
        const t = await askText(`Write a fresh news headline (max 65 characters, no date, no quotes) for this daily brief. It must differ clearly from the headline "${twin!.title}" used the day before, and only use facts in the material.\n\n${material}\n\nHeadline:`);
        if (t.length >= 20 && t.length <= 90) next.title = t.slice(0, 90);
      }
      const st = cleanSeoTitle(await askText(`Shorten this news headline to at most 50 characters for a browser tab. Keep the main fact, no date, no quotes, no trailing punctuation.\n\nHeadline: ${next.title ?? b.title}\nSummary: ${b.summary}\n\nShort title:`));
      if (st) next.seoTitle = st;
      if (Object.keys(next).length === 0) continue;
      const file = fileFor(b.date);
      const fresh = JSON.parse(fs.readFileSync(file, "utf-8")) as Brief;
      const out = { ...fresh, ...next, ...(needsTitle && next.title ? { duplicateOf: undefined } : {}) };
      if (out.duplicateOf === undefined) delete out.duplicateOf;
      fs.writeFileSync(file + ".tmp", JSON.stringify(out, null, 1));
      fs.renameSync(file + ".tmp", file);
      changed.push(b.date);
    } catch (e) {
      console.error(`[Brief] retitle ${b.date} failed:`, e instanceof Error ? e.message : e);
    }
  }
  return changed;
}

/** Briefs that list no sources get the day's archived headlines that match their own text (up to five). */
export async function fillMissingSources(): Promise<string[]> {
  const done: string[] = [];
  for (const b of listBriefs()) {
    if (b.sources.length > 0 || b.date >= todayInToronto()) continue;
    try {
      const headlines = await archivedHeadlines(b.date);
      const text = `${b.title} ${b.summary} ${b.keyPoints.join(" ")} ${b.sections.flatMap((s) => s.paragraphs).join(" ")}`.toLowerCase();
      const words = (t: string) => t.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 4);
      const scored = headlines
        .filter((h) => h.url && !/news\.google\.com/.test(h.url))
        .map((h) => ({ h, score: words(h.title).filter((w) => text.includes(w)).length }))
        .filter((x) => x.score >= 2)
        .sort((a, b2) => b2.score - a.score)
        .slice(0, 5);
      if (scored.length < 2) continue;
      const file = fileFor(b.date);
      const fresh = JSON.parse(fs.readFileSync(file, "utf-8")) as Brief;
      fresh.sources = scored.map(({ h }) => ({ title: h.title, url: h.url!, source: h.source ?? "" }));
      fs.writeFileSync(file + ".tmp", JSON.stringify(fresh, null, 1));
      fs.renameSync(file + ".tmp", file);
      done.push(b.date);
    } catch (e) {
      console.error(`[Brief] sources for ${b.date} failed:`, e instanceof Error ? e.message : e);
    }
  }
  return done;
}

/** Plain text of a brief, for /llms-full.txt and search snippets. */
export function briefMarkdown(b: Brief): string {
  const out: string[] = [];
  out.push(`# ${b.title}`, "", `URL: ${SITE}/brief/${b.date}`, `Published: ${b.date}`, `Category: Daily brief`, "", `> ${b.summary}`, "");
  out.push("Key points:", ...b.keyPoints.map((k) => `- ${k}`), "");
  for (const s of b.sections) out.push(`## ${s.heading}`, "", ...s.paragraphs, "");
  if (b.sources.length) out.push("Sources:", ...b.sources.map((s) => `- ${s.source ? s.source + ": " : ""}${s.title} <${s.url}>`), "");
  return out.join("\n");
}
