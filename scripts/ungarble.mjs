// Repairs the "a modelled a modelled ..." repetition left by the 25 Dec wording pass. Idempotent.
import fs from "node:fs";
import path from "node:path";
const dir = process.argv[2];
const write = process.argv.includes("--write");
const fix = (s) => s.replace(/(?:a modelled\s+){2,}/gi, "a modelled ").replace(/a modelled (?:oil )?(?:a modelled )+/gi, "a modelled ");
let n = 0;
for (const f of fs.readdirSync(dir).filter((x) => /^\d{4}-\d{2}-\d{2}\.json$/.test(x)).sort()) {
  const p = path.join(dir, f);
  const raw = fs.readFileSync(p, "utf-8");
  if (!/a modelled\s+a modelled/i.test(raw)) continue;
  const b = JSON.parse(raw);
  const nb = { ...b, summary: fix(b.summary), title: fix(b.title), keyPoints: b.keyPoints.map(fix), sections: b.sections.map((s) => ({ ...s, heading: fix(s.heading), paragraphs: s.paragraphs.map(fix) })) };
  const left = (JSON.stringify(nb).match(/a modelled\s+a modelled/gi) || []).length;
  console.log(f, left ? "LEFT " + left : "fixed");
  if (write) { fs.writeFileSync(p + ".tmp", JSON.stringify(nb, null, 1)); fs.renameSync(p + ".tmp", p); }
  n++;
}
console.log(write ? "written" : "dry run", n);
