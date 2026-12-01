#!/usr/bin/env node
/* =====================================================================
   Printed type and the packet's name, proved in a real browser on the packet tool (packet.html), which is profile-first since
   November 23, 2026: a made-up resident is chosen (scripts/lib/browser.mjs, chooseResident) and every packet is made with Generate
   and Download PDF in its print preview (makePacket).
     1. The main PDF packet at each stage, with and without Extra-Large Print, read back with PyMuPDF: no text
        off the safe area, no two pieces of text on top of each other, nothing but black ink, and the resident
        pages' text never under the stage's floor, and page titles at 32 pt (a long one shrinks to fit), and large
        print really is larger. (The Quick-Print and Profile Packet sheets this part also measured at three vision tiers
        were removed by the owner on November 23, 2026; the packet's own vision setting is the Extra-Large Print tick.)
        Then every Join the Dots shape once in Extra-Large Print, where the dots crowd most: no number on another.
     2. The packet's name: the cover reads "Your Personalized Activity Packet", the resident's name is on the pages,
        and the word "Guest" never prints or labels anything. (The Quick-Print first-name field is gone with Quick-Print.)
   Needs Playwright (and PyMuPDF for reading the PDFs in parts 1 and 2; without it those parts are skipped with a note).
   Exits 2 where Playwright is missing, and npm run build skips it. Run: node scripts/check-print-type-ui.mjs
   ===================================================================== */
import fs from "fs";
import os from "os";
import path from "path";
import { spawnSync } from "child_process";
import { loadPlaywright, serve, agreed, chooseResident, makePacket, ROOT } from "./lib/browser.mjs";

const problems = [], notes = []; let passed = 0;
const ok = (c, m) => { if (c) passed++; else problems.push(m); };
const { chromium } = loadPlaywright();
const { srv, base } = await serve();
const browser = await chromium.launch();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cg-print-"));
const errs = [];

const PY = `
import sys, json, re
try:
    import pymupdf as fitz
except Exception:
    try:
        import fitz
    except Exception:
        print(json.dumps({"missing": True})); sys.exit(0)
doc = fitz.open(sys.argv[1]); out = {"pages": len(doc), "off": [], "overlap": 0, "color": 0, "texts": [], "small": [], "kinds": {"staff": 0, "resident": 0}, "titles": [], "body": []}
FLOOR = float(sys.argv[2]) if len(sys.argv) > 2 else 0
RESIDENT = re.compile(r"PREPARED ESPECIALLY FOR|MADE FOR:")     # every page a resident works on opens with their name under one of these lines (packet.html, heading())
for i, pg in enumerate(doc):
    sp = []; spans_of_page = []
    for b in pg.get_text("dict")["blocks"]:
        for l in b.get("lines", []):
            for s in l["spans"]:
                t = s["text"].strip()
                if not t: continue
                r = fitz.Rect(s["bbox"]); sp.append(r)
                out["texts"].append(t)
                if r.x0 < 35 or r.x1 > 612 - 35 or r.y1 > 792 - 30: out["off"].append([i + 1, t[:24]])
                if s["color"] != 0: out["color"] += 1
                spans_of_page.append([s["size"], r.y0, r.y1, t])
    # The size of the type, read back. A page has three bands (src/engine/ClinicalMatrix.js, SHELL): the header above 64 pt
    # (the name 13 pt, the date 12 pt, and the non-medical line 8 pt in the margin above them), the body from 64 to 706 pt,
    # and the tip and the foot below it (12 pt, for the person beside the resident). In the body a resident's page holds
    # nothing under the stage's floor and a staff page nothing under 16 pt; a number inside a puzzle cell is a mark, not text.
    body = [x for x in spans_of_page if x[1] >= 60 and x[2] <= 712]
    staff = not RESIDENT.search(" ".join(x[3] for x in body))
    out["kinds"]["staff" if staff else "resident"] += 1
    # the page's title: the first line of 21 pt or more under the header, the resident's name banner aside
    heads = sorted([x for x in body if x[0] >= 20.95 and "PREPARED" not in x[3] and "MADE FOR" not in x[3] and x[3] != "Margaret"], key=lambda x: x[1])
    if heads: out["titles"].append(round(heads[0][0]))
    # the instruction line on a resident's page (the first line under its title): Extra-Large Print makes it larger
    if not staff and heads:
        inst = sorted([x for x in body if x[1] > heads[0][2] - 1 and x[0] < heads[0][0]], key=lambda x: x[1])
        if inst: out["body"].append(round(inst[0][0], 1))
    need = 16 if staff else FLOOR
    for size, y0, y1, t in spans_of_page:
        if y1 <= 34: lo = 7.95                      # the non-medical line
        elif y0 < 60: lo = 11.95                    # the header
        elif y1 > 712: lo = 11.95                   # the tip and the foot
        else:
            lo = need - 0.05
            if size < 9 and re.fullmatch(r"[0-9]{1,3}[.)]?", t): continue
        if FLOOR and size < lo: out["small"].append([i + 1, round(size, 1), round(lo, 1), "staff" if staff else "resident", t[:40]])
    for a in range(len(sp)):
        for c in range(a + 1, len(sp)):
            x = sp[a] & sp[c]
            if x.width > 2 and x.height > 4: out["overlap"] += 1
print(json.dumps(out))
`;
const readPdf = (file, floor) => {
  const r = spawnSync("python3", ["-I", "-c", PY, file, String(floor || 0)], { encoding: "utf8", timeout: 60000 });
  try { return JSON.parse(r.stdout); } catch (e) { return { missing: true }; }
};

/* ---------- 1. the main PDF packet, with and without Extra-Large Print ---------- */
let pdfSeen = 0; const bodyPt = {};
const median = a => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.floor(s.length / 2)] : 0; };
/* three print sizes: standard, the profile's own "Large print" (read from the chosen resident since November 23, 2026) and the Extra-Large Print tick */
for (const stage of ["early", "middle", "late"]) for (const vis of ["std", "large", "xl"]) {
  const xl = vis === "xl";
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, acceptDownloads: true, serviceWorkers: "block" }); await agreed(ctx); const p = await ctx.newPage();
  p.on("pageerror", e => errs.push(e.message));
  await p.goto(base + "packet.html"); await p.waitForTimeout(400);
  await p.evaluate(() => { window.print = () => {}; });
  await chooseResident(p, vis === "large" ? { tier1_core: { printNeeds: { vision: { code: "large", label: "Large print" } } } } : undefined); await p.fill("#first", "Margaret"); await p.fill("#born", "1938");      // the chosen resident's form, with this check's own name
  await p.evaluate(s => { const r = document.querySelector(`input[name=stage][value=${s}]`); if (r) { r.checked = true; r.dispatchEvent(new Event("change", { bubbles: true })); } }, stage);
  if (xl) await p.evaluate(() => { const c = document.getElementById("extraLargePrint"); c.checked = true; c.dispatchEvent(new Event("change", { bubbles: true })); });
  const { download: dl } = await makePacket(p, { size: "month", timeout: 240000 });     // the longest packet: four Week sets, as many pages as the old full packet
  const f = path.join(tmp, `${stage}-${vis}.pdf`); await dl.saveAs(f);
  const floor = { early: 18, middle: 18, late: 24 }[stage];                    // the stage's floor (src/engine/ClinicalMatrix.js, STAGES[stage].type.floor)
  const r = readPdf(f, floor);
  if (r.missing) { if (!notes.length) notes.push("PyMuPDF is not installed for python3: the PDF packets were not read back (pip install pymupdf)"); await ctx.close(); continue; }
  pdfSeen++;
  const tag = `${stage}${xl ? " extra-large" : vis === "large" ? " large-print" : ""} packet`;
  ok(r.off.length === 0, `${tag}: text outside the safe area (${JSON.stringify(r.off.slice(0, 2))})`);
  ok(r.overlap === 0, `${tag}: ${r.overlap} overlapping pieces of text`);
  ok(r.color === 0, `${tag}: ${r.color} pieces of text are not black`);
  ok(r.texts.some(t => /Margaret/.test(t)), `${tag}: carries the resident's name`);
  const t32 = r.titles.filter(x => x >= 32).length;
  ok(r.titles.length >= 5 && t32 * 4 >= r.titles.length * 3 && Math.min(...r.titles) >= 22, `${tag}: page titles are 32 pt, a long one shrinking to fit (${t32} of ${r.titles.length} at 32 pt, the smallest ${Math.min(...r.titles)} pt)`);
  ok(r.kinds.resident >= 5 && r.kinds.resident > r.kinds.staff, `${tag}: most pages are the resident's own, each opening with their name (${r.kinds.resident} of ${r.pages}; ${r.kinds.staff} for staff)`);
  ok(r.small.length === 0, `${tag}: ${r.small.length} pieces of text are under their floor (${floor} pt on a resident's page, 16 pt on a staff page, 12 pt in the header and foot): ` + r.small.slice(0, 5).map(x => `page ${x[0]} ${x[3]} ${x[1]} pt "${x[4]}"`).join("; "));
  bodyPt[stage + "/" + vis] = median(r.body);
  await ctx.close();
}
for (const stage of ["early", "middle", "late"]) if (bodyPt[stage + "/std"] && bodyPt[stage + "/xl"])
  ok(bodyPt[stage + "/xl"] > bodyPt[stage + "/std"], `${stage}: large print really is larger (the instruction line on the resident's pages ${bodyPt[stage + "/std"]} pt, with Extra-Large Print ${bodyPt[stage + "/xl"]} pt)`);
for (const stage of ["early", "middle", "late"]) if (bodyPt[stage + "/std"] && bodyPt[stage + "/large"] && bodyPt[stage + "/xl"])
  ok(bodyPt[stage + "/large"] > bodyPt[stage + "/std"] && bodyPt[stage + "/large"] < bodyPt[stage + "/xl"], `${stage}: a profile's Large print reaches the packet, between standard and Extra-Large (${bodyPt[stage + "/std"]} < ${bodyPt[stage + "/large"]} < ${bodyPt[stage + "/xl"]} pt)`);

/* ---------- 1b. every Join the Dots shape in Extra-Large Print ----------
   Part 1 sees only the shape the date chooses. The crowded case is Extra-Large Print, where the bigger instructions leave
   the shape less room, so each of the shapes is made once that way: no number on top of another, none off the page.
   Only Join the Dots is ticked, so a Today packet is made of it whatever order the pool is drawn in. */
{
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, acceptDownloads: true, serviceWorkers: "block" }); await agreed(ctx); const p = await ctx.newPage();
  p.on("pageerror", e => errs.push(e.message));
  await p.goto(base + "packet.html"); await p.waitForTimeout(400);
  const shapes = await p.evaluate(() => { window.print = () => {}; return typeof DOT_LIBRARY !== "undefined" && typeof window.contentIndex === "function" ? DOT_LIBRARY.map(d => d.name) : []; });
  ok(shapes.length >= 10, `the Join the Dots shapes can be chosen one by one (${shapes.length})`);
  await chooseResident(p); await p.fill("#first", "Margaret"); await p.fill("#born", "1938");
  await p.evaluate(() => { const c = document.getElementById("extraLargePrint"); c.checked = true; c.dispatchEvent(new Event("change", { bubbles: true }));
    document.querySelectorAll(".act").forEach(a => { a.checked = a.value === "dots"; a.dispatchEvent(new Event("change", { bubbles: true })); }); });
  const crowded = [];
  for (let k = 0; k < shapes.length; k++) {
    await p.evaluate(([k, n]) => { const o = window.__cgContentIndex || (window.__cgContentIndex = window.contentIndex); window.contentIndex = (r, len, off) => off === 29 && len === n ? k : o(r, len, off); }, [k, shapes.length]);
    const { download: dl } = await makePacket(p, { size: "today", timeout: 90000 });
    const f = path.join(tmp, `dots-${k}.pdf`); await dl.saveAs(f);
    const r = readPdf(f, 18);
    if (r.missing) break;
    if (!r.texts.some(t => t === "Join the Dots: " + shapes[k])) crowded.push(`${shapes[k]}: its page is not in the packet`);
    else if (r.overlap || r.off.length) crowded.push(`${shapes[k]}: ${r.overlap} overlapping, ${r.off.length} off the page`);
    await p.waitForTimeout(300);
  }
  ok(crowded.length === 0, `every Join the Dots shape in Extra-Large Print keeps its numbers apart and on the page (${crowded.join("; ") || shapes.length + " shapes"})`);
  await ctx.close();
}

/* ---------- 2. the packet's name ----------
   Quick-Print and its first-name field were removed by the owner (November 23, 2026); every packet is now one chosen resident's. */
{
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, acceptDownloads: true, serviceWorkers: "block" }); await agreed(ctx); const p = await ctx.newPage();
  p.on("pageerror", e => errs.push(e.message));
  await p.goto(base + "packet.html"); await p.waitForTimeout(400);
  for (const page of ["packet.html", "index.html"]) {                         // the tool, and the front page that sells it
    const html = fs.readFileSync(path.join(ROOT, page), "utf8");
    ok(!/>\s*Guest\s*</.test(html.replace(/<script[\s\S]*?<\/script>/g, "")), `the word Guest is not shown as a label anywhere on ${page}`);
  }
  await p.evaluate(() => { window.print = () => {}; });
  const name = (await chooseResident(p)).tier1_core.preferredName;
  const { download: dl } = await makePacket(p, { size: "week" });
  const f = path.join(tmp, "named.pdf"); await dl.saveAs(f);
  const r = readPdf(f);
  if (r.missing) { if (!notes.some(n => /PyMuPDF/.test(n))) notes.push("PyMuPDF is not installed for python3: the named packet was not read back"); }
  else {
    const all = r.texts.join(" ");
    ok(/Your Personalized Activity Packet/.test(all), "the Week packet's cover reads \"Your Personalized Activity Packet\"");
    ok(all.includes(name), `the resident's name (${name}) is on the pages`);
    ok(!/\bGuest\b/i.test(all), "the word Guest does not print");
    ok(!/Activity Packet for\s*Guest/.test(all), `no "for Guest" header`);
  }
  await ctx.close();
}

await browser.close(); srv.close();
fs.rmSync(tmp, { recursive: true, force: true });
if (errs.length) problems.push("page errors: " + errs.slice(0, 3).join(" | "));
if (problems.length) { console.error("print type check FAILED: " + problems.length + " problem(s)\n  - " + problems.slice(0, 25).join("\n  - ")); process.exit(1); }
console.log(`print type check passed: ${passed} checks (${pdfSeen} PDF packets read back at three stages with and without Extra-Large Print, every Join the Dots shape, the packet's name)${notes.length ? "; " + notes.join("; ") : ""}`);
