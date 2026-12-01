#!/usr/bin/env node
/* =====================================================================
   The late stage is stage-true in the packet tool (packet.html; the owner's decision of November 30, 2026), in a real browser, with every
   PDF read back with PyMuPDF. A made-up late resident (blank faith) is chosen through the resident chooser:
     ticks      a late profile ticks the late set (LATE_SLOTS) by default, and the form says the late level prints only the late set
     sizes      Today is 1 to 3 activity pages, Week 4 to 6, Month four weeks of 4 to 6, and the page estimate counts the late Week (5)
     the set    every activity page's kind is in the late set; each week has a page to look at, hold and smell (sensorycards), a picture
                to talk about (a Look and talk page, which leads that slot since November 30, 2026; silhouette or a hybrid picture layout
                only when it cannot be made), a song (lyric, or a hybrid song layout) and a tracing or
                coloring page; no word puzzle of any kind, even with every page ticked; no hybrid word task (match-color) or read-aloud
                list (look-back); hybridSheets.js layoutsFor("late") holds only the four song and picture layouts
     the print  no resident page says "Staff"; the sensory page carries the name and invites, its safety line is on the Staff Companion
                Sheet; every resident page is at least 60% full; the staff sheet is at most two pages; no "(continued)" page anywhere;
                a blank faith gets no hymn (packet.html HYMN_TRAD) on any page
     one thing  every late activity page, read back from the PDF (PyMuPDF get_drawings): no ruled line under its title to write on and
                no "write" wording; the song page holds one line to sing or say together, the tracing page the name once and no "Now try
                it yourself:", Something to Do one job (since November 30, 2026: they printed writing lines and two to four items)
     no repeat  no two sheets of a late Week, or of any week of a late Month, show the same words and shapes, also when only four kinds
                are ticked (a short set prints fewer pages rather than the same picture, name, path or job again); 4 to 6 pages still
   Needs Playwright and PyMuPDF for python3 (exit 2 when either is missing). Run: node scripts/check-late-set-ui.mjs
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
    for d in pg.get_drawings():
        r = d["rect"]
        if r.y0 >= ${TOP} - 1 and r.y1 <= ${BOTTOM} + 6 and (r.width > 0.5 or r.height > 0.5): bottom = max(bottom, r.y1)
    for im in pg.get_image_info():
        r = fitz.Rect(im["bbox"])
        if r.y1 <= ${BOTTOM} + 6: bottom = max(bottom, r.y1)
    # ruled lines: a stroke that is one straight horizontal line across most of the page (a writing line, the name banner's rule or the
    # title's rule; a box or a picture is one closed outline of many parts, never counted). The page title is the first large span that
    # is not the name banner; the lines under it are the page's own.
    rules = []
    for d in pg.get_drawings():
        it = d["items"]
        if len(it) == 1 and it[0][0] == "l":
            a, b = it[0][1], it[0][2]
            if abs(a.y - b.y) < 1 and abs(a.x - b.x) >= 300 and ${TOP} <= a.y <= ${BOTTOM}: rules.append(round(a.y, 1))
    spans = [s for b in pg.get_text("dict")["blocks"] for l in b.get("lines", []) for s in l.get("spans", []) if s["text"].strip()]
    heads = sorted([s["bbox"][3] for s in spans if s["size"] >= 28 and ${TOP} <= s["bbox"][1] <= ${BOTTOM} and not RES.search(s["text"]) and s["text"].strip() != sys.argv[2]])
    head = heads[0] if heads else ${TOP}
    # what the sheet shows, for telling two sheets apart: its words and its shapes inside the printable band (not the page number)
    words = " ".join(b[4].strip() for b in pg.get_text("blocks") if ${TOP} <= b[1] and b[3] <= ${BOTTOM} + 6)
    shapes = ";".join(sorted(",".join(str(round(v)) for v in d["rect"]) + d.get("type", "") for d in pg.get_drawings() if d["rect"].y0 >= ${TOP} - 1 and d["rect"].y1 <= ${BOTTOM} + 6))
    out.append({"n": i + 1, "resident": bool(RES.search(text)), "text": text, "util": round((bottom - ${TOP}) / (${BOTTOM} - ${TOP}), 3),
                "lines": [r for r in rules if r > head + 20], "sig": words + "|" + shapes})
print(json.dumps(out))
`;
const readPdf = f => { const r = spawnSync("python3", ["-I", "-c", PY, f, "Edna"], { encoding: "utf8", timeout: 120000, maxBuffer: 1 << 27 }); try { return JSON.parse(r.stdout); } catch (e) { return null; } };
const probe = spawnSync("python3", ["-I", "-c", "import fitz"], { encoding: "utf8" });
if (probe.status !== 0) { console.log("late set check skipped: PyMuPDF is not installed for python3 (pip install pymupdf)"); process.exit(2); }

const { chromium } = loadPlaywright();
const { srv, base } = await serve();
const browser = await chromium.launch();
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "cg-lateset-"));
const problems = [], errors = [], off = []; let passed = 0;
const ok = (c, m) => { if (c) passed++; else problems.push(m); };

/* the kinds that are word puzzles, or otherwise outside the late set, which the matrix still allows at late */
const WORDY = ["search-guided", "provhint", "sayings", "choose-ending", "matching", "maze", "rather", "people", "talk", "orientation", "sequence", "era", "youryears", "memorymap",
  "wordsearch", "erasearch", "crossword", "search-large", "ladder", "anagram", "scramble", "name", "match", "assoc", "odd", "oddone", "sorting", "trivia", "career", "bingo", "popculture"];
const SONG = p => p.kind === "lyric" || (p.kind === "hybrid" && /^(trace-sing|hum-along)$/.test(p.layout));
const PICTURE = p => p.kind === "looktalk" || p.kind === "silhouette" || (p.kind === "hybrid" && /^(look-hold|trace-talk)$/.test(p.layout));
const TRACE = p => /^(tracing|color|mandala|pathtrace)$/.test(p.kind);
const SENSORY = p => p.kind === "sensorycards";

try {
  const ctx = await agreed(await browser.newContext({ viewport: { width: 1366, height: 900 }, serviceWorkers: "block", acceptDownloads: true }));
  const p = await ctx.newPage();
  p.on("pageerror", e => errors.push(e.message));
  p.on("request", r => { if (!r.url().startsWith(base) && !/^(data|blob):/.test(r.url())) off.push(r.url()); });
  await p.goto(base + "packet.html"); await p.waitForTimeout(1200);
  /* every page the preview shows, with its kind, layout and week, as the engine made it */
  await p.evaluate(() => { const orig = window.choosePages; window.choosePages = (pages, r) => { window.__cgPreview = pages.map(x => ({ n: x.n, title: x.title, kind: x.kind, week: x.week, layout: x.layout, slot: x.slot })); return orig(pages, r); }; });
  /* a made-up resident at the late stage (Tier 3), with a life story and a blank faith box */
  await chooseResident(p, { id: "res-check-edna", tier1_core: { preferredName: "Edna", cognitiveTier: 3, occupation: { code: "homemaker", label: "Homemaker" },
    topHobbies: [{ code: "gardening", label: "Gardening" }, { code: "baking", label: "Baking" }], printNeeds: {}, topicsToAvoid: { topics: [], eras: [], people: "", places: "", other: "" }, difficulty: { level: 2, label: "Gentle" } },
    tier2_enrichment: { birthYear: 1936, hometown: { place: "Mankato, Minnesota" }, music: { genres: [], artists: ["Patsy Cline"], favoriteSong: "" }, tvMoviesSports: {}, activityPreferences: [{ code: "word-search", label: "Word search" }] } });
  const LATE = await p.evaluate(() => LATE_KINDS.slice());
  const HYMNS = await p.evaluate(() => Object.keys(HYMN_TRAD));
  ok(await p.$eval('input[name="stage"][value="late"]', e => e.checked), "the late profile sets the late stage");
  const ticked = await p.$$eval(".act", e => e.filter(c => c.checked).map(c => c.value));
  const present = await p.$$eval(".act", e => e.map(c => c.value));
  ok(LATE.filter(k => present.includes(k)).every(k => ticked.includes(k)) && ticked.every(k => LATE.includes(k) || k === "notes" || k === "facsupport"),
    `a late profile ticks the late set and nothing else but the staff pages (${ticked.join(", ")})`);
  ok(/only from the late set/.test(await p.textContent("#lateActivityHint")) && await p.$eval("#lateActivityHint", e => !e.hidden), "the form says the late level is made only from the late set");
  /* hybridSheets.js: the late layouts, and a word task asked for at late is never composed */
  const lays = await p.evaluate(() => { const H = window.CogniHybrid, R = { pick: l => l[0], shuffle: l => l.slice() };
    return { late: H.layoutsFor("late"), song: H.layoutsFor("late", "song"), picture: H.layoutsFor("late", "picture"), mid: H.layoutsFor("middle"),
      asked: H.compose({ R, born: 1936, stage: "late", layout: "match-color", avoid: () => false }).layout }; });
  ok(lays.late.join() === "trace-sing,hum-along,look-hold,trace-talk" && lays.song.join() === "trace-sing,hum-along" && lays.picture.join() === "look-hold,trace-talk" && lays.mid.includes("match-color"),
    `layoutsFor: late is the song and picture layouts only (${lays.late.join(", ")}), middle keeps them all`);
  ok(!/^(match-color|look-back)$/.test(lays.asked), `a match-color layout asked for at late is composed as ${lays.asked}`);
  /* the page estimate counts a late Week as five activity pages */
  await p.selectOption("#size", "week");
  const est = await p.evaluate(() => { const on = v => !!document.querySelector('.act[value="' + v + '"]:checked'); return { got: estimateCount(), want: sizeFor("week", "late").target + 1 + 3 + 1 + (on("facsupport") ? 3 : 0) + (on("notes") ? 1 : 0), target: sizeFor("week", "late").target }; });
  ok(est.target === 5 && est.got === est.want, `the page estimate counts the late Week (${est.got}, expected ${est.want})`);

  /* the jobs "Something to Do" can print, to count them on a page */
  const JOBS = await p.evaluate(() => TASK_GENERIC.concat(...Object.values(TASK_BY_TRADE)).map(x => x[0]));
  /* a short set as well (only four kinds ticked, one of them with nothing to print: no family story): before November 30, 2026 its
     Week came round to the same kinds again and printed the same picture, the same name to trace or the same job twice */
  const runs = [{ size: "today" }, { size: "week" }, { size: "week", every: true }, { size: "month" },
    { size: "week", kinds: ["lyric", "tracing", "task", "color"] }, { size: "week", kinds: ["color", "tracing", "task", "familystory"] }, { size: "week", kinds: ["color", "tracing", "pathtrace", "mandala"] }];
  for (const run of runs) {
    if (run.every) await p.evaluate(() => document.querySelectorAll(".act").forEach(c => { if (!c.disabled) { c.checked = true; c.dispatchEvent(new Event("change", { bubbles: true })); } }));
    if (run.kinds) await p.evaluate(k => document.querySelectorAll(".act").forEach(c => { c.checked = k.includes(c.value) || c.value === "notes" || c.value === "facsupport"; c.dispatchEvent(new Event("change", { bubbles: true })); }), run.kinds);
    const tag = run.size + (run.every ? " (every page ticked)" : run.kinds ? " (" + run.kinds.join(", ") + " ticked)" : "");
    const { download } = await makePacket(p, { size: run.size, timeout: run.size === "month" ? 300000 : 120000 });
    const f = path.join(TMP, tag.replace(/\W+/g, "-") + ".pdf"); await download.saveAs(f);
    const pages = await p.evaluate(() => window.__cgPreview || []), pdf = readPdf(f) || [];
    if (!pdf.length) { problems.push(`${tag}: the PDF could not be read back`); continue; }
    /* the sizes */
    const weeks = run.size === "month" ? [1, 2, 3, 4].map(w => pages.filter(x => x.week === w)) : [pages];
    if (run.size === "today") ok(pages.length >= 1 && pages.length <= 3, `${tag}: 1 to 3 activity pages (${pages.length})`);
    else weeks.forEach((wk, i) => ok(wk.length >= 4 && wk.length <= 6, `${tag}${weeks.length > 1 ? " week " + (i + 1) : ""}: 4 to 6 activity pages (${wk.length}: ${wk.map(x => x.kind).join(", ")})`));
    if (run.size === "month") ok(pages.every(x => x.week >= 1 && x.week <= 4), `${tag}: every page is marked with its week`);
    /* the set */
    const outside = pages.filter(x => !LATE.includes(x.kind));
    ok(!outside.length, `${tag}: every activity page's kind is in the late set (${outside.map(x => x.kind + " " + x.title).join(" | ")})`);
    ok(!pages.some(x => WORDY.includes(x.kind)), `${tag}: no word puzzle and no other kind outside the late set`);
    ok(!pages.some(x => x.kind === "hybrid" && /^(match-color|look-back)$/.test(x.layout)), `${tag}: no hybrid word task (${pages.filter(x => x.kind === "hybrid").map(x => x.layout).join(", ")})`);
    if (run.size !== "today" && !run.kinds) weeks.forEach((wk, i) => {
      const w = weeks.length > 1 ? " week " + (i + 1) : "";
      ok(wk.some(SONG), `${tag}${w}: a song page (${wk.map(x => x.kind + (x.layout ? ":" + x.layout : "")).join(", ")})`);
      ok(wk.some(TRACE), `${tag}${w}: a tracing or coloring page`);
      ok(wk.some(SENSORY), `${tag}${w}: a page to look at, hold and smell`);
      ok(wk.some(PICTURE), `${tag}${w}: a picture to talk about`);
      /* Look and talk (packet.html lookTalkPage, November 30, 2026) leads the picture slot whenever it can be made */
      ok(wk.some(x => x.kind === "looktalk"), `${tag}${w}: a Look and talk page fills the picture slot (${wk.map(x => x.kind).join(", ")})`);
      ok(wk.some(x => x.kind === "task"), `${tag}${w}: something to do`);
    });
    /* the print, read back */
    const resident = pdf.filter(x => x.resident), cover = /Your Personalized Activity Packet/;
    ok(resident.length >= pages.length, `${tag}: the PDF holds every activity page (${resident.length} resident pages for ${pages.length})`);
    ok(!resident.some(x => /staff/i.test(x.text)), `${tag}: no resident page says "Staff" (${resident.filter(x => /staff/i.test(x.text)).map(x => x.n).join(", ")})`);
    const under = resident.filter(x => !cover.test(x.text) && x.util < 0.6);
    ok(!under.length, `${tag}: every resident page is at least 60% full (${under.map(x => x.n + " " + Math.round(x.util * 100) + "% " + x.text.split("\n").slice(0, 4).join(" ")).join(" | ")})`);
    let lead = 0; while (lead < pdf.length && /^For Staff/.test(pdf[lead].text.trim())) lead++;
    ok(lead >= 1 && lead <= 2, `${tag}: the Staff Companion Sheet is ${lead} page(s) (at most 2)`);
    ok(!pdf.some(x => /\(continued\)/i.test(x.text)), `${tag}: no "(continued)" page anywhere`);
    /* the late rule on every activity page, read back from the PDF (cognicopia-clinical-dignity: no writing lines, one item per page):
       no ruled line under the title (a box or a picture is one closed outline and is not a line), no "write" wording, one line of a song,
       one name to trace and no "Now try it yourself:", one job */
    const sheet = x => pdf[x.n + lead - 1];
    for (const x of pages) {
      const sh = sheet(x); if (!sh) { problems.push(`${tag}: page ${x.n} (${x.kind}) is not in the PDF`); continue; }
      const where = `${tag}: ${x.kind} "${x.title}" (PDF page ${sh.n})`, lines = sh.text.split("\n").map(t => t.trim()).filter(Boolean);
      ok(!sh.lines.length, `${where} has no ruled line to write on (${sh.lines.length} at ${sh.lines.join(", ")})`);
      ok(!/\bwrite\b|\bon the lines?\b|try it yourself/i.test(sh.text), `${where} says nothing about writing (${(sh.text.match(/[^\n]*(\bwrite\b|\bon the lines?\b|try it yourself)[^\n]*/i) || [""])[0]})`);
      if (x.kind === "lyric") ok(lines.filter(t => /\.\.\.$|…$/.test(t)).length === 1, `${where} holds one line to sing or say (${lines.filter(t => /\.\.\.$|…$/.test(t)).length})`);
      if (x.kind === "tracing") ok(lines.filter(t => t === "EDNA").length === 1, `${where} holds the name to trace once (${lines.filter(t => t === "EDNA").length})`);
      if (x.kind === "task") ok(lines.filter(t => JOBS.includes(t)).length === 1, `${where} shows one job (${lines.filter(t => JOBS.includes(t)).join(", ")})`);
    }
    /* never the same page twice in a week: the same words and the same shapes on two sheets */
    if (run.size !== "today") weeks.forEach((wk, i) => {
      const seen = new Map(), twice = [];
      for (const x of wk) { const sh = sheet(x); if (!sh) continue; if (seen.has(sh.sig)) twice.push(`${seen.get(sh.sig)} and ${sh.n} (${x.kind} "${x.title}")`); else seen.set(sh.sig, sh.n); }
      ok(!twice.length, `${tag}${weeks.length > 1 ? " week " + (i + 1) : ""}: no page prints twice in the week (${twice.join("; ")})`);
    });
    const hymn = pdf.filter(x => HYMNS.some(h => x.text.replace(/\s+/g, " ").includes(h)));
    ok(!hymn.length, `${tag}: a blank faith gets no hymn (${hymn.map(x => x.n).join(", ")})`);
    const sens = resident.filter(x => /Look, Hold and Smell/.test(x.text));
    if (pages.some(SENSORY)) {
      ok(sens.length >= 1 && sens.every(x => /MADE FOR:/.test(x.text) && /Edna/.test(x.text) && /To smell/.test(x.text) && !/never to eat|allerg/i.test(x.text)),
        `${tag}: the sensory page is the resident's (their name, things to look at and smell, no safety text on it)`);
      const staffText = pdf.slice(0, lead).map(x => x.text).join(" ").replace(/\s+/g, " ");
      ok(/Look, Hold and Smell/.test(staffText) && /never to eat/.test(staffText), `${tag}: its safety line is on the Staff Companion Sheet, by its title`);
    }
  }
  /* a look at the form's hint, as a director sees it, on a laptop and a phone */
  for (const [w, h] of [[1366, 768], [390, 844]]) {
    await p.setViewportSize({ width: w, height: h });
    await p.$eval("#lateActivityHint", e => e.scrollIntoView({ block: "center" }));
    await p.screenshot({ path: path.join(os.tmpdir(), `cg-late-hint-${w}.png`) });
    ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${w} px: nothing scrolls sideways`);
  }
  await ctx.close();
  ok(!errors.length, "no script errors" + (errors.length ? ": " + errors.slice(0, 3).join("; ") : ""));
  ok(!off.length, "nothing is requested off the computer" + (off.length ? ": " + off.slice(0, 3).join(" ") : ""));
} finally { await browser.close(); srv.close(); try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) { /* a temporary folder */ } }

console.log(problems.length ? `late set check FAILED: ${problems.length} problem(s), ${passed} passed\n  - ` + problems.join("\n  - ")
  : `late set check passed: ${passed} checks in a real browser, PDFs read back (a late profile ticks the late set; Today 1 to 3, Week 4 to 6, Month four weeks of 4 to 6; every page from the late set, each week a sensory page, a picture (a Look and talk page), a song, tracing or coloring and something to do; no word puzzle even with every page ticked, no hybrid word task; no "Staff" on a resident page, every resident page 60% full, the staff sheet at most two pages, no "(continued)" page, no hymn for a blank faith)`);
process.exit(problems.length ? 1 : 0);
