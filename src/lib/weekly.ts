import fs from "fs";
import path from "path";
import { dbGet } from "./db";
import { askModel, listBriefs, dateLabel, todayInToronto, hourInToronto, type Brief, type BriefSection, cleanSeoTitle, askText } from "./brief";
import { pingIndexNow } from "./indexnow";

/**
 * The weekly recap: one article per completed week (Monday to Sunday),
 * written from that week's daily briefs and the price moves, so a reader who
 * missed the week gets it in one page. Files live in .data/weekly/<monday>.json
 * next to the briefs. A week needs at least three briefs to be written.
 */

export interface WeeklyDay {
  date: string;
  dateLabel: string;
  day: number;
  title: string;
}

export interface WeeklyPrice {
  start: number;
  end: number;
  pct: number;
}

export interface Weekly {
  /** Monday, YYYY-MM-DD; also the URL slug. */
  start: string;
  /** Sunday, YYYY-MM-DD. */
  end: string;
  /** "December 15 to 21, 2026" */
  label: string;
  title: string;
  /** Under 55 characters, for the browser tab. */
  seoTitle?: string;
  summary: string;
  keyPoints: string[];
  sections: BriefSection[];
  days: WeeklyDay[];
  brent: WeeklyPrice | null;
  wti: WeeklyPrice | null;
  gasoline: WeeklyPrice | null;
  readingTime: string;
  generatedAt: string;
  model: string;
}

const DIR = path.join(process.cwd(), ".data", "weekly");
const SITE = "https://www.crisiswatch.ca";
const CONFLICT_START = "2026-02-28";
const g = globalThis as unknown as { __weeklyGenerating?: boolean };

const fileFor = (start: string) => path.join(DIR, `${start}.json`);

function addDays(date: string, n: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

/** Monday of the week that contains the date. */
export function weekStart(date: string): string {
  const d = new Date(`${date}T12:00:00Z`);
  const dow = d.getUTCDay(); // 0 = Sunday
  return addDays(date, dow === 0 ? -6 : 1 - dow);
}

export function weekLabel(start: string): string {
  const end = addDays(start, 6);
  const a = new Date(`${start}T12:00:00Z`);
  const b = new Date(`${end}T12:00:00Z`);
  const month = (d: Date) => d.toLocaleDateString("en-US", { month: "long", timeZone: "UTC" });
  if (a.getUTCMonth() === b.getUTCMonth()) return `${month(a)} ${a.getUTCDate()} to ${b.getUTCDate()}, ${b.getUTCFullYear()}`;
  return `${month(a)} ${a.getUTCDate()} to ${month(b)} ${b.getUTCDate()}, ${b.getUTCFullYear()}`;
}

function dayOfConflict(date: string): number {
  return Math.floor((new Date(`${date}T12:00:00Z`).getTime() - new Date(`${CONFLICT_START}T12:00:00Z`).getTime()) / 86400000) + 1;
}

export function listWeekly(): Weekly[] {
  try {
    if (!fs.existsSync(DIR)) return [];
    return fs
      .readdirSync(DIR)
      .filter((f) => /^\d{4}-\d{2}-\d{2}\.json$/.test(f))
      .sort()
      .reverse()
      .map((f) => JSON.parse(fs.readFileSync(path.join(DIR, f), "utf-8")) as Weekly);
  } catch (e) {
    console.error("[Weekly] list failed:", e instanceof Error ? e.message : e);
    return [];
  }
}

export function getWeekly(start: string): Weekly | null {
  try {
    if (!isWeekSlug(start)) return null;
    const f = fileFor(start);
    return fs.existsSync(f) ? (JSON.parse(fs.readFileSync(f, "utf-8")) as Weekly) : null;
  } catch {
    return null;
  }
}

// ─── Prices over the week, from the 60-day histories the dashboard keeps ───

interface HistoryPoint {
  time: string; // "M/D"
  value: number;
}

/** Maps the "M/D" labels of a history series to ISO dates, assuming the series ends near today. */
function datedHistory(sym: string): { date: string; value: number }[] {
  const points = dbGet<HistoryPoint[]>(`history:${sym}`) ?? [];
  if (points.length === 0) return [];
  const today = new Date();
  let year = today.getUTCFullYear();
  const out: { date: string; value: number }[] = [];
  // Walk backwards so a series that crosses New Year gets the right year on each side.
  let prevMonth = 13;
  for (let i = points.length - 1; i >= 0; i--) {
    const [m, d] = points[i].time.split("/").map(Number);
    if (m > prevMonth) year -= 1;
    prevMonth = m;
    out.unshift({ date: `${year}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`, value: points[i].value });
  }
  return out;
}

function weekPrice(sym: string, start: string, end: string): WeeklyPrice | null {
  const series = datedHistory(sym);
  const before = series.filter((p) => p.date < start).pop();
  const inWeek = series.filter((p) => p.date >= start && p.date <= end);
  if (inWeek.length === 0) return null;
  const startVal = before?.value ?? inWeek[0].value;
  const endVal = inWeek[inWeek.length - 1].value;
  if (!startVal || !endVal) return null;
  return { start: startVal, end: endVal, pct: ((endVal - startVal) / startVal) * 100 };
}

// ─── Generation ───────────────────────────────────────────────────────────

function briefsOfWeek(start: string): Brief[] {
  const end = addDays(start, 6);
  return listBriefs()
    .filter((b) => b.date >= start && b.date <= end)
    .sort((a, b) => a.date.localeCompare(b.date));
}

function fmtMove(name: string, p: WeeklyPrice | null, unit = "$"): string {
  if (!p) return `${name}: no data`;
  const sign = p.pct >= 0 ? "+" : "";
  return `${name}: ${unit}${p.start.toFixed(2)} at the start of the week, ${unit}${p.end.toFixed(2)} at the end (${sign}${p.pct.toFixed(1)}%)`;
}

function buildPrompt(start: string, briefs: Brief[], brent: WeeklyPrice | null, wti: WeeklyPrice | null, gasoline: WeeklyPrice | null): string {
  const lines: string[] = [];
  lines.push(`Week: ${weekLabel(start)} (days ${dayOfConflict(start)} to ${dayOfConflict(addDays(start, 6))} of the Iran-US conflict that began February 28, 2026).`);
  lines.push(`Market moves over the week (USD): ${fmtMove("Brent", brent)}; ${fmtMove("WTI", wti)}; ${fmtMove("RBOB gasoline", gasoline)}.`);
  lines.push("");
  lines.push("The daily briefs of the week, oldest first:");
  for (const b of briefs) {
    lines.push(`--- ${b.dateLabel} (day ${dayOfConflict(b.date)}): "${b.title}"`);
    lines.push(b.summary);
    for (const k of b.keyPoints) lines.push(`- ${k}`);
    const watch = b.sections.find((s) => /watch/i.test(s.heading));
    if (watch) lines.push(`What that brief said to watch: ${watch.paragraphs.join(" ").slice(0, 300)}`);
  }
  return `You write the weekly recap for Crisis Watch (crisiswatch.ca), an independent dashboard that tracks the Iran-US conflict, the Strait of Hormuz and the energy markets.

Write the recap of the week from ONLY the material below, which is the week's own daily briefs and the price moves. Rules:
- Neutral, factual, newsroom tone. No speculation, no opinion.
- Tell the week as a story in order: what happened first, what followed, what the week ended on. Name the days.
- Use the market numbers exactly as given. Do not invent figures, casualties or quotes.
- If the briefs repeat the same points, say the week was steady rather than padding.
- 500 to 750 words in total across the sections.

Return STRICT JSON only, no markdown fences, with exactly this shape:
{
  "seoTitle": string (the week in at most 50 characters, no dates),
  "title": string (max 65 characters, a headline for the week, no dates in it),
  "summary": string (one paragraph, 50-80 words, the week in a nutshell),
  "keyPoints": string[] (5 bullets, each under 22 words),
  "sections": [
    {"heading": "How the week unfolded", "paragraphs": string[]},
    {"heading": "Markets and energy", "paragraphs": string[]},
    {"heading": "Shipping and the Strait", "paragraphs": string[]},
    {"heading": "The week ahead", "paragraphs": string[]}
  ]
}

MATERIAL:
${lines.join("\n")}`;
}

/** A slug is only ever a Monday in YYYY-MM-DD form; anything else never reaches the file system. */
export function isWeekSlug(start: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(start) && weekStart(start) === start;
}

async function generate(start: string): Promise<Weekly> {
  if (!isWeekSlug(start)) throw new Error(`not a week start: ${start}`);
  const briefs = briefsOfWeek(start);
  if (briefs.length < 3) throw new Error(`only ${briefs.length} briefs in the week of ${start}`);
  const end = addDays(start, 6);
  const brent = weekPrice("BZ=F", start, end);
  const wti = weekPrice("CL=F", start, end);
  const gasoline = weekPrice("RB=F", start, end);
  const out = await askModel(buildPrompt(start, briefs, brent, wti, gasoline));
  const words = [out.summary, ...out.sections.flatMap((s) => s.paragraphs)].join(" ").split(/\s+/).filter(Boolean).length;
  const weekly: Weekly = {
    start,
    end,
    label: weekLabel(start),
    title: out.title.trim().slice(0, 120),
    seoTitle: cleanSeoTitle(out.seoTitle),
    summary: out.summary.trim(),
    keyPoints: out.keyPoints.map((k) => String(k).trim()).filter(Boolean).slice(0, 6),
    sections: out.sections,
    days: briefs.map((b) => ({ date: b.date, dateLabel: b.dateLabel, day: dayOfConflict(b.date), title: b.title })),
    brent,
    wti,
    gasoline,
    readingTime: `${Math.max(2, Math.round(words / 220))} min read`,
    generatedAt: new Date().toISOString(),
    model: "google/gemini-2.5-flash",
  };
  fs.mkdirSync(DIR, { recursive: true });
  const tmp = fileFor(start) + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(weekly, null, 1));
  fs.renameSync(tmp, fileFor(start));
  console.log(`[Weekly] wrote ${start}: "${weekly.title}"`);
  return weekly;
}

/** Completed weeks (Sunday before today in Toronto) that have enough briefs and no recap yet, oldest first. */
export function missingWeeks(): string[] {
  const today = todayInToronto();
  const thisWeek = weekStart(today);
  const have = new Set(listWeekly().map((w) => w.start));
  const starts = new Set(listBriefs().map((b) => weekStart(b.date)));
  return [...starts]
    .filter((s) => s < thisWeek && !have.has(s) && briefsOfWeek(s).length >= 3)
    .sort();
}

/**
 * Called from the refresh loop. From 07:00 Toronto, writes one missing recap per
 * call (the oldest first), so a backlog is worked off a few minutes at a time
 * without a burst of model calls. `force` ignores the clock; `regenerate` rewrites one week.
 */
export async function ensureWeekly(opts: { force?: boolean; regenerate?: string } = {}): Promise<Weekly | null> {
  if (g.__weeklyGenerating) return null;
  if (!opts.force && !opts.regenerate && hourInToronto() < 7) return null;
  const target = opts.regenerate ?? missingWeeks()[0];
  if (!target) return null;
  g.__weeklyGenerating = true;
  try {
    const weekly = await generate(target);
    void pingIndexNow([`${SITE}/weekly/${weekly.start}`, `${SITE}/weekly`, `${SITE}/feed.xml`]);
    // Only the week that just ended goes out by email; a backfilled older week does not.
    if (!opts.regenerate && weekly.start === weekStart(addDays(todayInToronto(), -7))) {
      import("./mail")
        .then((m) => m.sendWeeklyToSubscribers(weekly))
        .catch((e) => console.error("[Weekly] mail failed:", e instanceof Error ? e.message : e));
    }
    return weekly;
  } catch (e) {
    console.error(`[Weekly] generation failed for ${target}:`, e instanceof Error ? e.message : e);
    return null;
  } finally {
    g.__weeklyGenerating = false;
  }
}

/** Short titles for recaps that have none. */
export async function retitleWeekly(): Promise<string[]> {
  const changed: string[] = [];
  for (const wk of listWeekly()) {
    if (wk.seoTitle) continue;
    try {
      const st = cleanSeoTitle(await askText(`Shorten this headline to at most 50 characters for a browser tab. Keep the main fact, no dates, no quotes, no trailing punctuation.\n\nHeadline: ${wk.title}\nSummary: ${wk.summary}\n\nShort title:`));
      if (!st) continue;
      const file = fileFor(wk.start);
      const fresh = JSON.parse(fs.readFileSync(file, "utf-8")) as Weekly;
      fs.writeFileSync(file + ".tmp", JSON.stringify({ ...fresh, seoTitle: st }, null, 1));
      fs.renameSync(file + ".tmp", file);
      changed.push(wk.start);
    } catch (e) {
      console.error(`[Weekly] retitle ${wk.start} failed:`, e instanceof Error ? e.message : e);
    }
  }
  return changed;
}

export function weeklyMarkdown(w: Weekly): string {
  const out: string[] = [];
  out.push(`# ${w.title}`, "", `URL: ${SITE}/weekly/${w.start}`, `Week: ${w.label}`, `Category: Weekly recap`, "", `> ${w.summary}`, "");
  out.push("Key points:", ...w.keyPoints.map((k) => `- ${k}`), "");
  for (const s of w.sections) out.push(`## ${s.heading}`, "", ...s.paragraphs, "");
  out.push("Daily briefs of the week:", ...w.days.map((d) => `- ${d.dateLabel} (day ${d.day}): ${d.title} <${SITE}/brief/${d.date}>`), "");
  return out.join("\n");
}

export { dateLabel };
