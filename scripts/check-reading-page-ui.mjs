#!/usr/bin/env node
/* =====================================================================
   The "A short read" page in the packet tool (packet.html, readingPage; the owner's request of November 30, 2026), in a real browser,
   every PDF read back with PyMuPDF. A story from assets/services/readingStories.js (CogniStories) set in the person's years, then its
   two invitations to talk. Made-up residents only, chosen through the resident chooser:
     the sizes    early and middle, standard and Extra-large print, born 1946 and with no birth year: each story prints on one sheet or
                  two, never more and never a "(continued)" page; every sheet at least 60% full; no type under the stage's floor at the
                  person's print size; every sentence of the story printed; its two invitations after it; the second sheet headed with
                  the story's own title
     the years    born 1946: only stories whose scene touches 1953 to 1974; no birth year: only the 1940s to the 1960s
     staff        one of the story's tips (with the name) is on the Staff Companion Sheet, none on the resident's pages, and a two-sheet
                  story is one row there
     bundle       in the whole building's one-file bundle a story is planned at the resident's print size even right after the last
                  resident's "For Staff" sheet: every story plans the same there as after a resident page, and four Extra-large residents'
                  Weeks of short reads have no "(continued)" page, every story sheet 60% full and set at 23.5 pt or more
     late         no reading page at the late stage, even when the box is forced on
     avoid        a word from a story typed on the profile's avoid list keeps every story with that word away
     ten clicks   ten Generates in a row never repeat a story before the person's stories have all been used
   Needs Playwright and PyMuPDF for python3 (exit 2 when either is missing). Run: node scripts/check-reading-page-ui.mjs
   ===================================================================== */
import fs from "fs";
import os from "os";
import path from "path";
import { spawnSync } from "child_process";
import { loadPlaywright, serve, agreed, chooseResident, makePacket } from "./lib/browser.mjs";

const TOP = 64, BOTTOM = 706;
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
    sizes = []; body = []
    for b in pg.get_text("dict")["blocks"]:
        for l in b.get("lines", []):
            for s in l.get("spans", []):
                if s["text"].strip() and s["bbox"][1] >= ${TOP} and s["bbox"][3] <= ${BOTTOM}:
                    sizes.append(round(s["size"], 2))
                    if not RES.search(s["text"]): body.append(round(s["size"], 2))
    out.append({"n": i + 1, "resident": bool(RES.search(text)), "text": text, "util": round((bottom - ${TOP}) / (${BOTTOM} - ${TOP}), 3), "min": min(sizes) if sizes else 0, "minBody": min(body) if body else 0})
print(json.dumps(out))
`;
const readPdf = f => { const r = spawnSync("python3", ["-I", "-c", PY, f], { encoding: "utf8", timeout: 120000, maxBuffer: 1 << 27 }); try { return JSON.parse(r.stdout); } catch (e) { return null; } };
const probe = spawnSync("python3", ["-I", "-c", "import fitz"], { encoding: "utf8" });
if (probe.status !== 0) { console.log("reading page check skipped: PyMuPDF is not installed for python3 (pip install pymupdf)"); process.exit(2); }

const { chromium } = loadPlaywright();
const { srv, base } = await serve();
const browser = await chromium.launch();
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "cg-reading-"));
const problems = [], errors = [], off = []; let passed = 0;
const ok = (c, m) => { if (c) passed++; else problems.push(m); };
const flat = t => String(t || "").replace(/\s+/g, " ").trim();

const person = (id, tier, born, vision, avoid) => ({ id, tier1_core: { preferredName: "Agnes", cognitiveTier: tier, occupation: { code: "teacher", label: "Teacher" },
  topHobbies: [{ code: "gardening", label: "Gardening" }, { code: "baking", label: "Baking" }], printNeeds: vision ? { vision: { code: vision, label: vision } } : {},
  topicsToAvoid: Object.assign({ topics: [], eras: [], people: "", places: "", other: "" }, avoid || {}), difficulty: { level: 3, label: "Moderate" } },
  tier2_enrichment: { birthYear: born, hometown: { place: "Fargo, North Dakota" }, music: { genres: [], artists: [], favoriteSong: "" }, tvMoviesSports: {}, activityPreferences: [] } });

async function fresh() {
  const ctx = await agreed(await browser.newContext({ viewport: { width: 1366, height: 900 }, serviceWorkers: "block", acceptDownloads: true }));
  const p = await ctx.newPage();
  p.on("pageerror", e => errors.push(e.message));
  p.on("request", r => { if (!r.url().startsWith(base) && !/^(data|blob):/.test(r.url())) off.push(r.url()); });
  await p.goto(base + "packet.html"); await p.waitForTimeout(1000);
  await p.evaluate(() => { const orig = window.choosePages; window.choosePages = (pages, r) => { window.__cgPreview = pages.map(x => ({ n: x.n, title: x.title, kind: x.kind, week: x.week, story: x.story })); return orig(pages, r); }; });
  return { ctx, p };
}
const only = (p, kinds, force) => p.evaluate(([k, f]) => document.querySelectorAll(".act").forEach(c => { if (f && k.includes(c.value)) c.disabled = false; c.checked = k.includes(c.value); c.dispatchEvent(new Event("change", { bubbles: true })); }), [kinds, !!force]);
async function generate(p, size, tag) {
  const { download } = await makePacket(p, { size, timeout: 180000 });
  const f = path.join(TMP, tag.replace(/\W+/g, "-") + "-" + Date.now() + ".pdf"); await download.saveAs(f);
  const pages = await p.evaluate(() => window.__cgPreview || []), pdf = readPdf(f) || [];
  let lead = 0; while (lead < pdf.length && /^For Staff/.test(pdf[lead].text.trim())) lead++;
  return { pages, pdf, lead };
}
/* With no birth year: the form's Generate asks for a year (a person's packet is made from one), but the whole building's bundle makes
   each resident's packet from the profile alone (requestFromProfile), where a year may be missing. This drives the same engine
   (packetSteps, seeded as buildPacket seeds it) with the form's request and the year left out, and reads the pages it shows the preview. */
async function noYear(p, size, tag) {
  const [download, pages] = await Promise.all([p.waitForEvent("download", { timeout: 180000 }), p.evaluate(sz => {
    let r = readForm(); r.born = NaN; r.size = sz; r = scrubProfile(r); seedPacket(r.first);
    let shown = [];
    try { const g = packetSteps(r, "full"); let st = g.next(); while (!st.done) { const v = st.value || {}; if (v.preview) { shown = v.pages.map(x => ({ n: x.n, title: x.title, kind: x.kind, week: x.week, story: x.story })); st = g.next(undefined); } else st = g.next(); } }
    finally { unseedPacket(); }
    return shown; }, size)]);
  const f = path.join(TMP, tag.replace(/\W+/g, "-") + "-" + Date.now() + ".pdf"); await download.saveAs(f);
  const pdf = readPdf(f) || [];
  let lead = 0; while (lead < pdf.length && /^For Staff/.test(pdf[lead].text.trim())) lead++;
  return { pages, pdf, lead };
}
/* the stories a Generate printed, in order: [{ id, sheets: [pdf pages] }] */
const storiesOf = (pages, pdf, lead) => { const out = [];
  pages.filter(x => x.kind === "reading").forEach(x => { const last = out[out.length - 1], sheet = pdf[x.n + lead - 1];
    if (last && last.id === x.story && last.ns[last.ns.length - 1] === x.n - 1 && last.sheets.length < 2 && last.second) { last.sheets.push(sheet); last.ns.push(x.n); last.second = false; }
    else out.push({ id: x.story, sheets: [sheet], ns: [x.n], second: true, title: x.title }); });
  return out; };

try {
  /* ---- the sizes: early and middle, standard and Extra-large print, born 1946 and no birth year ---- */
  for (const [stage, tier] of [["early", 1], ["middle", 2]]) for (const vision of ["standard", "xl"]) for (const born of [1946, null]) {
    const tag = `${stage} ${vision} ${born || "no birth year"}`;
    const { ctx, p } = await fresh();
    await chooseResident(p, person(`res-check-agnes-${stage}-${vision}-${born || "x"}`, tier, born || 1946, vision));
    ok(await p.$eval('.act[value="reading"]', c => !c.disabled && c.checked), `${tag}: A short read is on by default and allowed`);
    await only(p, ["reading"]);
    const { pages, pdf, lead } = born ? await generate(p, "today", tag) : await noYear(p, "today", tag);
    if (!pdf.length) { problems.push(`${tag}: the PDF could not be read back`); await ctx.close(); continue; }
    const floor = 18, lift = (vision === "xl" ? 23.5 : 18);     // the stage floor (the name banner's label), and the floor at the person's print size for everything they read
    const stories = storiesOf(pages, pdf, lead);
    ok(stories.length >= 1, `${tag}: a short read is made (${pages.map(x => x.kind).join(", ")})`);
    ok(!pdf.some(x => /continued/i.test(x.text)), `${tag}: no page says "continued"`);
    const staff = flat(pdf.slice(0, lead).map(x => x.text).join(" "));
    for (const st of stories) {
      const S = await p.evaluate(id => { const e = window.CogniStories.BY_ID[id]; return e ? { title: e.title, years: e.years, text: e.text, talk: e.talk, tips: e.tips,
        fits46: window.CogniStories.fits(e, 1946), fitsDec: window.CogniStories.fits(e, 0, [1940, 1950, 1960]) } : null; }, st.id);
      if (!S) { problems.push(`${tag}: story ${st.id} is unknown`); continue; }
      const t = `${tag} ${st.id}`;
      ok(st.sheets.length >= 1 && st.sheets.length <= 2 && st.sheets.every(Boolean), `${t}: one or two sheets (${st.sheets.length})`);
      st.sheets.forEach((sh, i) => {
        ok(sh.resident && /Agnes/.test(sh.text), `${t} sheet ${i + 1}: the resident's page, with the name`);
        ok(sh.util >= 0.6, `${t} sheet ${i + 1}: at least 60% full (${Math.round(sh.util * 100)}%)`);
        ok(sh.min >= floor - 0.01 && sh.minBody >= lift - 0.01, `${t} sheet ${i + 1}: no type under the ${floor} pt floor, and the story and its invitations at ${lift} pt or more (${sh.min}, ${sh.minBody})`);
        ok(flat(sh.text).includes(flat(S.title)), `${t} sheet ${i + 1}: headed with the story's title`);
        ok(!/staff|Therapy:|Clinical Tip|\{name\}/i.test(sh.text), `${t} sheet ${i + 1}: no staff text on the page`);
      });
      const body = flat(st.sheets.map(x => x.text).join(" "));
      const sentences = S.text.split(/\n\s*\n/).flatMap(pa => pa.replace(/\s+/g, " ").match(/[^.!?]+[.!?]+["'”’)]*/g) || [pa]).map(flat);
      const missing = sentences.filter(x => !body.includes(x));
      ok(!missing.length, `${t}: every sentence of the story is printed (${missing.slice(0, 2).join(" | ")})`);
      const lastText = flat(st.sheets[st.sheets.length - 1].text);
      ok(S.talk.length === 2 && S.talk.every(x => lastText.includes(flat(x))), `${t}: the two invitations follow the story`);
      const tips = S.tips.map(x => x.replace(/\{name\}/g, "Agnes"));
      ok(tips.some(x => staff.includes(flat(x.split(/(?<=[.!?])\s/)[0]))), `${t}: a tip of the story is on the Staff Companion Sheet`);
      ok(!tips.some(x => body.includes(flat(x.split(/(?<=[.!?])\s/)[0]))), `${t}: no tip on the resident's pages`);
      const rows = (staff.match(new RegExp(S.title.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "g")) || []).length;
      ok(rows === 1, `${t}: the story is one row on the Staff Companion Sheet (${rows})`);
      ok(born ? S.fits46 : S.fitsDec, `${t}: the story is set in the person's years (${S.years.join("-")})`);
    }
    ok(lead >= 1 && lead <= 2, `${tag}: the Staff Companion Sheet is ${lead} page(s)`);
    await ctx.close();
  }

  /* ---- the whole building's bundle: a story planned after the last resident's "For Staff" sheet ----
     In the one-file bundle the page before a resident's first activity page is the previous resident's Staff Companion Sheet (their cover
     sets no heading), and the story is measured before its own heading. It must be planned at the resident's print size, never at the
     staff size: planned at 19 or 22 pt and then set at 23.5 pt (Extra-large), it ran past the sheet onto a "(continued)" page. */
  {
    const { ctx, p } = await fresh();
    /* every story, planned as the first page after a staff sheet and as a page after a resident's own, at both stages, Extra-large */
    const plans = await p.evaluate(() => {
      const out = [];
      for (const stage of ["early", "middle"]) for (const st of Object.values(window.CogniStories.BY_ID)) {
        const talk = st.talk.map(t => pdfSafe(t)), title = pdfSafe(st.title);
        const plan = before => { const D = new Doc(); D.setStage(stage, "xl"); D.who = "Agnes"; D.title = before; const x = readingPlan(D, st, talk, title); return { x: x ? { f: x.f, g: x.g, n: x.pages.length } : null, lift: D.lift }; };
        const a = plan("For Staff"), b = plan("Which Would You Rather?");
        out.push({ id: st.id, stage, lift: a.lift, staff: a.x, own: b.x });
      }
      return out;
    });
    const differ = plans.filter(x => JSON.stringify(x.staff) !== JSON.stringify(x.own)), small = plans.filter(x => x.staff && x.staff.f < x.lift - 0.01);
    ok(plans.length >= 40 && !differ.length, `bundle: a story is planned the same after a staff sheet as after a resident page (${differ.slice(0, 4).map(x => x.stage + " " + x.id + " " + JSON.stringify(x.staff) + " vs " + JSON.stringify(x.own)).join("; ")})`);
    ok(!small.length, `bundle: no story is planned under the resident's print size (${small.slice(0, 4).map(x => x.stage + " " + x.id + " at " + x.staff.f + " pt, lift " + x.lift).join("; ")})`);
    /* the real bundle: four residents at Extra-large print, early and middle, every Week page a short read, read back */
    const ids = [];
    for (const [i, tier] of [[1, 1], [2, 2], [3, 1], [4, 2]]) {
      const prof = person(`res-check-agnes-bundle-${i}`, tier, 1940, "xl"); prof.tier1_core.preferredName = ["Agnes", "Beatrice", "Cora", "Della"][i - 1];
      await p.evaluate(async pr => { await CG_STORE_READY; CG_LS.setItem("cognicopia_resident_" + pr.id, JSON.stringify(pr)); }, prof); ids.push(prof.id);
    }
    const b64 = await p.evaluate(async ids => {
      const orig = window.requestFromProfile;
      window.requestFromProfile = (pr, extra) => { const r = orig(pr, extra); r.acts = { reading: true }; return r; };
      try { const res = await window.generateMonthlyFacilityBundle({ ids, save: false, covers: true, index: true }); return res.doc.output("datauristring").split(",")[1]; }
      finally { window.requestFromProfile = orig; }
    }, ids);
    const f = path.join(TMP, "bundle-xl-" + Date.now() + ".pdf"); fs.writeFileSync(f, Buffer.from(b64, "base64"));
    const pdf = readPdf(f) || [];
    const titles = await p.evaluate(() => Object.values(window.CogniStories.BY_ID).map(e => pdfSafe(e.title)));
    const sheets = pdf.filter(x => x.resident && titles.some(t => flat(x.text).includes(flat(t))));
    ok(pdf.length > 20 && sheets.length >= 12, `bundle: four residents' Week packets of short reads (${pdf.length} pages, ${sheets.length} story sheets)`);
    ok(!pdf.some(x => /continued/i.test(x.text)), `bundle: no page says "continued" (${pdf.filter(x => /continued/i.test(x.text)).map(x => x.n).join(", ")})`);
    const thin = sheets.filter(x => x.util < 0.6), tiny = sheets.filter(x => x.minBody < 23.5 - 0.01);
    ok(!thin.length, `bundle: every story sheet is at least 60% full (${thin.map(x => x.n + ": " + Math.round(x.util * 100) + "%").join(", ")})`);
    ok(!tiny.length, `bundle: every story sheet is set at 23.5 pt or more, Extra-large print (${tiny.map(x => x.n + ": " + x.minBody).join(", ")})`);
    await ctx.close();
  }

  /* ---- late: no reading page, even with the box forced on ---- */
  {
    const { ctx, p } = await fresh();
    await chooseResident(p, person("res-check-agnes-late", 3, 1946, "standard"));
    ok(await p.$eval('.act[value="reading"]', c => c.disabled || !c.checked), "late: the box is off on the form");
    await only(p, ["reading", "lyric", "tracing", "sensorycards"], true);
    for (const size of ["today", "week"]) {
      const { pages, pdf } = await generate(p, size, "late " + size);
      ok(pages.length && !pages.some(x => x.kind === "reading"), `late ${size}: no reading page (${pages.map(x => x.kind).join(", ")})`);
      ok(!pdf.some(x => /Tell me about a street you have lived on/.test(x.text)), `late ${size}: no story text in the PDF`);
    }
    await ctx.close();
  }

  /* ---- ten clicks, then the avoid list ---- */
  let firstId = "";
  {
    const { ctx, p } = await fresh();
    await chooseResident(p, person("res-check-agnes-ten", 2, 1946, "standard"));
    await only(p, ["reading"]);
    const pool = await p.evaluate(() => window.CogniStories.pick({ born: 1946, n: 999, record: false }).length);
    const ids = [], firsts = [];
    for (let click = 1; click <= 10; click++) {
      const { pages, pdf, lead } = await generate(p, "today", "ten " + click);
      const st = storiesOf(pages, pdf, lead).map(x => x.id);
      ok(st.length >= 1, `click ${click}: a short read is made`);
      firsts.push(st[0]); ids.push(...st);
    }
    firstId = firsts[0];
    const upTo = ids.slice(0, pool);
    ok(new Set(upTo).size === upTo.length, `ten clicks: no story comes back before the person's ${pool} stories are used (${ids.join(", ")})`);
    ok(firsts.every((x, i) => !i || x !== firsts[i - 1]), "ten clicks: each click opens with a different story from the one before");
    await ctx.close();
  }
  {
    const { ctx, p } = await fresh();
    const word = await p.evaluate(id => window.CogniStories.BY_ID[id].title.split(/[^A-Za-z]+/).filter(w => w.length >= 5).sort((a, b) => b.length - a.length)[0].toLowerCase(), firstId);
    await chooseResident(p, person("res-check-agnes-avoid", 2, 1946, "standard", { other: word }));
    await only(p, ["reading"]);
    const seen = [];
    for (let click = 1; click <= 4; click++) { const { pages, pdf, lead } = await generate(p, "today", "avoid " + click); seen.push(...storiesOf(pages, pdf, lead).map(x => x.id)); }
    const bad = await p.evaluate(([ids, w]) => { const re = new RegExp("(^|[^a-z])" + w + "([^a-z]|$)", "i");
      return ids.filter(id => { const e = window.CogniStories.BY_ID[id]; return re.test([e.title, e.text, e.talk.join(" ")].join(" ")); }); }, [seen, word]);
    ok(seen.length >= 4, `avoid: stories are still made (${seen.length})`);
    ok(!seen.includes(firstId) && !bad.length, `avoid: "${word}" keeps every story with it away (${bad.join(", ")})`);
    await ctx.close();
  }
  ok(!errors.length, "no script errors" + (errors.length ? ": " + errors.slice(0, 3).join("; ") : ""));
  ok(!off.length, "nothing is requested off the computer" + (off.length ? ": " + off.slice(0, 3).join(" ") : ""));
} finally { await browser.close(); srv.close(); if (!process.env.CG_KEEP_PDF) try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) { /* a temporary folder */ } else console.log("PDFs kept in " + TMP); }

console.log(problems.length ? `reading page check FAILED: ${problems.length} problem(s), ${passed} passed\n  - ` + problems.join("\n  - ")
  : `reading page check passed: ${passed} checks in a real browser, PDFs read back (early and middle, standard and Extra-large print, born 1946 and no birth year: one or two sheets, never "continued", every sheet 60% full at the floor or above, every sentence and both invitations printed, set in the person's years; the tips on the Staff Companion Sheet only, one row a story; none at late even when forced on; an avoided word keeps its stories away; ten clicks never repeat a story early)`);
process.exit(problems.length ? 1 : 0);
