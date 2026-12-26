import { isIP } from "node:net";
import { NextRequest, NextResponse } from "next/server";
import { addSubscriber, markConfirmationSent } from "@/lib/subscribers";
import { sendConfirmation } from "@/lib/mail";

export const dynamic = "force-dynamic";

/**
 * Client IP for throttling. The app sits behind an AWS load balancer, which
 * appends the real client address as the LAST entry of X-Forwarded-For;
 * anything the client put in the header itself comes before it.
 */
/**
 * The visitor's address behind CloudFront and the load balancer. The load balancer appends the edge's
 * address to X-Forwarded-For and the edge appends the visitor's just before it, so the second-to-last
 * entry is the visitor; anything earlier is whatever the visitor sent and is ignored. The load balancer's
 * security group admits only CloudFront, so a direct caller cannot pose as the edge.
 */
function clientIp(req: NextRequest): string {
  const xff = (req.headers.get("x-forwarded-for") ?? "").split(",").map((s) => s.trim()).filter(Boolean);
  const fromChain = xff.length >= 2 ? xff[xff.length - 2] : xff[xff.length - 1];
  if (fromChain && isIP(fromChain)) return fromChain;
  const viewer = (req.headers.get("cloudfront-viewer-address") ?? "").replace(/:\d+$/, "").replace(/^\[|\]$/g, "");
  if (viewer && isIP(viewer)) return viewer;
  return "unknown";
}

// A small per-IP throttle so a script cannot fill the list. Bounded so it
// cannot grow without limit; resets on restart, which only has to slow an
// abuser down.
const hits = new Map<string, { n: number; t: number }>();
const WINDOW_MS = 10 * 60 * 1000;
const MAX_PER_WINDOW = 5;
const MAX_KEYS = 5000;

// Site-wide ceilings per hour, whatever the addresses look like: one on rows added, one on mail sent.
// Checking and charging are separate, so a refused request never uses up the budget.
const CEILING_WINDOW_MS = 60 * 60 * 1000;
const MAX_SUBMISSIONS_PER_HOUR = 300;
const MAX_MAIL_PER_HOUR = 120;
const ceilings = { rows: { n: 0, t: 0 }, mail: { n: 0, t: 0 } };

function ceiling(kind: "rows" | "mail", max: number): { reached: boolean; charge: () => void } {
  const c = ceilings[kind];
  const now = Date.now();
  if (now - c.t > CEILING_WINDOW_MS) { c.n = 0; c.t = now; }
  const reached = c.n >= max;
  if (reached && c.n === max) console.warn(`[Subscribe] hourly ${kind} ceiling reached (${max})`);
  return { reached, charge: () => { c.n++; } };
}

/** IPv6 visitors are keyed by their /64 (after expanding "::"), so one household cannot rotate through its block. */
function throttleKey(ip: string): string {
  if (!ip.includes(":")) return ip;
  const mapped = ip.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i);
  if (mapped) return mapped[1];
  const [head, tail = ""] = ip.toLowerCase().split("::");
  const h = head ? head.split(":") : [];
  const t = tail ? tail.split(":") : [];
  const groups = [...h, ...Array(Math.max(0, 8 - h.length - t.length)).fill("0"), ...t].map((g) => g.replace(/^0+(?=\w)/, ""));
  return groups.slice(0, 4).join(":");
}

function throttled(ip: string): boolean {
  const now = Date.now();
  if (hits.size > MAX_KEYS) {
    for (const [k, v] of hits) if (now - v.t > WINDOW_MS) hits.delete(k);
    // Still full: drop the oldest entries, never the whole table.
    if (hits.size > MAX_KEYS) {
      const oldest = [...hits.entries()].sort((a, b) => a[1].t - b[1].t).slice(0, hits.size - MAX_KEYS);
      for (const [k] of oldest) hits.delete(k);
    }
  }
  const h = hits.get(ip);
  if (!h || now - h.t > WINDOW_MS) {
    hits.set(ip, { n: 1, t: now });
    return false;
  }
  h.n++;
  return h.n > MAX_PER_WINDOW;
}

export async function POST(req: NextRequest) {
  if (throttled(throttleKey(clientIp(req)))) {
    return NextResponse.json({ error: "Too many attempts. Try again later." }, { status: 429 });
  }

  let body: { email?: string; consent?: boolean; source?: string };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }
  if (!body.consent) return NextResponse.json({ error: "Consent is required." }, { status: 400 });

  // Past the hourly ceiling on submissions nothing is written; the answer is retryable and depends on the hour, not the address.
  const rows = ceiling("rows", MAX_SUBMISSIONS_PER_HOUR);
  if (rows.reached) return NextResponse.json({ error: "Busy. Try again in a little while." }, { status: 503 });
  let row;
  try {
    ({ row } = addSubscriber(String(body.email ?? ""), String(body.source ?? "site").slice(0, 40)));
  } catch {
    return NextResponse.json({ error: "That does not look like an email address." }, { status: 400 });
  }

  // One answer for every valid address, whether it is new, pending or already
  // confirmed, so the endpoint cannot be used to find out who subscribes.
  // A confirmation goes out only when the per-address cooldown allows it.
  // The site-wide ceiling is checked first, so a refused send does not start the per-address cooldown;
  // the answer stays the same either way.
  rows.charge(); // every valid submission counts, so the ceiling reveals nothing about which addresses exist
  const mail = ceiling("mail", MAX_MAIL_PER_HOUR);
  if (!row.confirmed && !mail.reached && markConfirmationSent(row.token)) {
    mail.charge();
    sendConfirmation(row.email, row.token).catch((e) =>
      console.error("[Subscribe] confirmation mail failed:", e instanceof Error ? e.message : e),
    );
  }
  return NextResponse.json({ ok: true });
}
