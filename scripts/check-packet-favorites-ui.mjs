#!/usr/bin/env node
/* =====================================================================
   The pages they love, on the packet side (packet.html; the owner's request of November 30, 2026). The profile saves its stars as
   tier1_core.favoritePages ([{code,label}], or plain kind ids); the packet tool reads them through getActiveResidentContext, ticks those
   kinds, and packetSteps puts them first, in a real browser with every PDF read back with PyMuPDF (made-up residents only):
     kinds      every kind the profile can star (ClinicalMatrix ACTIVITIES with tools "packet" and a domain other than "staff") is a real
                packet kind: a page maker in packetSteps' MAKERS, a box on the form, under the matrix's own name
     ticked     choosing a resident with stars ticks those kinds on the form; [{code,label}] and plain ids both work; at most four
     first      the starred kinds lead every Generate (a Week) and every week of a Month, in the order starred, and print each time with new
                content; the Staff Companion Sheet names a starred page "A page they love"
     the stage  a starred kind the stage does not allow never prints: a word search at the middle stage's "Large word search" (early only),
                and at the late stage anything outside the late set (sayings, a word search), while a late-set star still leads
   Needs Playwright and PyMuPDF for python3 (exit 2 when either is missing). Run: node scripts/check-packet-favorites-ui.mjs
   ===================================================================== */
import fs from "fs";
import os from "os";
import path from "path";
import { spawnSync } from "child_process";
import { loadPlaywright, serve, agreed, chooseResident, makePacket, ROOT } from "./lib/browser.mjs";

const PY = `
import sys, json
try:
    import pymupdf as fitz
except ImportError:
    import fitz
d = fitz.open(sys.argv[1])
print(json.dumps([p.get_text() for p in d]))
`;
const readPdf = f => { const r = spawnSync("python3", ["-I", "-c", PY, f], { encoding: "utf8", timeout: 60000, maxBuffer: 1 << 26 }); try { return JSON.parse(r.stdout); } catch (e) { return null; } };
const probe = spawnSync("python3", ["-I", "-c", "import fitz"], { encoding: "utf8" });
if (probe.status !== 0) { console.log("favorites check skipped: PyMuPDF is not installed for python3 (pip install pymupdf)"); process.exit(2); }

const problems = [], errors = [], off = []; let passed = 0;
const ok = (c, m) => { if (c) passed++; else problems.push(m); };

/* ---- the page makers in packetSteps, read from the source ---- */
const src = fs.readFileSync(path.join(ROOT, "packet.html"), "utf8");
const at = src.indexOf("const MAKERS={"), end = src.indexOf("\n  };", at);
const makers = new Set(at > 0 && end > at ? [...src.slice(at, end).matchAll(/^\s{4}"?([a-z][a-z-]*)"?\s*:/gm)].map(m => m[1]) : []);
ok(makers.size >= 40, `packetSteps' page makers were read from packet.html (${makers.size})`);

const { chromium } = loadPlaywright();
const { srv, base } = await serve();
const browser = await chromium.launch();
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "cg-favs-"));

/* a made-up resident with a full life story; over: the fields that change */
const person = (id, tier, favoritePages) => ({ id, tier1_core: { preferredName: "Lorna", cognitiveTier: tier, occupation: { code: "teacher", label: "Teacher" },
  topHobbies: [{ code: "gardening", label: "Gardening" }, { code: "baking", label: "Baking" }], printNeeds: {}, topicsToAvoid: { topics: [], eras: [], people: "", places: "", other: "" },
  difficulty: { level: 3, label: "Moderate" }, favoritePages },
  tier2_enrichment: { birthYear: 1940, hometown: { place: "Ames, Iowa" }, music: { genres: [], artists: ["Patsy Cline"], favoriteSong: "" }, tvMoviesSports: {}, activityPreferences: [] } });
async function fresh() {
  const ctx = await agreed(await browser.newContext({ viewport: { width: 1366, height: 900 }, serviceWorkers: "block", acceptDownloads: true }));
  const p = await ctx.newPage();
  p.on("pageerror", e => errors.push(e.message));
  p.on("request", r => { if (!r.url().startsWith(base) && !/^(data|blob):/.test(r.url())) off.push(r.url()); });
  await p.goto(base + "packet.html"); await p.waitForTimeout(1200);
  await p.evaluate(() => { const orig = window.choosePages; window.choosePages = (pages, r) => { window.__cgPreview = pages.map(x => ({ n: x.n, title: x.title, kind: x.kind, week: x.week, fav: x.fav })); return orig(pages, r); }; });
  return { ctx, p };
}
async function generate(p, size, tag) {
  const { download } = await makePacket(p, { size, timeout: size === "month" ? 300000 : 120000 });
  const f = path.join(TMP, tag.replace(/\W+/g, "-") + "-" + Date.now() + ".pdf"); await download.saveAs(f);
  return { pages: await p.evaluate(() => window.__cgPreview || []), pdf: readPdf(f) || [] };
}
const ticked = p => p.$$eval(".act", e => e.filter(c => c.checked).map(c => c.value));

try {
  /* ---- every kind the profile can star is a real packet kind ---- */
  {
    const { ctx, p } = await fresh();
    const lists = await p.evaluate(() => ({ cm: window.CognicopiaClinicalMatrix.ACTIVITIES.filter(a => a.tools.includes("packet") && a.domain !== "staff").map(a => ({ id: a.id, name: a.name })),
      form: ACTIVITIES.map(a => ({ id: a.id, label: a.label })), boxes: [...document.querySelectorAll(".act")].map(c => c.value) }));
    const noMaker = lists.cm.filter(a => !makers.has(a.id)), noBox = lists.cm.filter(a => !lists.boxes.includes(a.id));
    const named = lists.cm.filter(a => { const f = lists.form.find(x => x.id === a.id); return !f || f.label !== a.name; });
    ok(lists.cm.length >= 40, `the matrix lists the packet kinds a profile can star (${lists.cm.length})`);
    ok(!noMaker.length, `every starrable kind has a page maker in packetSteps (${noMaker.map(a => a.id).join(", ")})`);
    ok(!noBox.length, `every starrable kind is a box on the packet form (${noBox.map(a => a.id).join(", ")})`);
    ok(!named.length, `every starrable kind has the matrix's own name on the form (${named.map(a => a.id).join(", ")})`);
    await ctx.close();
  }

  /* ---- the middle stage: two stars, as {code,label}, and one the stage does not allow ---- */
  {
    const { ctx, p } = await fresh();
    await chooseResident(p, person("res-check-lorna", 2, [{ code: "mandala", label: "Color the pattern" }, { code: "lyric", label: "Finish the line" }, { code: "search-large", label: "Large word search (12 or 15 square)" }]));
    const on = await ticked(p);
    ok(on.includes("mandala") && on.includes("lyric"), `the stars are ticked on the form (${on.join(", ")})`);
    ok(await p.$eval('.act[value="search-large"]', c => c.disabled && !c.checked), "a star the stage does not allow stays off on the form");
    const lyricText = [];
    for (let i = 1; i <= 2; i++) {
      const wk = await generate(p, "week", "middle-week-" + i);
      ok(wk.pages.slice(0, 2).map(x => x.kind).join() === "mandala,lyric", `Week ${i}: the two stars lead, in the order starred (${wk.pages.map(x => x.kind).join(", ")})`);
      ok(wk.pages.length >= 5 && wk.pages.length <= 7, `Week ${i}: still 5 to 7 activity pages (${wk.pages.length})`);
      ok(!wk.pages.some(x => x.kind === "search-large"), `Week ${i}: the star the stage does not allow never prints`);
      ok(wk.pages.filter(x => x.fav).map(x => x.kind).join() === "mandala,lyric", `Week ${i}: the starred pages are marked as loved, and only they`);
      let lead = 0; while (lead < wk.pdf.length && /^For Staff/.test(wk.pdf[lead].trim())) lead++;
      const staff = wk.pdf.slice(0, lead).join(" ").replace(/\s+/g, " ");
      ok(lead >= 1 && lead <= 2 && /A page they love/.test(staff), `Week ${i}: the Staff Companion Sheet names a starred page "A page they love", in ${lead} page(s)`);
      ok(!wk.pdf.slice(lead).some(x => /A page they love/.test(x)), `Week ${i}: "A page they love" is never on a resident page`);
      lyricText.push(wk.pdf.slice(lead).find(x => /Finish the Line/i.test(x)) || "");
    }
    ok(lyricText[0] && lyricText[1] && lyricText[0] !== lyricText[1], "a starred page prints with new content on each Generate");
    const mo = await generate(p, "month", "middle-month");
    for (const w of [1, 2, 3, 4]) {
      const wk = mo.pages.filter(x => x.week === w);
      ok(wk.slice(0, 2).map(x => x.kind).join() === "mandala,lyric", `Month week ${w}: the stars lead the week (${wk.map(x => x.kind).join(", ")})`);
    }
    await ctx.close();
  }

  /* ---- plain ids, and at most four ---- */
  {
    const { ctx, p } = await fresh();
    await chooseResident(p, person("res-check-lorna-five", 1, ["color", "tracing", "talk", "dots", "crossword"]));
    const wk = await generate(p, "week", "early-five");
    ok(wk.pages.slice(0, 4).map(x => x.kind).join() === "color,tracing,talk,dots", `plain ids work, and four stars lead (${wk.pages.map(x => x.kind).join(", ")})`);
    ok(wk.pages.filter(x => x.fav).length === 4, "a fifth star is not one");
    await ctx.close();
  }

  /* ---- the late stage: only a late-set star prints, and it leads every week ---- */
  {
    const { ctx, p } = await fresh();
    await chooseResident(p, person("res-check-lorna-late", 3, [{ code: "sayings", label: "Proverbs and sayings" }, { code: "wordsearch", label: "Word search" }, { code: "color", label: "Coloring page" }]));
    const mo = await generate(p, "month", "late-month");
    ok(!mo.pages.some(x => x.kind === "sayings" || x.kind === "wordsearch"), `late: a star outside the late set never prints (${[...new Set(mo.pages.map(x => x.kind))].join(", ")})`);
    for (const w of [1, 2, 3, 4]) {
      const wk = mo.pages.filter(x => x.week === w);
      ok(wk[0] && wk[0].kind === "color" && wk.length >= 4 && wk.length <= 6, `late Month week ${w}: the late-set star leads a week of 4 to 6 (${wk.map(x => x.kind).join(", ")})`);
    }
    await ctx.close();
  }
  ok(!errors.length, "no script errors" + (errors.length ? ": " + errors.slice(0, 3).join("; ") : ""));
  ok(!off.length, "nothing is requested off the computer" + (off.length ? ": " + off.slice(0, 3).join(" ") : ""));
} finally { await browser.close(); srv.close(); try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) { /* a temporary folder */ } }

console.log(problems.length ? `packet favorites check FAILED: ${problems.length} problem(s), ${passed} passed\n  - ` + problems.join("\n  - ")
  : `packet favorites check passed: ${passed} checks in a real browser, PDFs read back (every starrable kind is a packet kind with a page maker and a box; stars are ticked and lead every Week and every week of a Month in the order starred, with new content each time, at most four; "A page they love" on the Staff Companion Sheet only; a star the stage does not allow never prints, at late only the late set)`);
process.exit(problems.length ? 1 : 0);
