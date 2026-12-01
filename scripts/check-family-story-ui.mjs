#!/usr/bin/env node
/* =====================================================================
   The "A story from your family" page in the packet tool (packet.html, familyStoryPage; the owner's request of November 30, 2026), in a
   real browser, every PDF read back with PyMuPDF. The story is the family intake's one story, kept on the profile as
   tier3_deep.familyStory { text, by: "family", at } (js/familyIntake.js). Made-up residents and made-up stories only:
     the page     a profile with a story gets one page that prints the family's own words exactly, then "Tell me more about this.";
                  the resident's page (their name, no staff text) at least 60% full, no type under the stage's floor; the staff note
                  ("Written by the family; read it aloud slowly, then wait.") is on the Staff Companion Sheet, not on the page; a living
                  person named in the story is no reason to leave it out
     no page      with no story on the profile, with a story under 40 characters, with a story that touches the avoid list, and with a
                  story that names someone marked as passed away
     for staff    a story that tells of a death or an illness, one about the army when military is not marked welcome, and one the
                  dignity filter objects to make no page; each is on the Staff Companion Sheet as "From the family (not printed for the
                  resident): ..." in the family's words, the sheet still at most two pages; with military marked welcome the army story
                  prints. The loss, illness and war lists are word for word the short reads' own (scripts/check-reading-stories.mjs)
     sentences    a late story with "Dr.", "St." and an initial is cut only after whole sentences, on the page and on the staff sheet
     late         a long story at the late stage: the page keeps the first sentences that fit at the late type, exactly and in order,
                  the rest of it is on the Staff Companion Sheet in the family's words, the sheet stays at most two pages; a late Week
                  made from the late set has the story once
   Needs Playwright and PyMuPDF for python3 (exit 2 when either is missing). Run: node scripts/check-family-story-ui.mjs
   ===================================================================== */
import fs from "fs";
import os from "os";
import path from "path";
import { spawnSync } from "child_process";
import { loadPlaywright, serve, agreed, chooseResident, makePacket, ROOT } from "./lib/browser.mjs";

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
if (probe.status !== 0) { console.log("family story check skipped: PyMuPDF is not installed for python3 (pip install pymupdf)"); process.exit(2); }

const { chromium } = loadPlaywright();
const { srv, base } = await serve();
const browser = await chromium.launch();
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "cg-famstory-"));
const problems = [], errors = [], off = []; let passed = 0;
const ok = (c, m) => { if (c) passed++; else problems.push(m); };
const flat = t => String(t || "").replace(/\s+/g, " ").trim();
/* sentences, as a reader splits them: never after a title or short form (Dr., Mrs., St.) or a single letter (an initial) */
const sentences = t => t.split(/\n+/).flatMap(p => p.split(/(?<!\b(?:Mr|Mrs|Ms|Dr|St|Mt|Jr|Sr|Rev|[A-Za-z])\.)(?<=[.!?]["')\]]*)\s+/)).map(flat).filter(Boolean);
const NOTE = "Written by the family; read it aloud slowly, then wait.";

/* made-up stories */
const STORY = "Every summer Mom and her sister June ran the pie stand at the county fair. Mom always said the secret was cold butter and a warm kitchen. People lined up before the gates even opened.";
const SHORT = "We loved Sunday dinners.";
const AVOIDED = "Dad kept the lighthouse lamp polished for thirty years, and every evening he climbed the stairs to light it before supper.";
const PASSED = "Harold built the porch swing himself one spring, and every evening the two of them sat out there until the fireflies came.";
const LONG = "Mom grew up on a dairy farm outside Pella with four brothers and a little sister. Every morning before school she helped milk the cows, and she said she could do it half asleep. " +
  "In the spring the whole family planted a garden that ran all the way down to the creek. There were beans, sweet corn, tomatoes and more cucumbers than anyone could eat.\n" +
  "Saturday nights were for the dance hall in town, where the band played until midnight. That is where she met Dad, who asked her to dance three times before she said yes. " +
  "They were married in the little white house on Maple Street in June. She baked her own cake, and it leaned to one side, and everyone said it was the best cake they ever had. " +
  "Later she taught Sunday school for many years and kept a jar of peppermints on the piano for the children. She still hums the old songs when she folds the laundry.";

/* stories the resident's page may not hold (familyStoryPage, storyRefused): for staff only */
const DEATH = "Since Dad died she gets anxious after supper, so we put the radio on and she hums along to the old songs.";
const ILL = "She spent a month in the hospital last winter, and now she likes the radio on early and a warm cup of tea.";
const ARMY = "Dad came home from the Army in 1953 and opened a hardware store on Main Street with his brother Frank.";
/* a service story the dignity filter itself lets through (it bars "army" and "navy" at every setting): only the welcome setting decides */
const MARINES = "Dad came home from the Marines in 1953 and opened a hardware store on Main Street with his brother Frank.";
const BABYISH = "She called every one of us sweetie and kept a jar of peppermints on the counter for whoever came by the house.";
/* a long story whose first sentence holds "Dr." and "St.": at late it is cut after whole sentences only */
const ABBR = "Mom worked for Dr. Harris in St. Paul for thirty years, keeping his books and greeting every caller by name at the front desk. " +
  "She walked to work along the river every morning, rain or shine, with her lunch in a tin pail. Mrs. J. Olson from next door walked with her on Fridays. " +
  "On Saturdays she baked bread for the whole street, six loaves at a time, and the smell came out every window. " +
  "In the summer the family drove up to the lake and rented the same cabin by the big pines. Mom could bait a hook faster than any of the boys. " +
  "She still likes a cup of strong coffee and the window open a little, whatever the weather.";
const person = (id, tier, deep, avoid) => ({ id, tier1_core: { preferredName: "Lorraine", cognitiveTier: tier, occupation: { code: "homemaker", label: "Homemaker" },
  topHobbies: [{ code: "baking", label: "Baking" }], printNeeds: {}, topicsToAvoid: Object.assign({ topics: [], eras: [], people: "", places: "", other: "" }, avoid || {}), difficulty: { level: 3, label: "Moderate" } },
  tier2_enrichment: { birthYear: 1939, hometown: { place: "Pella, Iowa" }, music: { genres: [], artists: [], favoriteSong: "" }, tvMoviesSports: {}, activityPreferences: [] },
  tier3_deep: Object.assign({ people: [] }, deep || {}) });
const story = text => ({ familyStory: { text, by: "family", at: "2026-11-28" } });

async function fresh() {
  const ctx = await agreed(await browser.newContext({ viewport: { width: 1366, height: 900 }, serviceWorkers: "block", acceptDownloads: true }));
  const p = await ctx.newPage();
  p.on("pageerror", e => errors.push(e.message));
  p.on("request", r => { if (!r.url().startsWith(base) && !/^(data|blob):/.test(r.url())) off.push(r.url()); });
  await p.goto(base + "packet.html"); await p.waitForTimeout(1000);
  await p.evaluate(() => { const orig = window.choosePages; window.choosePages = (pages, r) => { window.__cgPreview = pages.map(x => ({ n: x.n, title: x.title, kind: x.kind, week: x.week, more: x.more })); return orig(pages, r); }; });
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
/* one case: the resident, the kinds ticked, the size; resolves with the family story pages and the PDF */
async function run(tag, prof, kinds, size) {
  const { ctx, p } = await fresh();
  await chooseResident(p, prof);
  if (kinds) await only(p, kinds);
  const on = await p.$eval('.act[value="familystory"]', c => c.checked && !c.disabled);
  const out = await generate(p, size || "today", tag);
  await ctx.close();
  const fam = out.pages.filter(x => x.kind === "familystory");
  return Object.assign(out, { on, fam, sheets: fam.map(x => out.pdf[x.n + out.lead - 1]).filter(Boolean), staff: flat(out.pdf.slice(0, out.lead).map(x => x.text).join(" ")) });
}

try {
  /* ---- the page: the family's words, exactly ---- */
  for (const [stage, tier] of [["early", 1], ["middle", 2]]) {
    const tag = `${stage} with a story`;
    const r = await run(tag, person("res-check-lorraine-" + stage, tier, Object.assign(story(STORY), { people: [{ name: "June", relationship: { code: "sibling", label: "Sister" }, passedAway: false }] })), ["familystory", "talk", "lyric"]);
    ok(r.on, `${tag}: the box is on by default`);
    ok(r.fam.length === 1 && r.sheets.length === 1, `${tag}: one family story page (${r.pages.map(x => x.kind).join(", ")})`);
    const sh = r.sheets[0];
    if (sh) {
      const text = flat(sh.text);
      ok(text.includes(flat(STORY)), `${tag}: the family's words are printed exactly`);
      ok(/Tell me more about this\./.test(text) && text.indexOf("Tell me more about this.") > text.indexOf("warm kitchen"), `${tag}: "Tell me more about this." follows the story`);
      ok(/A Story from Your Family/.test(text) && sh.resident && /Lorraine/.test(sh.text), `${tag}: the resident's page, headed "A Story from Your Family", with the name`);
      ok(!/Written by the family|staff|Therapy:|Clinical Tip/i.test(sh.text), `${tag}: no staff text on the page`);
      ok(sh.util >= 0.6, `${tag}: at least 60% full (${Math.round(sh.util * 100)}%)`);
      ok(sh.min >= 18 - 0.01 && sh.minBody >= 18 - 0.01, `${tag}: no type under 18 pt (${sh.min}, ${sh.minBody})`);
    }
    ok(r.staff.includes(NOTE), `${tag}: the staff note is on the Staff Companion Sheet`);
    ok(r.lead >= 1 && r.lead <= 2 && !r.pdf.some(x => /\(continued\)/i.test(x.text)), `${tag}: the staff sheet is at most two pages and nothing is "(continued)"`);
  }

  /* ---- no page ---- */
  const none = [
    ["no story on the profile", person("res-check-lorraine-none", 1, {})],
    ["a story under 40 characters", person("res-check-lorraine-short", 1, story(SHORT))],
    ["a story that touches the avoid list", person("res-check-lorraine-avoid", 1, story(AVOIDED), { other: "lighthouse" })],
    ["a story that names someone who has passed away", person("res-check-lorraine-passed", 1, Object.assign(story(PASSED), { people: [{ name: "Harold", relationship: { code: "spouse", label: "Husband" }, passedAway: true }] }))]
  ];
  for (const [tag, prof] of none) {
    const r = await run(tag, prof, ["familystory", "talk", "lyric"]);
    ok(r.pages.length >= 1 && !r.fam.length, `${tag}: no family story page (${r.pages.map(x => x.kind).join(", ")})`);
    const words = flat(prof.tier3_deep.familyStory ? prof.tier3_deep.familyStory.text : "").slice(0, 30);
    ok(!words || !r.pdf.some(x => flat(x.text).includes(words)), `${tag}: the story is nowhere in the PDF`);
    ok(!r.staff.includes(NOTE), `${tag}: no staff note for it`);
  }

  /* ---- the lists the page is held to are the short reads' own (scripts/check-reading-stories.mjs), word for word ---- */
  {
    const reads = fs.readFileSync(path.join(ROOT, "scripts", "check-reading-stories.mjs"), "utf8"), pk = fs.readFileSync(path.join(ROOT, "packet.html"), "utf8");
    for (const [a, b] of [["LOSS", "STORY_LOSS"], ["ILLNESS", "STORY_ILLNESS"], ["WAR", "STORY_WAR"]]) {
      const x = (reads.match(new RegExp("const " + a + " = (/.*/i);")) || [])[1], y = (pk.match(new RegExp("const " + b + " = (/.*/i);")) || [])[1];
      ok(x && y && x === y, `packet.html ${b} is check-reading-stories.mjs ${a}, word for word`);
    }
  }

  /* ---- kept off the resident's page: a death, an illness, the army when military is not welcome, the dignity filter ---- */
  const LABEL = "From the family (not printed for the resident):";
  const held = [
    ["a story that tells of a death", DEATH, person("res-check-lorraine-died", 1, Object.assign(story(DEATH), { people: [{ name: "Robert", relationship: { code: "spouse", label: "Husband" }, passedAway: false }] }))],
    ["a story about an illness", ILL, person("res-check-lorraine-ill", 2, story(ILL))],
    ["a story about the army, military not marked welcome", ARMY, person("res-check-lorraine-army", 1, story(ARMY))],
    ["a story about the Marines, military not marked welcome", MARINES, person("res-check-lorraine-marines", 1, story(MARINES))],
    ["a story the dignity filter objects to", BABYISH, person("res-check-lorraine-sweetie", 1, story(BABYISH))]
  ];
  for (const [tag, text, prof] of held) {
    const r = await run(tag, prof, ["familystory", "talk", "lyric"]);
    ok(r.pages.length >= 1 && !r.fam.length, `${tag}: no family story page (${r.pages.map(x => x.kind).join(", ")})`);
    const words = flat(text).slice(0, 30);
    ok(!r.pdf.slice(r.lead).some(x => flat(x.text).includes(words)), `${tag}: the story is on no resident page`);
    ok(r.staff.includes(LABEL + " " + flat(text)), `${tag}: the Staff Companion Sheet lists it as "${LABEL} ...", in the family's words`);
    ok(r.lead >= 1 && r.lead <= 2 && !r.staff.includes(NOTE), `${tag}: the sheet stays at most two pages (${r.lead}) and has no read-aloud note for a page that is not there`);
  }
  {
    const tag = "the Marines story when military is a welcome topic";
    const prof = person("res-check-lorraine-marines-ok", 1, story(MARINES));
    prof.tier2_enrichment.military = { branch: { code: "marines", label: "Marines" }, talkingAboutIt: { code: "welcome", label: "Welcome" } };
    const r = await run(tag, prof, ["familystory", "talk", "lyric"]);
    ok(r.fam.length === 1 && r.sheets[0] && flat(r.sheets[0].text).includes(flat(MARINES)), `${tag}: the page prints it (${r.pages.map(x => x.kind).join(", ")})`);
    ok(!r.staff.includes(LABEL), `${tag}: and does not list it as kept off the page`);
  }

  /* ---- late: the sentences that fit, the rest on the Staff Companion Sheet ---- */
  {
    /* the page's own splitter (packet.html storySentences), on its own: a title, a short form or an initial ends no sentence */
    const { ctx, p } = await fresh();
    const split = await p.evaluate(() => typeof storySentences === "function" ? [
      storySentences("Mom worked for Dr. Harris in St. Paul for thirty years. She loved it."),
      storySentences("Mrs. J. Olson came by at 5 a.m. on Fridays, and Mr. Olson came too! She brought rolls."),
      storySentences("They lived on Mt. Vernon Ave. near the river. Every spring it rose.")] : null);
    await ctx.close();
    ok(split && split[0].length === 2 && split[0][0] === "Mom worked for Dr. Harris in St. Paul for thirty years.", `storySentences keeps "Dr. Harris in St. Paul" in one sentence (${JSON.stringify(split && split[0])})`);
    ok(split && split[1].length === 2 && split[1][0].startsWith("Mrs. J. Olson came by at 5 a.m. on Fridays"), `storySentences keeps "Mrs. J. Olson" and "a.m." whole (${JSON.stringify(split && split[1])})`);
    ok(split && split[2].length === 2, `storySentences keeps "Mt. Vernon Ave." whole (${JSON.stringify(split && split[2])})`);
  }
  {
    const tag = "late, a long story with Dr., St. and an initial";
    const r = await run(tag, person("res-check-lorraine-abbr", 3, story(ABBR)), ["familystory", "sensorycards", "tracing"]);
    const sh = r.sheets[0];
    ok(r.fam.length === 1 && sh, `${tag}: one family story page`);
    if (sh) {
      const text = flat(sh.text), all = sentences(ABBR);
      ok(all[0].startsWith("Mom worked for Dr. Harris in St. Paul") && all.some(x => x.startsWith("Mrs. J. Olson")), `control: the reader's sentences keep "Dr. Harris", "St. Paul" and "Mrs. J. Olson" whole (${all.slice(0, 3).join(" | ")})`);
      ok(text.includes(all[0]), `${tag}: the first sentence prints whole, "Dr. Harris in St. Paul" and all`);
      let k = 0; while (k < all.length && text.includes(all[k])) k++;
      ok(all.slice(k).every(x => !text.includes(x)), `${tag}: the page ends after a whole sentence (${k} of ${all.length})`);
      ok(!/\b(Dr|St|Mrs|J)\.\s*Tell me more/.test(text), `${tag}: the page never stops at "Dr." or "St."`);
      ok(k === all.length || r.staff.includes(all[k]), `${tag}: the rest starts on the Staff Companion Sheet with a whole sentence`);
      ok(!/after the page: (Harris|Paul|J\. Olson|Olson)\b/.test(r.staff), `${tag}: the rest on the staff sheet never starts in the middle of a sentence`);
    }
  }
  {
    const tag = "late, a long story";
    const r = await run(tag, person("res-check-lorraine-late", 3, story(LONG)), ["familystory", "sensorycards", "tracing"]);
    ok(r.fam.length === 1 && r.sheets.length === 1, `${tag}: one family story page (${r.pages.map(x => x.kind).join(", ")})`);
    const sh = r.sheets[0];
    if (sh) {
      const text = flat(sh.text), all = sentences(LONG);
      let k = 0; while (k < all.length && text.includes(all[k])) k++;
      ok(k >= 1 && k < all.length, `${tag}: the page keeps the first ${k} of ${all.length} sentences`);
      ok(all.slice(k).every(x => !text.includes(x)), `${tag}: no later sentence is on the page, so the order holds`);
      const pos = all.slice(0, k).map(x => text.indexOf(x));
      ok(pos.every((x, i) => !i || x > pos[i - 1]), `${tag}: the kept sentences print in the family's order`);
      ok(r.staff.includes(all[k]) && r.staff.includes(all[Math.min(k + 1, all.length - 1)]), `${tag}: the rest of the story is on the Staff Companion Sheet, in the family's words`);
      ok(/Tell me more about this\./.test(text), `${tag}: "Tell me more about this." is on the page`);
      ok(sh.minBody >= 24 - 0.01 && sh.min >= 24 - 0.01, `${tag}: no type under the late floor of 24 pt (${sh.min}, ${sh.minBody})`);
      ok(sh.util >= 0.6, `${tag}: at least 60% full (${Math.round(sh.util * 100)}%)`);
      ok(/MADE FOR:/.test(sh.text) && !/Written by the family|staff/i.test(sh.text), `${tag}: the resident's page, with no staff text`);
    }
    ok(r.staff.includes(NOTE), `${tag}: the staff note is on the Staff Companion Sheet`);
    ok(r.lead >= 1 && r.lead <= 2, `${tag}: the Staff Companion Sheet is ${r.lead} page(s)`);
    ok(!r.pdf.some(x => /\(continued\)/i.test(x.text)), `${tag}: no "(continued)" page`);
  }
  {
    const tag = "late Week from the late set";
    const r = await run(tag, person("res-check-lorraine-lateweek", 3, story(STORY)), null, "week");
    ok(r.on, `${tag}: a late profile ticks the family story with the late set`);
    ok(r.fam.length === 1, `${tag}: the story is in the Week once (${r.pages.map(x => x.kind).join(", ")})`);
    ok(r.pages.length >= 4 && r.pages.length <= 6, `${tag}: still 4 to 6 activity pages (${r.pages.length})`);
    if (r.sheets[0]) ok(flat(r.sheets[0].text).includes(flat(STORY)), `${tag}: a short story prints whole at the late type`);
    ok(r.lead >= 1 && r.lead <= 2 && r.staff.includes(NOTE), `${tag}: the staff note is on a Staff Companion Sheet of at most two pages`);
  }
  ok(!errors.length, "no script errors" + (errors.length ? ": " + errors.slice(0, 3).join("; ") : ""));
  ok(!off.length, "nothing is requested off the computer" + (off.length ? ": " + off.slice(0, 3).join(" ") : ""));
} finally { await browser.close(); srv.close(); if (!process.env.CG_KEEP_PDF) try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) { /* a temporary folder */ } else console.log("PDFs kept in " + TMP); }

console.log(problems.length ? `family story check FAILED: ${problems.length} problem(s), ${passed} passed\n  - ` + problems.join("\n  - ")
  : `family story check passed: ${passed} checks in a real browser, PDFs read back (the family's words exactly, then "Tell me more about this."; the page 60% full at the floor, no staff text on it, the staff note on the Staff Companion Sheet; no page with no story, a story under 40 characters, an avoided word or a passed-away name; a death, an illness, the army or Marines when military is not welcome and a dignity objection kept off the page and listed for staff, the loss, illness and war lists the short reads' own; sentences never cut at "Dr." or "St."; at late the first sentences that fit, in order, with the rest on the staff sheet; once in a late Week)`);
process.exit(problems.length ? 1 : 0);
