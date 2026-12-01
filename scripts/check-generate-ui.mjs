#!/usr/bin/env node
/* =====================================================================
   The packet tool's one engine (packet.html), in a real browser, with every PDF read back with PyMuPDF (the owner's decisions of
   November 23, 2026: profile-first, a warning for a thin profile, one Generate with a size, a print preview with page ticks).
     first      the tool opens on "Choose a resident"; the settings and Generate stay hidden until one is chosen; Instant Soothe is there
     empty      an empty roster says so and opens "Add a new resident" (first name, year of birth, stage), saved in this browser
     thin       a profile under three facts asks three questions (work, hometown, one joy); the answers are saved to the profile and
                reach the form, and a rich profile is never asked
     sizes      Today is 1 to 3 activity pages and no cover; Week is a cover and 5 to 7 (4 to 6 at the late stage, the owner's decision
                of November 30, 2026); Month is four weeks marked Week 1 to Week 4, at the early, middle and late stage
     no repeat  with only four list kinds ticked, an early and a middle Week and each week of a middle Month come round to the same
                kinds, and no two pages of one kind in a week share a line (the late stage's guard holds at every stage, November 30, 2026)
     preview    every activity page is shown as it will print, with a tick; the pages left unticked are not in the PDF, the page numbers
                count what is there, and the Staff Companion Sheet is page 1
     shell      a resident's own page carries only the name in its header: no date, no "Page X of Y", no non-medical line; the staff
                sheet, the cover and the answer key keep all three (owner's decision, November 24, 2026)
     packets    one Generate of any size is one packet; closing the preview saves and spends nothing; the staff guide spends nothing
     record     each Generate for a saved resident adds the packet to their tracking record (cognicopia_track_<id>, sealed: never in
                plain localStorage), the staff guide adds none, and a packet for someone with no saved profile records nothing
     a file     "Open a saved resident" over a chosen resident: the file's packet borrows none of the chosen resident's family story,
                and writes nothing into their tracking record; choosing them again gives the form back to their profile
     staff      the Care Partner Approach invites ("Invite, never test") and never says "Do not ask questions"; the avoid paragraph says
                "(from the profile)", never who asked; "Take this sheet ... out" names only the staff pages the PDF holds (a Today packet
                has no notes page; the answer key only when there is one)
     gone       Quick-Print, the Profile Packet Builder, Today's Packet, the Pocket Card buttons and the agent preview are not on the page
     look       52 px controls and words at 7:1 or better in the chooser, the questions and the preview, by day and in Night Shift, on a
                laptop and a phone, nothing scrolling sideways, nothing requested off the computer, no script errors
   Needs Playwright and PyMuPDF for python3 (exit 2 when Playwright is missing). Run: node scripts/check-generate-ui.mjs
   ===================================================================== */
import fs from "fs";
import os from "os";
import path from "path";
import { spawnSync } from "child_process";
import { loadPlaywright, serve, agreed } from "./lib/browser.mjs";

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
if (probe.status !== 0) { console.log("generate check skipped: PyMuPDF is not installed for python3 (pip install pymupdf)"); process.exit(2); }

const { chromium } = loadPlaywright();
const { srv, base } = await serve();
const browser = await chromium.launch();
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "cg-generate-"));
const problems = [], errors = [], off = []; let passed = 0;
const ok = (c, m) => { if (c) passed++; else problems.push(m); };

/* made-up residents only (CLAUDE.md): one with a full life story, one with almost nothing */
const RICH = { schema: "cognicopia.residentProfile", version: 2, id: "res-check-rich", createdAt: "2026-11-01T10:00:00Z",
  tier1_core: { preferredName: "Harriet", cognitiveTier: 1, occupation: { code: "teacher", label: "Teacher" }, topHobbies: [{ code: "gardening", label: "Gardening" }, { code: "baking", label: "Baking" }],
    printNeeds: {}, topicsToAvoid: { topics: [], eras: [], people: "", places: "", other: "" }, difficulty: { level: 4, label: "Some challenge" } },
  tier2_enrichment: { birthYear: 1941, hometown: { place: "Stillwater, Minnesota" }, music: { genres: [], artists: ["Patsy Cline"], favoriteSong: "" }, tvMoviesSports: {}, activityPreferences: [] },
  tier3_deep: { people: [{ name: "Walter", relationship: { code: "spouse", label: "Husband" } }, { name: "Biscuit", relationship: { code: "pet-dog", label: "Dog" }, isPet: true }] } };

const measure = (p, sel) => p.evaluate(sel => {
  const lum = c => { const m = c.match(/[\d.]+/g).slice(0, 3).map(Number).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * m[0] + .7152 * m[1] + .0722 * m[2]; };
  const bgOf = el => { for (let e = el; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor, m = c.match(/[\d.]+/g); if (m && (m.length < 4 || +m[3] > .5)) return c; const bi = getComputedStyle(e).backgroundImage; if (bi && bi !== "none" && /gradient/.test(bi)) { const g = bi.match(/rgba?\([^)]+\)/); if (g) return g[0]; } } return "rgb(255,255,255)"; };
  const low = [], small = [];
  document.querySelectorAll(sel).forEach(box => {
    if (!box.getBoundingClientRect().width) return;
    [box, ...box.querySelectorAll("*")].forEach(el => {
      if (el.closest("svg")) return;
      if ([...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && el.getBoundingClientRect().width) {
        const a = lum(getComputedStyle(el).color), b = lum(bgOf(el)), r = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
        if (r < 7) low.push(r.toFixed(1) + " " + el.textContent.trim().slice(0, 24));
      }
      if (el.matches("input:not([type=checkbox]):not([type=radio]), button, select, summary") && el.getBoundingClientRect().width) { const r = el.getBoundingClientRect(); if (r.height < 52) small.push(Math.round(r.height) + " " + (el.id || el.textContent.trim().slice(0, 20))); }
      if (el.matches("label.gp-tick, label.pf-radio")) { const r = el.getBoundingClientRect(); if (r.width && r.height && r.height < 52) small.push(Math.round(r.height) + " " + el.textContent.trim().slice(0, 20)); }
    });
  });
  return { low, small, side: document.documentElement.scrollWidth <= innerWidth + 1 };
}, sel);

async function page(ctx) {
  const p = await ctx.newPage();
  p.on("pageerror", e => errors.push(e.message));
  p.on("request", r => { if (!r.url().startsWith(base) && !/^(data|blob):/.test(r.url())) off.push(r.url()); });
  await p.goto(base + "packet.html"); await p.waitForTimeout(1500);
  return p;
}
const shown = (p, sel) => p.evaluate(s => { const e = document.querySelector(s); return !!(e && e.offsetParent !== null); }, sel);
async function context(w, h, seed, night) {
  const ctx = await agreed(await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: "block", acceptDownloads: true }));
  await ctx.addInitScript(([list, on]) => { try { if (on) localStorage.setItem("cognicopia_night_shift", "1"); } catch (e) { /* ignore */ } window.__cgSeed = list; }, [seed || [], !!night]);
  return ctx;
}
/* a saved resident goes into the page's own sealed store, as Resident Profiles saves one */
const seedResident = (p, prof) => p.evaluate(async pr => { await CG_STORE_READY; CG_LS.setItem("cognicopia_resident_" + pr.id, JSON.stringify(pr)); window.loadSavedProfilesList(); }, prof);
async function generate(p, size, untick) {
  await p.selectOption("#size", size);
  const used0 = await p.evaluate(() => runsUsed());
  await p.click("#go");
  await p.waitForSelector("#genPreview[open]", { timeout: 90000 });
  const thumbs = await p.$$eval("#gpGrid .gp-page", els => els.map(li => ({ title: li.querySelector(".gp-tick span").textContent, marks: li.querySelectorAll("svg *").length, n: +li.querySelector("input").value })));
  const boxes = await p.$$("#gpGrid input[type=checkbox]");
  const dropped = [];
  for (let i = 0; i < untick && i < boxes.length - 1; i++) { const b = boxes[boxes.length - 1 - i]; dropped.push(thumbs[boxes.length - 1 - i].title.replace(/^\d+\.\s*/, "").replace(/\s·\sWeek \d$/, "")); await b.uncheck(); }
  const [dl] = await Promise.all([p.waitForEvent("download", { timeout: 120000 }), p.click("#gpDownload")]);
  const f = path.join(TMP, size + "-" + Date.now() + ".pdf"); await dl.saveAs(f); await p.waitForTimeout(400);
  return { thumbs, dropped, pdf: readPdf(f) || [], spent: (await p.evaluate(() => runsUsed())) - used0, name: dl.suggestedFilename() };
}
/* the resident's tracking record after the last Generate has been noted in it (window.CognicopiaPacketRecorded), read from the sealed store */
const trackOf = (p, id) => p.evaluate(async id => {
  try { await window.CognicopiaPacketRecorded; } catch (e) { /* the record says what happened */ }
  const S = window.CogniSecureStore, name = "cognicopia_track_" + id, raw = S.storage.getItem(name);
  return { track: raw ? JSON.parse(raw) : null, today: CogniTracker.dayOf(new Date()), sealed: S.isSealed(name), state: S.status().state,
    plain: Object.keys(localStorage).filter(k => k.indexOf("cognicopia_track_") === 0) };
}, id);
const STAFF = /staff companion|for staff/i;
/* the cover says "Your Personalized Activity Packet"; every activity page carries the resident's name banner ("PREPARED ESPECIALLY FOR:", "MADE FOR:" at the late stage) */
const COVER = /Your Personalized Activity Packet/, BANNER = /(PREPARED ESPECIALLY FOR|MADE FOR):/;
/* the shell's header date ("Monday, November 30, 2026") and the non-medical line */
const LONG_DATE = /(Sunday|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday), (January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}, \d{4}/;
const LEGAL = /Not Medical Advice/;
/* the Companion Sheet's line on what to take out before the packet is handed over, and the staff pages the PDF really holds */
const takeOut = pdf => (pdf.filter(x => STAFF.test(x)).join(" ").replace(/\s+/g, " ").match(/Take this sheet[^.]*? out before you hand the packet over\./) || [""])[0];
const staffHas = pdf => ({ key: pdf.some(x => /Answer Key/.test(x)), notes: pdf.some(x => /Engagement Notes/.test(x)), support: pdf.some(x => /Activity Support Cards/.test(x)) });

try {
  /* ---- the first screen, empty roster, the look ---- */
  for (const [w, h, night] of [[1366, 900, false], [390, 844, false], [1366, 900, true], [390, 844, true]]) {
    const tag = `${w} px${night ? ", Night Shift" : ""}`;
    const ctx = await context(w, h, [], night); const p = await page(ctx);
    if (night) { await p.evaluate(() => { document.documentElement.classList.add("cg-night-shift"); document.body.classList.add("cg-night-shift"); }); await p.evaluate(() => Promise.all(document.getAnimations().map(a => a.finished.catch(() => {})))); await p.waitForTimeout(200); }
    ok(await shown(p, "#pfChooser"), `${tag}: the tool opens on Choose a resident`);
    ok(!(await shown(p, "#go")) && !(await shown(p, "#first")), `${tag}: the settings and Generate stay hidden until a resident is chosen`);
    ok(await shown(p, "#arbSoothe"), `${tag}: Instant Soothe is there before any choice`);
    ok(!(await shown(p, "#pfCurrent")), `${tag}: "Making packets for" is not shown before a resident is chosen`);
    ok(await shown(p, "#pfEmpty") && await p.evaluate(() => document.getElementById("pfAdd").open), `${tag}: an empty roster says so and opens Add a new resident`);
    let m = await measure(p, "#pfChooser");
    ok(!m.low.length, `${tag}: the chooser reads at 7:1 or better` + (m.low.length ? ": " + m.low.slice(0, 3).join("; ") : ""));
    ok(!m.small.length, `${tag}: the chooser's controls are at least 52 px` + (m.small.length ? ": " + m.small.join("; ") : ""));
    ok(m.side, `${tag}: nothing scrolls sideways`);
    /* add a resident with almost nothing: the thin-profile questions */
    await p.fill("#pfFirst", "Mabel"); await p.fill("#pfBorn", "1936"); await p.check('input[name="pfStage"][value="middle"]');
    await p.click("#pfSave"); await p.waitForTimeout(700);
    ok(await shown(p, "#go") && (await p.inputValue("#first")) === "Mabel" && (await p.inputValue("#born")) === "1936", `${tag}: a new resident is saved, chosen, and fills the form`);
    ok(await shown(p, "#pfThin"), `${tag}: a profile under three facts asks the three questions`);
    m = await measure(p, "#pfChooser");
    ok(!m.low.length && !m.small.length, `${tag}: the questions read at 7:1 with 52 px controls` + (m.low.length || m.small.length ? ": " + m.low.concat(m.small).slice(0, 3).join("; ") : ""));
    if (!night && w > 400) {
      await p.fill("#pfWork", "schoolteacher"); await p.fill("#pfTown", "Red Wing, Minnesota"); await p.fill("#pfJoy", "gardening");
      await p.click("#pfThinSave"); await p.waitForTimeout(600);
      const saved = await p.evaluate(() => JSON.parse(CG_LS.getItem("cognicopia_resident_" + window.activeResident.id)));
      ok(!(await shown(p, "#pfThin")), `${tag}: three answers saved: the questions go away`);
      ok(saved.tier1_core.occupation.label === "schoolteacher" && saved.tier2_enrichment.hometown.place === "Red Wing, Minnesota" && saved.tier1_core.topHobbies.some(x => x.label === "gardening"), `${tag}: the answers are saved to the profile`);
      ok((await p.inputValue("#job")) === "schoolteacher" && (await p.inputValue("#town")) === "Red Wing" && /gardening/.test(await p.inputValue("#hobbies")), `${tag}: and reach the form`);
      /* the preview's look */
      await p.selectOption("#size", "today"); await p.click("#go"); await p.waitForSelector("#genPreview[open]", { timeout: 90000 });
      m = await measure(p, "#genPreview");
      ok(!m.low.length && !m.small.length, `${tag}: the preview reads at 7:1 with 52 px controls` + (m.low.length || m.small.length ? ": " + m.low.concat(m.small).slice(0, 3).join("; ") : ""));
      const used = await p.evaluate(() => runsUsed());
      await p.click("#gpBack"); await p.waitForTimeout(400);
      ok(!(await p.evaluate(() => document.getElementById("genPreview").open)) && (await p.evaluate(() => runsUsed())) === used, `${tag}: Back to the settings closes the preview, saves nothing and spends nothing`);
      for (const gone of ["guestPresetToggle", "profilePacket", "qpbGenerate", "pcgCard", "pcgPrint", "arbPocketCard", "qpbPocketCard", "pcgPocketCard", "previewPacketBtn", "goQuick", "joy"])
        ok(!(await p.$("#" + gone)), `removed: #${gone}`);
    }
    if (!night && w < 400) {
      await p.selectOption("#size", "today"); await p.click("#go"); await p.waitForSelector("#genPreview[open]", { timeout: 90000 });
      m = await measure(p, "#genPreview");
      ok(!m.low.length && !m.small.length && m.side, `${tag}: the preview fits a phone at 7:1 with 52 px controls` + (m.low.length || m.small.length ? ": " + m.low.concat(m.small).slice(0, 3).join("; ") : ""));
      await p.click("#gpBack");
    }
    await ctx.close();
  }

  /* ---- a rich profile is never asked; the three sizes at three stages, read back ---- */
  for (const stage of ["early", "middle", "late"]) {
    const ctx = await context(1366, 900); const p = await page(ctx);
    const prof = JSON.parse(JSON.stringify(RICH)); prof.id += "-" + stage; prof.tier1_core.cognitiveTier = stage === "late" ? 3 : stage === "middle" ? 2 : 1;
    await seedResident(p, prof);
    await p.click(`#pfList button[data-resident="${prof.id}"]`); await p.waitForTimeout(700);
    ok(!(await shown(p, "#pfThin")), `${stage}: a profile with a full life story is not asked the three questions`);
    ok(await p.$eval(`input[name="stage"][value="${stage}"]`, e => e.checked), `${stage}: the profile sets the stage`);
    const t = await generate(p, "today", 0);
    ok(t.thumbs.length >= 1 && t.thumbs.length <= 3, `${stage}: Today shows 1 to 3 pages to choose from (${t.thumbs.length})`);
    ok(t.thumbs.every(x => x.marks > 3), `${stage}: every page in the preview has its picture (${t.thumbs.map(x => x.marks).join(", ")})`);
    ok(t.spent === 1, `${stage}: Today is one packet (${t.spent})`);
    ok(STAFF.test(t.pdf[0] || ""), `${stage}: the Staff Companion Sheet is page 1 of the Today PDF`);
    ok(!t.pdf.some(x => COVER.test(x)), `${stage}: a Today packet has no cover`);
    ok(/_Activities_Today_/.test(t.name), `${stage}: the file says Today (${t.name})`);
    /* the Companion Sheet names only the staff pages the packet has: a Today packet has no notes page (and an answer key only when a page has answers) */
    { const s = takeOut(t.pdf), has = staffHas(t.pdf);
      ok(s && !/notes/.test(s) && /answer key/.test(s) === has.key && /support cards/.test(s) === has.support, `${stage}: Today's Companion Sheet names only the staff pages it has (${has.key ? "an answer key" : "no answer key"}, no notes page): "${s}"`); }
    /* the packet goes into the chosen resident's tracking record (the Facility Portal's wing dashboard shows the last one), and that
       record is sealed: no cognicopia_track_ name in plain localStorage (the owner's decision of November 30, 2026) */
    const rec = await trackOf(p, prof.id);
    ok(rec.track && rec.track.packets.some(x => x.day === rec.today && x.names.length >= 1), `${stage}: after Generate the resident's tracking record has today's packet (${rec.track ? JSON.stringify(rec.track.packets.slice(-1)) : "no record"})`);
    ok(rec.sealed && rec.state === "open" && !rec.plain.length, `${stage}: the tracking record is sealed, not in plain localStorage (${rec.state}; plain: ${rec.plain.join(", ") || "none"})`);
    const wk = await generate(p, "week", 2);
    /* the owner's decision of November 30, 2026: a late Week is 4 to 6 pages from the late set (scripts/check-late-set-ui.mjs proves the set) */
    const [wMin, wMax] = stage === "late" ? [4, 6] : [5, 7];
    ok(wk.thumbs.length >= wMin && wk.thumbs.length <= wMax, `${stage}: Week shows ${wMin} to ${wMax} activity pages (${wk.thumbs.length}: ${wk.thumbs.map(x => x.title).join(" / ")})`);
    ok(wk.spent === 1, `${stage}: Week is one packet (${wk.spent})`);
    ok(wk.pdf.some(x => COVER.test(x)), `${stage}: a Week packet has its cover`);
    ok(STAFF.test(wk.pdf[0] || ""), `${stage}: the Staff Companion Sheet is page 1 of the Week PDF`);
    { const s = takeOut(wk.pdf), has = staffHas(wk.pdf);
      ok(s && /answer key/.test(s) === has.key && /notes page/.test(s) === has.notes && /support cards/.test(s) === has.support, `${stage}: the Week's Companion Sheet names the staff pages it has (${JSON.stringify(has)}): "${s}"`); }
    /* a tip never contradicts its page (cognicopia-clinical-dignity): the pages invite talk, so the sheet never says "Do not ask questions" */
    const approach = wk.pdf.filter(x => STAFF.test(x)).join(" ").replace(/\s+/g, " ");
    ok(/Invite, never test: there are no wrong answers, and no answer at all is fine\. Sit beside them/.test(approach) && !/Do not ask questions|test memory/i.test(approach), `${stage}: the Care Partner Approach invites and never forbids the pages' own questions`);
    /* the owner's decision (November 24, 2026): a resident's own page carries only the name (and the wing or week) in its header: no date,
       no "Page X of Y" and no non-medical line; the staff pages, the cover and the answer key keep all three, counted over the whole file */
    const kept = wk.thumbs.length - wk.dropped.length;
    const resident = wk.pdf.filter(x => BANNER.test(x) && !COVER.test(x)), staffPages = wk.pdf.filter(x => !(BANNER.test(x) && !COVER.test(x)));
    ok(new RegExp("Page 1 of " + wk.pdf.length + "\\b").test(wk.pdf[0] || "") && LONG_DATE.test(wk.pdf[0] || "") && LEGAL.test(wk.pdf[0] || ""), `${stage}: the Staff Companion Sheet says Page 1 of ${wk.pdf.length} (the real count after two were left out), the date and the non-medical line`);
    ok(staffPages.length >= 2 && staffPages.every(x => new RegExp("Page \\d+ of " + wk.pdf.length + "\\b").test(x) && LEGAL.test(x)), `${stage}: every staff page, the cover and the answer key say Page X of ${wk.pdf.length} and carry the non-medical line (${staffPages.length} pages)`);
    ok(resident.length > 0 && resident.every(x => !/Page \d+ of \d+/.test(x)), `${stage}: no resident page says Page X of Y`);
    ok(resident.every(x => !LONG_DATE.test(x)), `${stage}: no resident page carries the date` + (resident.filter(x => LONG_DATE.test(x)).map(x => ": " + x.match(LONG_DATE)[0]).slice(0, 1).join("")));
    ok(resident.every(x => !LEGAL.test(x)), `${stage}: no resident page carries the non-medical line`);
    ok(resident.every(x => /Harriet/.test(x)), `${stage}: every resident page still carries the resident's name`);
    ok(resident.length === kept, `${stage}: the two unticked pages are not in the PDF (${resident.length} activity pages, ${kept} kept)`);
    const mo = await generate(p, "month", 0);
    ok(mo.thumbs.length >= 4 * 5 - 4 && [1, 2, 3, 4].every(w => mo.thumbs.some(x => new RegExp("Week " + w + "$").test(x.title))), `${stage}: Month is four weeks marked Week 1 to Week 4 (${mo.thumbs.length} pages)`);
    ok(mo.spent === 1, `${stage}: a Month bundle is one packet (${mo.spent})`);
    ok([1, 2, 3, 4].every(w => mo.pdf.some(x => new RegExp("Week " + w).test(x))), `${stage}: the Month PDF's headers name Week 1 to Week 4`);
    ok(mo.pdf.filter(x => COVER.test(x)).length === 1 && STAFF.test(mo.pdf[0] || ""), `${stage}: one cover and the Staff Companion Sheet first`);
    /* the staff guide is a staff document: it never spends a packet */
    const u = await p.evaluate(() => runsUsed());
    const [sg] = await Promise.all([p.waitForEvent("download", { timeout: 60000 }), p.click("#staffOnlyBtn")]);
    await p.waitForTimeout(300);
    ok(/_StaffGuide_/.test(sg.suggestedFilename()) && (await p.evaluate(() => runsUsed())) === u, `${stage}: the staff guide spends no packet`);
    const recAll = await trackOf(p, prof.id);
    ok(recAll.track && recAll.track.packets.filter(x => x.day === recAll.today).length === 3, `${stage}: three Generates are three packets in the record, and the staff guide adds none (${recAll.track ? recAll.track.packets.length : 0})`);
    if (stage === "early") {
      /* a guest packet: the resident on the screen has no saved profile (it was deleted in another tab), so nothing is recorded */
      await p.evaluate(async id => { CG_LS.removeItem("cognicopia_resident_" + id); CG_LS.removeItem("cognicopia_track_" + id); await CogniSecureStore.flush(); }, prof.id);
      await generate(p, "today", 0);
      const guest = await trackOf(p, prof.id);
      ok(!guest.track && !guest.plain.length, `a guest packet with no saved profile records nothing (${guest.track ? "a record was written" : "none"})`);
    }
    await p.click("#pfChange"); await p.waitForTimeout(300);
    ok(await shown(p, "#pfList button") && !(await shown(p, "#go")) && !(await shown(p, "#pfCurrent")), `${stage}: Choose another resident goes back to the chooser, with no "Making packets for" left showing`);
    await ctx.close();
  }

  /* ---- no repeat inside a week, at the early and middle stage too (the late stage's guard, packetSteps, holds at every stage since
     November 30, 2026): only four kinds that print lists of lines are ticked, so a Week (and each week of a Month) comes round to the same
     kinds again, and no two pages of one kind in a week share a line: a song line or saying ("..."), a question to talk about ("?") or a
     "Name ..." prompt. Read back from the PDF; the preview says which page is which kind. ---- */
  for (const [stage, size] of [["early", "week"], ["middle", "week"], ["middle", "month"]]) {
    const ctx = await context(1366, 900); const p = await page(ctx);
    const prof = JSON.parse(JSON.stringify(RICH)); prof.id += "-rep-" + stage + size; prof.tier1_core.cognitiveTier = stage === "middle" ? 2 : 1;
    await seedResident(p, prof);
    await p.click(`#pfList button[data-resident="${prof.id}"]`); await p.waitForTimeout(700);
    await p.evaluate(() => { const orig = window.choosePages; window.choosePages = (pages, r) => { window.__cgPreview = pages.map(x => ({ n: x.n, kind: x.kind, title: x.title, week: x.week })); return orig(pages, r); }; });
    const KINDS = ["lyric", "sayings", "talk", "name"];
    await p.evaluate(k => document.querySelectorAll(".act").forEach(c => { c.checked = k.includes(c.value); c.dispatchEvent(new Event("change", { bubbles: true })); }), KINDS);
    const g = await generate(p, size, 0);
    const pages = await p.evaluate(() => window.__cgPreview || []);
    const resident = g.pdf.filter(x => BANNER.test(x) && !COVER.test(x));
    const tag = `${stage} ${size} (${KINDS.join(", ")} ticked)`;
    ok(pages.length && resident.length === pages.length, `${tag}: every activity page is in the PDF (${resident.length} for ${pages.length})`);
    const CONTENT = { lyric: t => /(\.\.\.|…)$/.test(t), sayings: t => /(\.\.\.|…)$/.test(t), talk: t => /\?$/.test(t), name: t => /^Name\b|\?$/.test(t) };
    const weeks = size === "month" ? [1, 2, 3, 4] : [0];
    let twiceKinds = 0;
    for (const w of weeks) {
      const wk = pages.map((x, i) => Object.assign({ text: resident[i] || "" }, x)).filter(x => (x.week || 0) === w);
      const byKind = {};
      wk.forEach(x => (byKind[x.kind] = byKind[x.kind] || []).push(x));
      const shared = [];
      for (const [kind, list] of Object.entries(byKind)) {
        if (list.length > 1) twiceKinds++;
        const seen = new Map();
        for (const x of list) {
          const lines = new Set(x.text.split("\n").map(t => t.replace(/\s+/g, " ").trim()).filter(t => t.length > 6 && t !== x.title && (CONTENT[kind] || (() => false))(t)));
          for (const l of lines) { if (seen.has(l) && seen.get(l) !== x.n) shared.push(`${kind} pages ${seen.get(l)} and ${x.n}: "${l}"`); else seen.set(l, x.n); }
        }
      }
      ok(!shared.length, `${tag}${w ? " week " + w : ""}: no two pages of one kind share a line (${shared.slice(0, 3).join("; ") || wk.map(x => x.kind).join(", ")})`);
      ok(wk.length >= 3, `${tag}${w ? " week " + w : ""}: the week still has its pages (${wk.length})`);
    }
    ok(twiceKinds > 0, `${tag}: control: a kind comes round twice in a week, so the case is real (${pages.map(x => x.kind).join(", ")})`);
    await ctx.close();
  }

  /* ---- "Open a saved resident" over a chosen one: the file's person never borrows the chosen resident's family story or record ----
     Harriet is chosen and her profile holds a family story; a saved file for Clement (made up, an older file with no family story box) is
     opened over her. Clement's packet holds no page of Harriet's family's story and writes nothing into Harriet's tracking record; choosing
     Harriet again gives the form back to her profile, and her own packet is recorded as before. */
  {
    const STORY = "Every Sunday the whole family drove out to the orchard on Miller Road and picked apples until the baskets were full. Harriet always found the reddest one first and polished it on her sleeve. On the way home everyone sang in the car, and the apple pie was ready by supper time.";
    const ctx = await context(1366, 900); const p = await page(ctx);
    const prof = JSON.parse(JSON.stringify(RICH)); prof.id += "-file"; prof.tier3_deep.familyStory = { text: STORY, by: "family", at: "2026-11-28" };
    await seedResident(p, prof);
    await p.click(`#pfList button[data-resident="${prof.id}"]`); await p.waitForTimeout(700);
    await p.evaluate(() => { const orig = window.choosePages; window.choosePages = (pages, r) => { window.__cgPreview = pages.map(x => ({ kind: x.kind, title: x.title })); return orig(pages, r); }; });
    const only = kinds => p.evaluate(k => document.querySelectorAll(".act").forEach(c => { c.checked = k.includes(c.value); c.dispatchEvent(new Event("change", { bubbles: true })); }), kinds);
    const words = STORY.slice(0, 40).replace(/\s+/g, " ");
    const flat = s => String(s || "").replace(/\s+/g, " ");
    /* Harriet's own packet first: the story page is made (so the case below can fail) */
    await only(["familystory", "talk", "lyric"]);
    const own = await generate(p, "today", 0);
    const ownKinds = await p.evaluate(() => (window.__cgPreview || []).map(x => x.kind));
    ok(ownKinds.includes("familystory") && own.pdf.some(x => flat(x).includes(words)), `a file over a chosen resident: Harriet's own packet has her family's story (${ownKinds.join(", ")})`);
    const rec0 = await trackOf(p, prof.id), n0 = rec0.track ? rec0.track.packets.length : 0;
    const file = { fields: { first: "Clement", born: "1938", town: "Ames", state: "Iowa", job: "Farmer", avoid: "thunderstorms" }, acts: { talk: true, lyric: true }, stage: "early" };
    await p.setInputFiles("#loadFile", { name: "Cognicopia_Clement.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(file)) });
    await p.waitForFunction(() => /^Opened/.test(document.getElementById("ioMsg").textContent), null, { timeout: 15000 });
    ok((await p.inputValue("#first")) === "Clement", "a file over a chosen resident: the file fills the form");
    ok(/Harriet.s family story, starred pages and record are not used/.test(await p.textContent("#ioMsg")), `a file over a chosen resident: the message says Harriet's profile is not used (${await p.textContent("#ioMsg")})`);
    ok(await p.$eval('.act[value="familystory"]', c => c.checked), "a file over a chosen resident: the family story box is still ticked (the old file has no such box), so the case is real");
    const theirs = await generate(p, "today", 0);
    const kinds = await p.evaluate(() => (window.__cgPreview || []).map(x => x.kind));
    ok(!kinds.includes("familystory"), `a file over a chosen resident: no family story page in Clement's packet (${kinds.join(", ")})`);
    ok(!theirs.pdf.some(x => flat(x).includes(words) || /orchard on Miller Road/.test(flat(x))), "a file over a chosen resident: Harriet's family's story is nowhere in Clement's PDF, not on the staff sheet either");
    ok(theirs.pdf.some(x => BANNER.test(x) && /Clement/.test(x)) && !theirs.pdf.some(x => /Harriet/.test(x)), "a file over a chosen resident: the pages are Clement's, and Harriet's name is on none of them");
    const rec1 = await trackOf(p, prof.id);
    ok((rec1.track ? rec1.track.packets.length : 0) === n0, `a file over a chosen resident: nothing is written into Harriet's tracking record (${n0} before, ${rec1.track ? rec1.track.packets.length : 0} after)`);
    ok(theirs.spent === 1, `a file over a chosen resident: Clement's packet is still one packet (${theirs.spent})`);
    /* the avoid paragraph says what the profile records, never who asked for it */
    const sheet = flat(theirs.pdf.filter(x => STAFF.test(x)).join(" "));
    ok(/Keep these off the page: thunderstorms \(from the profile\)\./.test(sheet) && !/has asked us/.test(sheet), `the Staff Companion Sheet lists the avoid topics "from the profile", with no claim about who asked (${(sheet.match(/Keep these off the page[^.]*\.[^.]*\./) || [""])[0]})`);
    /* choosing Harriet again: the form is hers, and her packet is recorded */
    await p.click("#pfChange"); await p.waitForTimeout(300);
    await p.click(`#pfList button[data-resident="${prof.id}"]`); await p.waitForTimeout(700);
    ok((await p.inputValue("#first")) === "Harriet", "a file over a chosen resident: choosing Harriet again fills the form from her profile");
    await only(["familystory", "talk", "lyric"]);
    await generate(p, "today", 0);
    const rec2 = await trackOf(p, prof.id);
    ok((rec2.track ? rec2.track.packets.length : 0) === n0 + 1, `a file over a chosen resident: Harriet's next packet is recorded again (${rec2.track ? rec2.track.packets.length : 0})`);
    await ctx.close();
  }
  ok(!errors.length, "no script errors" + (errors.length ? ": " + errors.slice(0, 3).join("; ") : ""));
  ok(!off.length, "nothing is requested off the computer" + (off.length ? ": " + off.slice(0, 3).join(" ") : ""));
} finally { await browser.close(); srv.close(); try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) { /* a temporary folder */ } }

console.log(problems.length ? `generate check FAILED: ${problems.length} problem(s), ${passed} passed\n  - ` + problems.join("\n  - ")
  : `generate check passed: ${passed} checks in a real browser, PDFs read back (the chooser first, a resident added in a minute, the three questions for a thin profile saved to it, Today 1 to 3 pages, Week 5 to 7 with a cover (4 to 6 at late), Month four weeks, the preview's ticks honored, resident pages with no date, page number or non-medical line and staff pages with all three, one packet per Generate and in the resident's sealed tracking record (none for a guest), nothing spent on Back or the staff guide, 52 px and 7:1 by day and in Night Shift, laptop and phone)`);
process.exit(problems.length ? 1 : 0);
