#!/usr/bin/env node
/* =====================================================================
   Paper Saver in the whole building's bundle (packet.html, "Month (All Residents)"; the owner's decision of November 30, 2026: two
   files), in a real browser, with both PDFs read back with PyMuPDF. Made-up residents only: two in East, two in West (one typed "west"),
   one with no wing.
     gate         unlicensed, the every-resident button opens the license window with the reason, not the bundle, and spends nothing;
                  with a 30-day pilot key it opens
     the tick     "Paper Saver" leaves the covers and the index out and keeps the Week packets in (their ticks are held while it is on)
     two files    Generate saves the residents' file at once and shows "Save the staff pages" (52 px), which saves the second; exactly
                  two downloads, ..._Resident_Pages.pdf and ..._Staff_Pages_by_Wing.pdf
     file 1       only residents' own pages: no "For Staff", "Answer Key", "Staff Only", "Facility Index" or cover; every page at least
                  60% full; each page's header names its resident and wing (never the room); in wing order, "No wing" last, and in a
                  wing by room
     file 2       a page for each wing ("Staff Pages: East", then West, then "No wing"), naming where each resident's pages are in
                  file 1; then for each resident exactly one Staff Companion Sheet (at most two pages, headed "For Staff") followed by
                  their one Answer Key when their pages have answers; no "(continued)" page in either file
     both         pure black on white (every word and line black, fills black or white)
     record       no free packet is spent, and every resident's packet is in their sealed tracking record
     unticked     the bundle is one file as before: the index first, a cover for each resident, their staff pages inside
     look         the dialog's words at 7:1 and its controls at 52 px, by day at 1366 x 768 and in Night Shift at 390 x 844, nothing
                  scrolling sideways; nothing requested off the computer; no script errors
   Needs Playwright and PyMuPDF for python3 (exit 2 when either is missing). Set SHOTS=<folder> to keep the screenshots.
   Run: node scripts/check-paper-saver-ui.mjs
   ===================================================================== */
import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import { spawnSync } from "child_process";
import { loadPlaywright, serve, ROOT, agreed, agreeToDialogs } from "./lib/browser.mjs";
import { issue } from "./issue-license.mjs";

const TOP = 64, BOTTOM = 706;      // the printable band between the header rule and the foot (ClinicalMatrix.SHELL)
const PY = `
import sys, json
try:
    import pymupdf as fitz
except Exception:
    import fitz
doc = fitz.open(sys.argv[1]); out = []
def black(c):
    return c is None or all(abs(v) < 0.01 for v in c)
def white(c):
    return c is None or all(abs(v - 1) < 0.01 for v in c)
for i, pg in enumerate(doc):
    text = pg.get_text()
    bottom = ${TOP}; head = []; impure = []
    for b in pg.get_text("dict")["blocks"]:
        for l in b.get("lines", []):
            for s in l["spans"]:
                if not s["text"].strip(): continue
                if s["bbox"][3] <= 54: head.append(s["text"])
                elif ${TOP} <= s["bbox"][3] <= ${BOTTOM} + 6: bottom = max(bottom, s["bbox"][3])
                if s["color"] != 0: impure.append("text " + hex(s["color"]) + " " + s["text"][:20])
    for d in pg.get_drawings():
        r = d["rect"]
        if r.y0 >= ${TOP} - 1 and r.y1 <= ${BOTTOM} + 6 and (r.width > 0.5 or r.height > 0.5): bottom = max(bottom, r.y1)
        if not black(d.get("color")): impure.append("line " + str(d.get("color")))
        f = d.get("fill")
        if not (black(f) or white(f)): impure.append("fill " + str(f))
    for im in pg.get_image_info():
        r = fitz.Rect(im["bbox"])
        if r.y1 <= ${BOTTOM} + 6: bottom = max(bottom, r.y1)
    out.append({"n": i + 1, "text": text, "head": " ".join(head), "util": round((bottom - ${TOP}) / (${BOTTOM} - ${TOP}), 3), "impure": impure[:3]})
print(json.dumps(out))
`;
const readPdf = f => { const r = spawnSync("python3", ["-I", "-c", PY, f], { encoding: "utf8", timeout: 120000, maxBuffer: 1 << 27 }); try { return JSON.parse(r.stdout); } catch (e) { return null; } };
const probe = spawnSync("python3", ["-I", "-c", "import fitz"], { encoding: "utf8" });
if (probe.status !== 0) { console.log("paper saver check skipped: PyMuPDF is not installed for python3 (pip install pymupdf)"); process.exit(2); }

const { chromium } = loadPlaywright();
const { srv, base } = await serve();
const browser = await chromium.launch();
const TMP = fs.mkdtempSync(path.join(os.tmpdir(), "cg-papersaver-"));
const SHOTS = process.env.SHOTS || "";
const problems = [], errors = [], off = []; let passed = 0;
const ok = (c, m) => { if (c) passed++; else problems.push(m); };

/* a key pair for the test, and the site's config with its public key (as check-license-ui.mjs does): a real 30-day pilot key */
const { privateKey, publicKey } = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" });
const pem = privateKey.export({ type: "pkcs8", format: "pem" }), jwk = publicKey.export({ format: "jwk" });
const hx = b => Buffer.from(b, "base64url").toString("hex").padStart(64, "0");
const CFG = fs.readFileSync(path.join(ROOT, "src/config/license.js"), "utf8").replace(/PUBLIC_KEYS: Object\.freeze\(\[[^\]]*\]\)/, `PUBLIC_KEYS: Object.freeze(["04${hx(jwk.x)}${hx(jwk.y)}"])`);
const PILOT = issue({ facility: "Paper Saver House", tier: "pilot_facility", until: "2099-01-01", id: "lic_paper_saver" }, pem).token;

/* made-up residents: the wing on the profile (tier1_core.wing) and the room (tier1_core.unitNumber) are two things */
const prof = (id, name, wing, room, tier, born, job, hobby, town) => ({ schema: "cognicopia.residentProfile", version: 2, id, createdAt: "2026-11-01T10:00:00Z", updatedAt: "2026-11-01T10:00:00Z",
  tier1_core: { preferredName: name, wing, unitNumber: room, cognitiveTier: tier, occupation: { code: job, label: job[0].toUpperCase() + job.slice(1) }, topHobbies: [{ code: hobby, label: hobby[0].toUpperCase() + hobby.slice(1) }],
    printNeeds: {}, topicsToAvoid: { topics: [], eras: [], people: "", places: "", other: "" }, difficulty: { level: 3, label: "Moderate" } },
  tier2_enrichment: { birthYear: born, hometown: { place: town }, music: { genres: [], artists: [], favoriteSong: "" }, tvMoviesSports: {}, activityPreferences: [] },
  tier3_deep: { notes: "", people: [{ name: "Walter", relationship: { code: "spouse", label: "Husband" } }] } });
const RESIDENTS = [
  prof("res-ps-agnes", "Agnes", "East", "12", 1, 1938, "teacher", "gardening", "Velva, North Dakota"),
  prof("res-ps-bernard", "Bernard", "East", "3", 2, 1935, "farmer", "fishing", "Minot, North Dakota"),
  prof("res-ps-clara", "Clara", "west", "7", 2, 1941, "nurse", "baking", "Fargo, North Dakota"),
  prof("res-ps-dexter", "Dexter", "West", "2", 3, 1933, "mechanic", "radio", "Bismarck, North Dakota"),
  prof("res-ps-eunice", "Eunice", "", "5", 1, 1944, "seamstress", "sewing", "Mandan, North Dakota")
];
/* the order Paper Saver prints them in: wing by wing ("No wing" last), and in a wing by room */
const ORDER = ["Bernard", "Agnes", "Dexter", "Clara", "Eunice"], WINGS = ["East", "West", "No wing"];
const WING_OF = { Agnes: "East", Bernard: "East", Clara: "West", Dexter: "West", Eunice: "No wing" };
const ROOM_OF = { Agnes: "12", Bernard: "3", Clara: "7", Dexter: "2", Eunice: "5" };

const measure = (p, sel) => p.evaluate(sel => {
  const lum = c => { const m = c.match(/[\d.]+/g).slice(0, 3).map(Number).map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }); return .2126 * m[0] + .7152 * m[1] + .0722 * m[2]; };
  const bgOf = el => { for (let e = el; e; e = e.parentElement) { const c = getComputedStyle(e).backgroundColor, m = c.match(/[\d.]+/g); if (m && (m.length < 4 || +m[3] > .5)) return c; } return "rgb(255,255,255)"; };
  const low = [], small = [];
  document.querySelectorAll(sel).forEach(box => {
    if (!box.getBoundingClientRect().width) return;
    [box, ...box.querySelectorAll("*")].forEach(el => {
      if (el.closest("svg") || el.closest("[hidden]")) return;
      if ([...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && el.getBoundingClientRect().width) {
        const a = lum(getComputedStyle(el).color), b = lum(bgOf(el)), r = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
        if (r < 7) low.push(r.toFixed(1) + " " + el.textContent.trim().slice(0, 24));
      }
      if (el.matches("button, select, input[type=text], input[type=file]") && el.getBoundingClientRect().width) { const r = el.getBoundingClientRect(); if (Math.min(r.height, r.width) < 52) small.push(Math.round(r.height) + " " + (el.id || el.textContent.trim().slice(0, 20))); }
      if (el.matches("label.arb-choice")) { const r = el.getBoundingClientRect(); if (r.height < 52) small.push(Math.round(r.height) + " " + el.textContent.trim().slice(0, 20)); }
    });
  });
  return { low, small, side: document.documentElement.scrollWidth <= innerWidth + 1 };
}, sel);

async function context(w, h, night) {
  const ctx = await agreed(await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: "block", acceptDownloads: true }));
  await agreeToDialogs(ctx);                                      // "Print for every resident?": yes
  await ctx.route("**/src/config/license.js", r => r.fulfill({ contentType: "text/javascript", body: CFG }));
  if (night) await ctx.addInitScript(() => { try { localStorage.setItem("cognicopia_night_shift", "1"); } catch (e) { /* ignore */ } });
  const p = await ctx.newPage();
  p.on("pageerror", e => errors.push(e.message));
  p.on("request", r => { if (!r.url().startsWith(base) && !/^(data|blob):/.test(r.url())) off.push(r.url()); });
  await p.goto(base + "packet.html"); await p.waitForTimeout(1200);
  await p.evaluate(async list => { await CG_STORE_READY; list.forEach(x => CG_LS.setItem("cognicopia_resident_" + x.id, JSON.stringify(x))); await CogniSecureStore.flush(); window.loadSavedProfilesList(); }, RESIDENTS);
  if (night) { await p.evaluate(() => { document.documentElement.classList.add("cg-night-shift"); document.body.classList.add("cg-night-shift"); }); await p.waitForTimeout(300); }
  return { ctx, p };
}
const shot = async (p, name) => { if (SHOTS) { fs.mkdirSync(SHOTS, { recursive: true }); await p.screenshot({ path: path.join(SHOTS, name + ".png") }); } };
const nameIn = (head, n) => new RegExp("\\b" + n + "\\b").test(head);

try {
  /* ---------- unlicensed: the license window, not the bundle; nothing spent ---------- */
  {
    const { ctx, p } = await context(1366, 768);
    const used = await p.evaluate(() => genCount());
    await p.click("#mbOpen"); await p.waitForTimeout(400);
    ok(await p.locator(".cgpromo-card").first().isVisible().catch(() => false) && /is for facilities/.test(await p.textContent(".cgpromo-note")) && !(await p.evaluate(() => document.getElementById("monthly-bundle-modal").open)),
      "unlicensed: the every-resident button opens the license window with the reason, not the bundle");
    ok((await p.evaluate(() => genCount())) === used, "unlicensed: no free packet is spent");
    await ctx.close();
  }

  /* ---------- licensed (a 30-day pilot key): Paper Saver, two files ---------- */
  const { ctx, p } = await context(1366, 768);
  await p.evaluate(k => CognicopiaLicense.activateKey(k), PILOT); await p.waitForTimeout(300);
  /* the wing is the profile's wing (tier1_core.wing), the room is the room: the packet tool once put the room in the wing */
  const wr = await p.evaluate(() => { const r = window.requestFromProfile(JSON.parse(CG_LS.getItem("cognicopia_resident_res-ps-agnes"))); return [r.wing, r.room]; });
  ok(wr[0] === "East" && wr[1] === "12", `a packet for a saved resident reads the wing from the profile and the room apart (${wr.join(" / ")})`);
  await p.click('#pfList button[data-resident="res-ps-agnes"]'); await p.waitForTimeout(500);
  ok((await p.inputValue("#wing")) === "East", `choosing the resident fills the form's wing with their wing, not their room (${await p.inputValue("#wing")})`);
  const used0 = await p.evaluate(() => genCount());
  let downloads = 0; p.on("download", () => { downloads++; });
  await p.click("#mbOpen"); await p.waitForSelector("#monthly-bundle-modal[open]");
  ok(!(await p.isChecked("#mbSplit")), "Paper Saver starts unticked (the bundle is one file unless it is chosen)");
  await p.check("#mbSplit"); await p.waitForTimeout(200);
  const ticks = await p.evaluate(() => ["mbWeekly", "mbCovers", "mbIndex"].map(id => [document.getElementById(id).checked, document.getElementById(id).disabled]));
  ok(ticks[0][0] && !ticks[1][0] && !ticks[2][0] && ticks.every(t => t[1]), `Paper Saver keeps the Week packets and leaves the covers and the index out (${JSON.stringify(ticks)})`);
  ok(/two PDFs/i.test(await p.textContent("#mbGo")) && /second/.test(await p.textContent("#mbSummary")), "the button and the summary say two files");
  let m = await measure(p, "#mbSetup");
  ok(!m.low.length && !m.small.length && m.side, "1366 x 768: the dialog reads at 7:1 with 52 px controls" + (m.low.length || m.small.length ? ": " + m.low.concat(m.small).slice(0, 4).join("; ") : ""));
  await shot(p, "paper-saver-1366-setup");
  const [dl1] = await Promise.all([p.waitForEvent("download", { timeout: 300000 }), p.click("#mbGo")]);
  const f1 = path.join(TMP, "residents.pdf"); await dl1.saveAs(f1);
  await p.waitForSelector("#mbDone:not([hidden])", { timeout: 30000 });
  const save = await p.$eval("#mbSaveStaff", b => { const r = b.getBoundingClientRect(); return { h: r.height, w: r.width, shown: !!b.offsetParent, text: b.textContent.trim() }; });
  ok(save.shown && save.h >= 52 && save.w >= 52 && save.text === "Save the staff pages", `the residents' file is saved at once and "Save the staff pages" waits (${JSON.stringify(save)})`);
  m = await measure(p, "#mbDone");
  ok(!m.low.length && !m.small.length, "1366 x 768: the saved panel reads at 7:1 with 52 px controls" + (m.low.length || m.small.length ? ": " + m.low.concat(m.small).slice(0, 4).join("; ") : ""));
  await shot(p, "paper-saver-1366-done");
  const [dl2] = await Promise.all([p.waitForEvent("download", { timeout: 60000 }), p.click("#mbSaveStaff")]);
  const f2 = path.join(TMP, "staff.pdf"); await dl2.saveAs(f2); await p.waitForTimeout(400);
  ok(downloads === 2, `exactly two downloads (${downloads})`);
  ok(/_Resident_Pages\.pdf$/.test(dl1.suggestedFilename()) && /_Staff_Pages_by_Wing\.pdf$/.test(dl2.suggestedFilename()), `the two files are named for what they hold (${dl1.suggestedFilename()}, ${dl2.suggestedFilename()})`);
  ok(/Both files are in your Downloads folder/.test(await p.textContent("#mbDoneMsg")), "the panel says both files are saved");
  ok((await p.evaluate(() => genCount())) === used0, "no free packet is spent on the whole building's bundle");
  const last = await p.evaluate(async () => { const L = window.CognicopiaBundleLast; const n = await L.recorded; return { map: L.map, wings: L.wings, n }; });
  const map = last.map;
  ok(JSON.stringify(map.map(x => x.name)) === JSON.stringify(ORDER), `the residents are in wing order, "No wing" last, and in a wing by room (${map.map(x => x.name).join(", ")})`);
  ok(JSON.stringify(last.wings) === JSON.stringify(WINGS), `the wings are East, West and "No wing" ("west" joins "West") (${last.wings.join(", ")})`);
  /* every resident's packet is in their sealed tracking record */
  const rec = await p.evaluate(ids => { const S = CogniSecureStore, day = CogniTracker.dayOf(new Date());
    return { has: ids.map(id => { const raw = S.storage.getItem("cognicopia_track_" + id); const t = raw ? JSON.parse(raw) : null; return !!(t && t.packets.some(x => x.day === day)); }),
      plain: Object.keys(localStorage).filter(k => k.indexOf("cognicopia_track_") === 0) }; }, RESIDENTS.map(r => r.id));
  ok(last.n === RESIDENTS.length && rec.has.every(Boolean) && !rec.plain.length, `every resident's packet is in their sealed tracking record (${last.n} written; ${rec.has.join(",")}; plain: ${rec.plain.join(", ") || "none"})`);

  /* ---------- file 1: the residents' own pages ---------- */
  const A = readPdf(f1) || [];
  ok(A.length >= RESIDENTS.length * 4, `the residents' file has their pages (${A.length})`);
  const STAFFY = /For Staff|Answer Key|Staff Only|Facility Index|Your Personalized Activity Packet/;
  const bad1 = A.filter(x => STAFFY.test(x.text));
  ok(!bad1.length, `the residents' file has no staff page, answer key, index or cover (${bad1.map(x => x.n + ": " + (x.text.match(STAFFY) || [""])[0]).join(" | ")})`);
  const under = A.filter(x => x.util < 0.6);
  ok(!under.length, `every page of the residents' file is at least 60% full (${under.map(x => x.n + " " + Math.round(x.util * 100) + "%").join(", ")})`);
  ok(A.every(x => /PREPARED ESPECIALLY FOR|MADE FOR:/.test(x.text)), "every page of the residents' file carries the resident's name banner");
  ok(!A.some(x => /Page \d+ of \d+|Not Medical Advice/.test(x.text)), "no page of the residents' file carries a page number or the non-medical line");
  const wrongHead = [];
  map.forEach(x => { for (let n = x.resFrom; n <= x.resTo; n++) { const pg = A[n - 1]; if (!pg || !nameIn(pg.head, x.name) || (x.wing !== "No wing" && !pg.head.includes(x.wing)) || /Room/.test(pg.head)) wrongHead.push(n + " " + (pg ? pg.head : "missing")); } });
  ok(!wrongHead.length && map.every(x => x.resTo >= x.resFrom), `each resident's pages carry their name and their wing in the header, never the room (${wrongHead.slice(0, 3).join(" | ")})`);
  ok(map.reduce((t, x) => t + x.resTo - x.resFrom + 1, 0) === A.length, "the residents' file is exactly their pages, one resident after another");
  const imp1 = A.filter(x => x.impure.length);
  ok(!imp1.length, `the residents' file is pure black on white (${imp1.slice(0, 2).map(x => x.n + ": " + x.impure.join(", ")).join(" | ")})`);

  /* ---------- file 2: staff pages by wing ---------- */
  const B = readPdf(f2) || [];
  const heads = B.filter(x => /Staff Pages: /.test(x.text)).map(x => (x.text.match(/Staff Pages: ([^\n]+)/) || ["", ""])[1].trim());
  const wingSeq = heads.filter((w, i) => i === 0 || heads[i - 1] !== w);
  ok(JSON.stringify(wingSeq) === JSON.stringify(WINGS), `a page for each wing, in order, "No wing" last (${wingSeq.join(", ")})`);
  const owned = new Set();
  map.forEach(x => {
    const pages = []; for (let n = x.staffFrom; n <= x.staffTo; n++) { pages.push(B[n - 1]); owned.add(n); }
    const kinds = pages.map(pg => !pg ? "?" : /^\s*For Staff/.test(pg.text) || /\bFor Staff\b/.test(pg.text.split("\n").slice(0, 4).join(" ")) ? "S" : /Answer Key/.test(pg.text) ? "K" : "?").join("");
    const sheet = (kinds.match(/^S+/) || [""])[0].length, keys = kinds.slice(sheet);
    ok(sheet >= 1 && sheet <= 2, `${x.name}: one Staff Companion Sheet of one or two pages (${kinds})`);
    ok(keys === "K".repeat(x.keyPages), `${x.name}: then their one Answer Key (${x.keyPages} page${x.keyPages === 1 ? "" : "s"}), nothing else (${kinds})`);
    ok(pages.every(pg => pg && nameIn(pg.head, x.name)), `${x.name}: every staff page carries their name in the header`);
    /* their wing's page says where their own pages are */
    const wingPage = B.find(pg => /Staff Pages: /.test(pg.text) && pg.text.includes(x.name + "  (Room " + ROOM_OF[x.name] + ")") && (pg.text.match(/Staff Pages: ([^\n]+)/) || ["", ""])[1].trim() === WING_OF[x.name]);
    const said = wingPage ? wingPage.text.replace(/\s+/g, " ") : "";
    const range = (a, b) => a === b ? "page " + a : "pages " + a + "–" + b;
    ok(said.includes("residents' file: " + range(x.resFrom, x.resTo)) && said.includes("Staff pages in this file: " + range(x.staffFrom, x.staffTo)), `${x.name}: the ${WING_OF[x.name]} page names their pages in both files (${range(x.resFrom, x.resTo)}; ${range(x.staffFrom, x.staffTo)})`);
  });
  ok(map.filter(x => x.keyPages > 0).length >= 3, `the answer keys are there for the residents whose pages have answers (${map.map(x => x.name + " " + x.keyPages).join(", ")})`);
  const stray = B.filter(x => !owned.has(x.n) && !/Staff Pages: /.test(x.text));
  ok(!stray.length, `every page of the staff file is a wing's page or a resident's staff page (${stray.map(x => x.n).join(", ")})`);
  ok(B.filter(x => /Answer Key/.test(x.text)).length === map.reduce((t, x) => t + x.keyPages, 0), "no answer key outside a resident's own pages");
  ok(B.every(x => /Page \d+ of \d+/.test(x.text)), "every staff page carries its page number");
  ok(!A.concat(B).some(x => /\(continued\)/i.test(x.text)), "no \"(continued)\" page in either file");
  const imp2 = B.filter(x => x.impure.length);
  ok(!imp2.length, `the staff file is pure black on white (${imp2.slice(0, 2).map(x => x.n + ": " + x.impure.join(", ")).join(" | ")})`);

  /* ---------- unticked: one file, as before ---------- */
  await p.click("#mbDoneClose"); await p.waitForTimeout(200);
  await p.click("#mbOpen"); await p.waitForSelector("#monthly-bundle-modal[open]");
  ok(!(await p.isChecked("#mbSplit")) && (await p.isChecked("#mbCovers")) && (await p.isChecked("#mbIndex")) && !(await p.isDisabled("#mbCovers")), "opened again, the bundle starts complete with Paper Saver unticked");
  const before = downloads;
  const [dl3] = await Promise.all([p.waitForEvent("download", { timeout: 300000 }), p.click("#mbGo")]);
  const f3 = path.join(TMP, "one.pdf"); await dl3.saveAs(f3); await p.waitForTimeout(600);
  const C = readPdf(f3) || [];
  ok(downloads - before === 1 && !(await p.evaluate(() => document.getElementById("monthly-bundle-modal").open)), "unticked, the bundle is one download and the window closes");
  ok(/Facility Index \(Staff Only\)/.test((C[0] || {}).text || "") && C.filter(x => /Your Personalized Activity Packet/.test(x.text)).length === RESIDENTS.length && C.filter(x => /^\s*For Staff/.test(x.text) || /\bFor Staff\b/.test(x.text.split("\n").slice(0, 4).join(" "))).length >= RESIDENTS.length,
    `unticked, it is the bundle as before: the index first, a cover and a Staff Companion Sheet for each resident (${C.length} pages)`);
  ok(!C.some(x => /Room \d+/.test(x.head) && /PREPARED ESPECIALLY FOR|MADE FOR:/.test(x.text) && !/Your Personalized Activity Packet/.test(x.text)), "unticked, a resident's own page names the wing, never the room, in its header");
  ok((await p.evaluate(() => genCount())) === used0, "unticked, no free packet is spent either");
  await ctx.close();

  /* ---------- Night Shift on a phone: the dialog and the saved panel ---------- */
  {
    const { ctx: c2, p: q } = await context(390, 844, true);
    await q.evaluate(k => CognicopiaLicense.activateKey(k), PILOT); await q.waitForTimeout(300);
    await q.click("#mbOpen"); await q.waitForSelector("#monthly-bundle-modal[open]");
    await q.check("#mbSplit"); await q.click("#mbNone"); await q.check('#mbList input[value="res-ps-eunice"]'); await q.waitForTimeout(200);
    let n = await measure(q, "#mbSetup");
    ok(!n.low.length && !n.small.length && n.side, "390 x 844, Night Shift: the dialog reads at 7:1 with 52 px controls, nothing sideways" + (n.low.length || n.small.length ? ": " + n.low.concat(n.small).slice(0, 4).join("; ") : ""));
    await shot(q, "paper-saver-390-night-setup");
    await Promise.all([q.waitForEvent("download", { timeout: 120000 }), q.click("#mbGo")]);
    await q.waitForSelector("#mbDone:not([hidden])", { timeout: 30000 });
    n = await measure(q, "#mbDone");
    ok(!n.low.length && !n.small.length && n.side, "390 x 844, Night Shift: the saved panel reads at 7:1 with a 52 px button" + (n.low.length || n.small.length ? ": " + n.low.concat(n.small).slice(0, 4).join("; ") : ""));
    await shot(q, "paper-saver-390-night-done");
    await c2.close();
  }
  ok(!errors.length, "no script errors" + (errors.length ? ": " + errors.slice(0, 3).join("; ") : ""));
  ok(!off.length, "nothing is requested off the computer" + (off.length ? ": " + off.slice(0, 3).join(" ") : ""));
} catch (e) {
  problems.push("the check stopped: " + String(e.message || e).split("\n").slice(0, 3).join(" / "));
} finally { await browser.close(); srv.close(); try { fs.rmSync(TMP, { recursive: true, force: true }); } catch (e) { /* a temporary folder */ } }

console.log(problems.length ? `paper saver check FAILED: ${problems.length} problem(s), ${passed} passed\n  - ` + problems.join("\n  - ")
  : `paper saver check passed: ${passed} checks in a real browser, both PDFs read back (unlicensed opens the license window; with a pilot key, Paper Saver saves the residents' own pages at once and the staff pages by wing on "Save the staff pages"; no staff text, cover or index and nothing under 60% in the first file; a page for each wing, "No wing" last, then one Staff Companion Sheet and one Answer Key per resident in the second; pure black on white; no free packet spent; every resident's packet in their sealed record; unticked, one file as before; 7:1 and 52 px by day and in Night Shift, laptop and phone; nothing requested off the computer)`);
process.exit(problems.length ? 1 : 0);
