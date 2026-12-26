// Repairs source links and two text glitches in stored briefs: Google News redirectors become publisher URLs,
// ":443" goes, and "restricted status a modelled" / "It possible" read properly. Idempotent.
import fs from "node:fs";
import path from "node:path";
const dir = process.argv[2];
const write = process.argv.includes("--write");
const UA = "Mozilla/5.0 (compatible; CrisisWatch/1.0; +https://www.crisiswatch.ca)";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function decode(url) {
  const id = url.split("/articles/")[1]?.split("?")[0];
  if (!id) return null;
  try {
    const html = await (await fetch(`https://news.google.com/rss/articles/${id}`, { headers: { "User-Agent": UA } })).text();
    const sig = html.match(/data-n-a-sg="([^"]+)"/)?.[1]; const ts = html.match(/data-n-a-ts="([^"]+)"/)?.[1];
    if (!sig || !ts) return null;
    const inner = JSON.stringify(["garturlreq", [["X","X",["X","X"],null,null,1,1,"US:en",null,1,null,null,null,null,null,0,1],"X","X",1,[1,1,1],1,1,null,0,0,null,0], id, Number(ts), sig]);
    const body = "f.req=" + encodeURIComponent(JSON.stringify([[["Fbv4je", inner, null, "generic"]]]));
    const text = await (await fetch("https://news.google.com/_/DotsSplashUi/data/batchexecute", { method: "POST", headers: { "User-Agent": UA, "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" }, body })).text();
    return text.match(/https?:\/\/(?!news\.google)[^"\\\s]+/)?.[0] ?? null;
  } catch { return null; }
}
const fixText = (s) => s.replace(/([a-z]{3,}[.!?])([A-Z][a-z])/g, "$1 $2").replace(/restricted status a modelled/g, "restricted status, with a modelled").replace(/"It possible/g, '"It is possible').replace(/\bIt possible\b/g, "It is possible");
const detok = (s) => s
  .replace(/(\d) ?\. ?(\d)/g, "$1.$2").replace(/(\d) , (\d{3})\b/g, "$1,$2").replace(/(\d) %/g, "$1%")
  .replace(/\b([A-Z]) \. ([A-Z]) \. ([A-Z]) \.(?= |$)/g, "$1.$2.$3.").replace(/\b([A-Z]) \. ([A-Z]) \.(?= |$)/g, "$1.$2.")
  .replace(/ ([,.;:!?])(?= |$)/g, "$1").replace(/(\w) - (\w)/g, "$1-$2").replace(/ ' (s|t|re|ll|ve|d|m)\b/g, "'$1")
  .replace(/\( /g, "(").replace(/ \)/g, ")").replace(/\s{2,}/g, " ").trim();
let n = 0;
for (const f of fs.readdirSync(dir).filter((x) => /^\d{4}-\d{2}-\d{2}\.json$/.test(x)).sort()) {
  const p = path.join(dir, f);
  const b = JSON.parse(fs.readFileSync(p, "utf-8"));
  const before = JSON.stringify(b);
  for (const s of b.sources ?? []) {
    if (/^https?:\/\/news\.google\.com\/rss\/articles\//.test(s.url)) {
      const real = await decode(s.url); await sleep(1200);
      if (real) s.url = real;
    }
    s.url = s.url.replace(/^(https?:\/\/[^/:]+):443\//, "$1/");
    if (s.title) s.title = detok(s.title);
  }
  b.summary = fixText(b.summary); b.keyPoints = b.keyPoints.map(fixText); b.sections = b.sections.map((x) => ({ ...x, paragraphs: x.paragraphs.map(fixText) }));
  if (JSON.stringify(b) === before) continue;
  console.log(f, "changed");
  if (write) { fs.writeFileSync(p + ".tmp", JSON.stringify(b, null, 1)); fs.renameSync(p + ".tmp", p); }
  n++;
}
console.log(write ? "written" : "dry run", n);
