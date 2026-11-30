#!/usr/bin/env node
/* =====================================================================
   The "Look and talk" page in the packet tool (packet.html, lookTalkPage; the owner's request of November 30, 2026), in a real browser,
   every PDF read back with PyMuPDF. Made-up residents only, chosen through the resident chooser:
     the picture   one library line drawing (window.CognicopiaColoring), drawn 3:4 and whole: its frame is inside the page's margins
                   and the printable band, and every line of the drawing lies inside that frame; large (at least 3 in wide)
     the talk      two invitations at the late stage and three at early and middle, printed on the page, each one an invitation that
                   passes the matrix's dignity filter (CM.dignity.lint: no "remember", no quizzing) with no "do you remember"
     the print     the resident's own page (their name; no "Staff", no tip) at least 60% full, type never under the stage's floor; the
                   staff prompt ("Hold it at eye level ...") is on the Staff Companion Sheet, not on the page; no "(continued)" page
     fresh         two clicks in a row give two different pictures (CogniVariety, pool "looktalk")
     avoid         a word from a picture typed on the profile's avoid list keeps every picture with that word away, and avoiding water
                   keeps away every picture marked as touching water
     late Week     a late Week made from the late set has a Look and talk page (it leads the picture slot, LATE_SLOTS)
   Needs Playwright and PyMuPDF for python3 (exit 2 when either is missing). Run: node scripts/check-look-talk-ui.mjs
   ===================================================================== */
import fs from "fs";
import os from "os";
import path from "path";
import { spawnSync } from "child_process";
import { loadPlaywright, serve, agreed, chooseResident, makePacket } from "./lib/browser.mjs";

const TOP = 64, BOTTOM = 706;      // the printable band between the header rule and the foot (ClinicalMatrix.SHELL)
const PY = `
import sys, json, re
try:
    import pymupdf as fitz
except ImportError:
    import fitz
doc = fitz.open(sys.argv[1]); out = []
RES = re.compile(r"PREPARED ESPECIALLY FOR|MADE FOR:")
for i, pg in enumerate(doc):
    text = pg.get_text()
    bottom = ${TOP}
    for b in pg.get_text("blocks"):
        if ${TOP} <= b[3] <= ${BOTTOM} + 6: bottom = max(bottom, b[3])
    rects = []
    for d in pg.get_drawings():
        r = d["rect"]
        if r.y0 >= ${TOP} - 1 and r.y1 <= ${BOTTOM} + 6 and (r.width > 0.5 or r.height > 0.5): bottom = max(bottom, r.y1)
        rects.append([round(r.x0, 1), round(r.y0, 1), round(r.x1, 1), round(r.y1, 1)])
    sizes = []
    for b in pg.get_text("dict")["blocks"]:
        for l in b.get("lines", []):
            for s in l.get("spans", []):
                if s["text"].strip() and s["bbox"][1] >= ${TOP} and s["bbox"][3] <= ${BOTTOM}: sizes.append(round(s["size"], 2))
    out.append({"n": i + 1, "resident": bool(RES.search(text)), "text": text, "util": round((bottom - ${TOP}) / (${BOTTOM} - ${TOP}), 3), "rects": rects, "min": min(sizes) if sizes else 0})
print(json.dumps(out))
`;
const readPdf = f => { const r = spawnSync("python3", ["-I", "-c", PY, f], { encoding: "utf8", timeout: 120000, maxBuffer: 1 << 28 }); try { return JSON.parse(r.stdout); } catch (e) { return null; } };
const probe = spawnSync("python3", ["-I", "-c", "import fitz"], { encoding: "utf8" });
if (probe.status !== 0) { console.log("look and talk check skipped: PyMuPDF is not installed for python3 (pip install pymupdf)"); process.exit(2); }

const { chromium } = loadPlaywright();
const { srv, base } = await serve();
const browser = await chromium.launch();
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "cg-looktalk-"));
const problems = [], errors = [], off = []; let passed = 0;
const ok = (c, m) => { if (c) passed++; else problems.push(m); };
const flat = t => String(t || "").replace(/\s+/g, " ").trim();
const FLOOR = { early: 18, middle: 18, late: 24 };

/* a made-up resident; tier 1 early, 2 middle, 3 late */
const person = (id, tier, avoid) => ({ id, tier1_core: { preferredName: "Ruth", cognitiveTier: tier, occupation: { code: "homemaker", label: "Homemaker" },
  topHobbies: [{ code: "gardening", label: "Gardening" }, { code: "baking", label: "Baking" }], printNeeds: {},
  topicsToAvoid: Object.assign({ topics: [], eras: [], people: "", places: "", other: "" }, avoid || {}), difficulty: { level: 3, label: "Moderate" } },
  tier2_enrichment: { birthYear: 1941, hometown: { place: "Ames, Iowa" }, music: { genres: [], artists: [], favoriteSong: "" }, tvMoviesSports: {}, activityPreferences: [] } });

async function fresh() {
  const ctx = await agreed(await browser.newContext({ viewport: { width: 1366, height: 900 }, serviceWorkers: "block", acceptDownloads: true }));
  const p = await ctx.newPage();
  p.on("pageerror", e => errors.push(e.message));
  p.on("request", r => { if (!r.url().startsWith(base) && !/^(data|blob):/.test(r.url())) off.push(r.url()); });
  await p.goto(base + "packet.html"); await p.waitForTimeout(1000);
  await p.evaluate(() => { const orig = window.choosePages; window.choosePages = (pages, r) => { window.__cgPreview = pages.map(x => ({ n: x.n, title: x.title, kind: x.kind, week: x.week, layout: x.layout, slot: x.slot, look: x.look })); return orig(pages, r); }; });
  return { ctx, p };
}
const only = (p, kinds) => p.evaluate(k => document.querySelectorAll(".act").forEach(c => { c.checked = k.includes(c.value); c.dispatchEvent(new Event("change", { bubbles: true })); }), kinds);
async function generate(p, size, tag) {
  const { download } = await makePacket(p, { size, timeout: 180000 });
  const f = path.join(TMP, tag.replace(/\W+/g, "-") + "-" + Date.now() + ".pdf"); await download.saveAs(f);
  const pages = await p.evaluate(() => window.__cgPreview || []), pdf = readPdf(f) || [];
  let lead = 0; while (lead < pdf.length && /^For Staff/.test(pdf[lead].text.trim())) lead++;
  return { pages, pdf, lead };
}

try {
  const usedIds = [];
  for (const [stage, tier] of [["early", 1], ["middle", 2], ["late", 3]]) {
    const { ctx, p } = await fresh();
    await chooseResident(p, person("res-check-ruth-" + stage, tier));
    ok(await p.$eval(`input[name="stage"][value="${stage}"]`, e => e.checked), `${stage}: the profile sets the ${stage} stage`);
    ok(await p.$eval('.act[value="looktalk"]', c => !c.disabled && c.checked), `${stage}: Look and talk is on by default and allowed`);
    await only(p, ["looktalk"]);
    const ids = [];
    for (let click = 1; click <= 2; click++) {
      const tag = `${stage} click ${click}`;
      const { pages, pdf, lead } = await generate(p, "today", tag);
      if (!pdf.length) { problems.push(`${tag}: the PDF could not be read back`); continue; }
      const looks = pages.filter(x => x.kind === "looktalk");
      ok(looks.length >= 1 && looks.every(x => x.look), `${tag}: a Look and talk page is made (${pages.map(x => x.kind).join(", ")})`);
      const staff = flat(pdf.slice(0, lead).map(x => x.text).join(" "));
      ok(/Hold it at eye level/.test(staff), `${tag}: the staff prompt is on the Staff Companion Sheet`);
      ok(lead >= 1 && lead <= 2, `${tag}: the Staff Companion Sheet is ${lead} page(s)`);
      ok(!pdf.some(x => /\(continued\)/i.test(x.text)), `${tag}: no "(continued)" page`);
      for (const lk of looks) {
        const L = lk.look, pg = pdf[lk.n + lead - 1];
        ids.push(L.id); usedIds.push(L.id);
        if (!pg) { problems.push(`${tag}: page ${lk.n} is missing from the PDF`); continue; }
        const lint = await p.evaluate(t => t.map(x => window.CognicopiaClinicalMatrix.dignity.lint(x)), L.invites);
        ok(L.invites.length === (stage === "late" ? 2 : 3), `${tag} ${L.id}: ${stage === "late" ? 2 : 3} invitations (${L.invites.length}: ${L.invites.join(" | ")})`);
        ok(lint.every(x => !x.length) && !L.invites.some(t => /do you remember|remember|recall|quiz|guess|wrong/i.test(t)), `${tag} ${L.id}: every invitation passes the dignity filter (${lint.map(x => x.join("+")).join(" ")})`);
        const text = flat(pg.text);
        ok(L.invites.every(t => text.includes(flat(t))), `${tag} ${L.id}: the invitations are printed on the page`);
        ok(pg.resident && /Ruth/.test(pg.text), `${tag} ${L.id}: the page carries the resident's name`);
        ok(!/staff|eye level|Therapy:|Clinical Tip/i.test(pg.text), `${tag} ${L.id}: no staff text on the resident's page`);
        ok(pg.util >= 0.6, `${tag} ${L.id}: the page is at least 60% full (${Math.round(pg.util * 100)}%)`);
        ok(pg.min >= FLOOR[stage] - 0.01, `${tag} ${L.id}: no type under the ${stage} floor of ${FLOOR[stage]} pt (${pg.min})`);
        /* 3:4, whole, inside the page */
        const a = L.art;
        ok(Math.abs(a.w / a.h - 0.75) < 0.005, `${tag} ${L.id}: the picture is 3:4 (${a.w.toFixed(1)} x ${a.h.toFixed(1)})`);
        ok(a.w >= 216, `${tag} ${L.id}: the picture is large (${(a.w / 72).toFixed(2)} in wide)`);
        ok(a.x >= 54 && a.x + a.w <= 612 - 54 && a.y >= TOP && a.y + a.h <= BOTTOM, `${tag} ${L.id}: the picture's frame is inside the margins and the band`);
        const inArt = pg.rects.filter(r => r[1] >= a.y - 2 && r[3] <= a.y + a.h + 2 && r[0] >= a.x - 40 && r[2] <= a.x + a.w + 40 && r[1] < a.y + a.h);
        const pic = pg.rects.filter(r => r[3] > a.y + 1 && r[1] < a.y + a.h - 1 && !(r[3] - r[1] < 8 && r[2] - r[0] > 400));
        const ux0 = Math.min(...pic.map(r => r[0])), uy0 = Math.min(...pic.map(r => r[1])), ux1 = Math.max(...pic.map(r => r[2])), uy1 = Math.max(...pic.map(r => r[3]));
        const tol = 7;
        ok(pic.length >= 1 && inArt.length >= 1 && (ux1 - ux0 >= a.w * 0.5 || uy1 - uy0 >= a.h * 0.5), `${tag} ${L.id}: the drawing is on the page and fills its frame (${pic.length} shapes, ${Math.round(ux1 - ux0)} x ${Math.round(uy1 - uy0)})`);
        ok(ux0 >= a.x - tol && uy0 >= a.y - tol && ux1 <= a.x + a.w + tol && uy1 <= a.y + a.h + tol,
          `${tag} ${L.id}: the whole drawing lies inside its 3:4 frame (drawing ${[ux0, uy0, ux1, uy1].map(Math.round).join(",")}, frame ${[a.x, a.y, a.x + a.w, a.y + a.h].map(Math.round).join(",")})`);
      }
    }
    ok(ids.length >= 2 && ids[0] !== ids[ids.length - 1] && new Set(ids).size >= Math.min(ids.length, 2), `${stage}: the clicks give different pictures (${ids.join(", ")})`);
    await ctx.close();
  }

  /* ---- the avoid list: a word from a picture, and the water topic ---- */
  {
    const { ctx, p } = await fresh();
    const word = await p.evaluate(ids => { const C = window.CognicopiaColoring, d = C.design(ids[0]);
      return d.title.split(/[^A-Za-z]+/).filter(w => w.length >= 4).sort((a, b) => b.length - a.length)[0].toLowerCase(); }, usedIds);
    await chooseResident(p, person("res-check-ruth-avoid", 2, { topics: [{ code: "water", label: "Water" }], other: word }));
    await only(p, ["looktalk"]);
    const seen = [];
    for (let click = 1; click <= 4; click++) {
      const { pages } = await generate(p, "today", "avoid " + click);
      pages.filter(x => x.kind === "looktalk" && x.look).forEach(x => seen.push(x.look.id));
    }
    const bad = await p.evaluate(([ids, w]) => { const C = window.CognicopiaColoring, re = new RegExp("(^|[^a-z])" + w + "([^a-z]|$)", "i");
      return ids.filter(id => { const d = C.design(id); return re.test([d.title, d.tags.join(" ").replace(/-/g, " "), d.talk].join(" ")) || d.sensitive.indexOf("water") >= 0; }); }, [seen, word]);
    ok(seen.length >= 4, `avoid: Look and talk pages are still made (${seen.length})`);
    ok(!bad.length, `avoid: no picture with "${word}" or one that touches water (${bad.join(", ")})`);
    await ctx.close();
  }

  /* ---- a late Week from the late set has a Look and talk page ---- */
  {
    const { ctx, p } = await fresh();
    await chooseResident(p, person("res-check-ruth-lateweek", 3));
    const { pages, pdf, lead } = await generate(p, "week", "late week");
    ok(pages.some(x => x.kind === "looktalk"), `late Week: a Look and talk page leads the picture slot (${pages.map(x => x.kind).join(", ")})`);
    const staff = flat(pdf.slice(0, lead).map(x => x.text).join(" "));
    ok(/Hold it at eye level/.test(staff), "late Week: the staff prompt is on the Staff Companion Sheet");
    const lk = pages.find(x => x.kind === "looktalk");
    if (lk) ok(lk.look.invites.length === 2, `late Week: two invitations (${lk.look.invites.join(" | ")})`);
    /* the page as a resident sees it, at full size, for a person to look at */
    await ctx.close();
  }
  ok(!errors.length, "no script errors" + (errors.length ? ": " + errors.slice(0, 3).join("; ") : ""));
  ok(!off.length, "nothing is requested off the computer" + (off.length ? ": " + off.slice(0, 3).join(" ") : ""));
} finally { await browser.close(); srv.close(); if (!process.env.CG_KEEP_PDF) try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) { /* a temporary folder */ } else console.log("PDFs kept in " + TMP); }

console.log(problems.length ? `look and talk check FAILED: ${problems.length} problem(s), ${passed} passed\n  - ` + problems.join("\n  - ")
  : `look and talk check passed: ${passed} checks in a real browser, PDFs read back (one library picture, 3:4 and whole inside the margins, large; two invitations at late and three otherwise, each passing the dignity filter; the resident's page 60% full at the stage's type with no staff text; the staff prompt on the Staff Companion Sheet; a new picture each click; the avoid list and the water topic keep pictures away; a late Week has a Look and talk page)`);
process.exit(problems.length ? 1 : 0);
