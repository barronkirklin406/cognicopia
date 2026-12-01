#!/usr/bin/env node
/* =====================================================================
   The packet's house styles (packet.html, the packet tool: Doc.setLook / Doc.headLook), in a real browser, with the PDFs read back by PyMuPDF.
     variety     four looks for the page titles (ledger, editorial, framed, margin); the look is chosen from the resident and the
                 month, so the same packet always looks the same and a dozen residents use every look
     one piece   a packet keeps one look on every page
     no shifts   the same resident's packet made in each of the four looks has the same number of pages, and its titles sit at
                 the same height: a look never moves a page break
     print       every look is black on white (no colored text), the serif looks set their titles in a serif, the plain look in the
                 sans; the late stage and a simplified layout always use the plain look
     new pages   Your years, My memory map and Look, Hold and Smell (the sensory memory cards; src/engine/ReminiscencePages.js) print
                 from the form: the timeline on one sheet from the year they were born, the map holding what the form knows, the sensory
                 page a resident's page (since November 30, 2026: it was a staff page counted as a resident's) with their name, things to
                 look at and to smell, on one sheet, its safety line on the Staff Companion Sheet; at the late stage only the sensory page
                 prints (the late set: the timeline and the map stay out); the avoid list leaves a topic out; Work "Military" with
                 "Military service is a welcome topic" left at no prints no service card, at middle and late (with yes, it may); with
                 no year of birth the sensory page says "Things from years gone by", not "your years"
   Needs Playwright and PyMuPDF. Run: node scripts/check-packet-looks-ui.mjs
   ===================================================================== */
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { loadPlaywright, serve, chooseResident, makePacket } from "./lib/browser.mjs";

const { chromium } = loadPlaywright();
const { srv, base } = await serve();
const browser = await chromium.launch();
const problems = [], errors = []; let passed = 0;
const ok = (c, m) => { if (c) passed++; else problems.push(m); };
const PY = `
import sys, json
try:
    import pymupdf as fitz
except ImportError:
    import fitz
doc = fitz.open(sys.argv[1]); out = {"pages": len(doc), "titles": [], "colored": 0}
for i, pg in enumerate(doc):
    for b in pg.get_text("dict")["blocks"]:
        for l in b.get("lines", []):
            for s in l["spans"]:
                if s["text"].strip() and s["color"] != 0: out["colored"] += 1
    # the page's title: the first large line under the name banner (the resident's own name, also large, is the banner). Titles are
    # 32 pt, shrinking for a long one; in the framed look a long title may shrink to 22 pt to stay inside its box, so 21 pt and up counts.
    big = sorted([(s["origin"][1], s["font"], s["text"].strip()) for b in pg.get_text("dict")["blocks"] for l in b.get("lines", []) for s in l["spans"]
                  if s["size"] >= 21 and s["text"].strip() and s["text"].strip() != sys.argv[2] and "PREPARED" not in s["text"] and "MADE FOR" not in s["text"]])
    if big: out["titles"].append([i, round(big[0][0]), big[0][1], big[0][2][:30]])
print(json.dumps(out))`;
const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, serviceWorkers: "block", acceptDownloads: true });
await ctx.addInitScript(() => { try { localStorage.setItem("cognicopia_eula_accepted", "true"); } catch (e) { /* ignore */ } });
const p = await ctx.newPage();
p.on("pageerror", e => errors.push(e.message));
await p.goto(base + "packet.html", { waitUntil: "load" }); await p.waitForTimeout(1500);
await chooseResident(p, { id: "res-check-ruth", tier1_core: { preferredName: "Ruth" } });   // the form shows once a resident is chosen (November 23, 2026)
async function packet(first, stage, force, simplified) {
  await p.evaluate(f => { window.__look = f; if (!Doc.prototype.__real) Doc.prototype.__real = Doc.prototype.setLook;
    // force a look for this one packet, the way setLook would choose it: never past the late stage's or a simplified layout's plain look
    Doc.prototype.setLook = function (s) { this.__real(s); if (window.__look && !(this.stage === "late" || this.simplifiedLayout)) this.look = window.__look; return this; }; }, force || "");
  /* Since November 19, 2026 every click makes a new packet (the day's version moves on, and the "Trace and Talk" page differs each time). This
     check compares one packet in several looks, so it holds the version still and leaves that page out. */
  await p.evaluate(() => { window.bumpDailyVariant = () => 0; document.querySelectorAll("input.act").forEach(c => { if (c.value === "hybrid") c.checked = false; }); });
  await p.fill("#first", first); await p.fill("#born", "1938"); await p.fill("#hobbies", "gardening, baking");
  await p.check(`input[name="stage"][value="${stage}"]`);
  const box = await p.$("#simplifiedLayout"); if (box) { if (simplified) await box.check(); else await box.uncheck(); }
  /* a Week packet from the default kinds (their order comes from the same held seed, so it is the same packet in every look) */
  const { download: file } = await makePacket(p, { size: "week", timeout: 90000 });
  const tmp = path.join(os.tmpdir(), "cognicopia-looks-" + process.pid + "-" + Date.now() + ".pdf");
  await file.saveAs(tmp);
  try { return JSON.parse(execFileSync("python3", ["-c", PY, tmp, first], { encoding: "utf8" })); } finally { fs.unlinkSync(tmp); }
}
const fontOf = r => { const t = r.titles.filter(x => x[0] > 0); return t.length ? t[0][2] : ""; };

try {
  /* ---------- variety, chosen from the resident and the month ---------- */
  const looks = await p.evaluate(() => ["Ruth", "Walter", "Margaret", "Harold", "Evelyn", "Frank", "Lucille", "Arthur", "Dorothy", "Edna", "Clara", "Howard"]
    .map(n => { const D = new Doc().setStage("middle"); D.setLook([n, "1938", "November 2026"].join("|")); return D.look; }));
  ok(new Set(looks).size === 4, `a dozen residents use all four looks (${[...new Set(looks)].join(", ")})`);
  const again = await p.evaluate(() => { const a = new Doc().setStage("middle").setLook("Ruth|1938|November 2026").look, b = new Doc().setStage("middle").setLook("Ruth|1938|November 2026").look, c = new Doc().setStage("middle").setLook("Ruth|1938|December 2026").look; return [a, b, c]; });
  ok(again[0] === again[1], "the same resident and month always get the same look");
  const late = await p.evaluate(() => { const D = new Doc().setStage("late"); return ["Ruth", "Walter", "Margaret", "Harold"].every(n => D.setLook(n + "|1938|November 2026").look === "ledger"); });
  ok(late, "the late stage always uses the plain look");
  const simple = await p.evaluate(() => { const D = new Doc().setStage("middle"); D.simplifiedLayout = true; return ["Ruth", "Walter", "Margaret", "Harold"].every(n => D.setLook(n + "|1938|November 2026").look === "ledger"); });
  ok(simple, "a simplified layout always uses the plain look");

  /* ---------- the same packet in each look: same pages, same title heights, black on white ---------- */
  const made = {};
  for (const look of ["ledger", "editorial", "framed", "margin"]) made[look] = await packet("Ruth", "middle", look, false);
  const counts = Object.values(made).map(r => r.pages);
  ok(new Set(counts).size === 1 && counts[0] > 5, `the same packet has the same number of pages in every look (${counts.join(", ")})`);
  const ys = Object.values(made).map(r => r.titles.filter(x => x[0] > 0).map(x => x[0] + ":" + x[1]).join(","));
  ok(new Set(ys).size === 1, "and its titles sit on the same pages at the same heights");
  ok(Object.values(made).every(r => r.colored === 0), "every look prints its words in black");
  ok(/Times/.test(fontOf(made.editorial)) && /Times/.test(fontOf(made.margin)) && !/Times/.test(fontOf(made.ledger)) && !/Times/.test(fontOf(made.framed)),
    `the editorial and margin looks set their titles in a serif, the ledger and framed looks in the sans (${["ledger", "editorial", "framed", "margin"].map(k => k + " " + fontOf(made[k])).join("; ")})`);
  const one = made.editorial.titles.filter(x => x[0] > 0 && !/Staff|Notes|About Your/.test(x[3]));
  ok(one.length > 3 && one.every(x => /Times/.test(x[2])), "a packet keeps one look on every resident page");
  const lateMade = await packet("Ruth", "late", "editorial", false);
  ok(!/Times/.test(fontOf(lateMade)), "a late-stage packet prints in the plain look even when another is chosen");
  /* ---------- the three reminiscence pages ---------- */
  const PAGES = `
import sys, json
try:
    import pymupdf as fitz
except ImportError:
    import fitz
doc = fitz.open(sys.argv[1]); print(json.dumps({"pages": [p.get_text() for p in doc], "colored": sum(1 for p in doc for b in p.get_text("dict")["blocks"] for l in b.get("lines", []) for s in l["spans"] if s["text"].strip() and s["color"] != 0)}))`;
  async function withPages(stage, avoid, over) {
    await p.evaluate(() => { window.__look = ""; });
    for (const [id, v] of Object.entries(Object.assign({ first: "Ruth", born: "1938", job: "teacher", town: "Dubuque", state: "Iowa", hobbies: "gardening, baking", favs: "roses, coffee", kids: "Susan, David", spouse: "Walter", pets: "Rusty", avoid: avoid || "", mil: "" }, over || {}))) { if (id !== "milOk" && await p.$("#" + id)) await p.fill("#" + id, v); }
    /* "Military service is a welcome topic": no unless asked (the form's default) */
    await p.selectOption("#milOk", (over && over.milOk) || "");
    await p.check(`input[name="stage"][value="${stage}"]`);
    const box = await p.$("#simplifiedLayout"); if (box) await box.uncheck();
    await p.evaluate(() => document.querySelectorAll("input.act").forEach(c => { c.checked = ["sensorycards", "youryears", "memorymap"].includes(c.value); }));
    /* Since November 23, 2026 the three kinds are a pool for a Week (5 to 7 pages), so each is made and then some come round again. In
       the print preview the first run of each title is kept (all the sheets one page maker made, side by side) and a later repeat is
       left out, so the PDF holds each page once, as it was made. */
    await p.selectOption("#size", "week"); await p.click("#go");
    await p.waitForSelector("#genPreview[open]", { timeout: 90000 });
    const list = await p.$$eval("#gpGrid .gp-page", els => els.map(li => li.querySelector(".gp-tick span").textContent.replace(/^\d+\.\s*/, "")));
    const boxes = await p.$$("#gpGrid .gp-page input[type=checkbox]");
    for (let i = 0; i < list.length; i++) { const firstAt = list.indexOf(list[i]); if (list.slice(firstAt, i + 1).some(t => t !== list[i])) await boxes[i].uncheck(); }
    const [file] = await Promise.all([p.waitForEvent("download", { timeout: 90000 }), p.click("#gpDownload")]);
    const tmp = path.join(os.tmpdir(), "cognicopia-rpages-" + process.pid + "-" + Date.now() + ".pdf");
    await file.saveAs(tmp);
    try { return JSON.parse(execFileSync("python3", ["-c", PAGES, tmp], { encoding: "utf8" })); } finally { fs.unlinkSync(tmp); }
  }
  const mid = await withPages("middle");
  /* the Staff Companion Sheet (page 1 since November 18, 2026) lists every page by its title, so it is left out when a page is looked for by its title */
  const pageOf = (r, re) => r.pages.filter(x => !/^\s*For Staff/.test(x) && re.test(x));
  const years = pageOf(mid, /Your Years/), map = pageOf(mid, /My Memory Map/), cards = pageOf(mid, /Look, Hold and Smell/);
  const staffOf = r => r.pages.filter(x => /^\s*For Staff/.test(x)).join(" ").replace(/\s+/g, " ");
  ok(years.length === 1 && /1938/.test(years[0]) && /1966/.test(years[0]) && /Born/.test(years[0]) && /Midwest/.test(years[0]), "Your years prints on one sheet, from the year they were born to thirty, with their region");
  ok(map.length === 1 && /Dubuque/.test(map[0]) && /Walter/.test(map[0]) && /gardening/.test(map[0]) && /Every answer is welcome/.test(map[0]), "the memory map holds what the form knows, and invites without testing");
  /* the owner's print rule (November 30, 2026): the sensory page is the resident's, so it carries their name and only invites; how to
     offer the things to hold and the safety lines are on the Staff Companion Sheet, by the page's title */
  ok(cards.length === 1 && /PREPARED ESPECIALLY FOR/.test(cards[0]) && /To look at/.test(cards[0]) && /To smell/.test(cards[0]) && /to hold/i.test(cards[0]) && !/staff|never to eat|allerg/i.test(cards[0]),
    `the sensory page is the resident's: their name, things to look at, to hold and to smell, on one sheet, no staff or safety text on it (${cards.length} sheets)`);
  ok(/Look, Hold and Smell/.test(staffOf(mid)) && /never to eat/.test(staffOf(mid)) && /To offer/.test(staffOf(mid)), "its safety line and what to offer to hold are on the Staff Companion Sheet");
  ok(mid.colored === 0, "the three pages print in black");
  ok(years.concat(map).every(x => /PREPARED ESPECIALLY FOR/.test(x)), "the resident's two pages open with their name");
  const lateR = await withPages("late");
  const lateCards = pageOf(lateR, /Look, Hold and Smell/);
  ok(!pageOf(lateR, /My Memory Map|Your Years/).length && lateCards.length >= 1 && lateCards.every(x => /MADE FOR:/.test(x)),
    "the late stage prints only the late set: the sensory page, with the name banner, and never the timeline or the map (scripts/check-reminiscence-pages.mjs keeps the late timeline and map short)");
  const noRadio = await withPages("middle", "radio");
  ok(!/radio/i.test(pageOf(noRadio, /Look, Hold and Smell/).join(" ")), "with radio on the avoid list, no card mentions a radio");
  /* the "Military service is a welcome topic" setting reaches the engine (ReminiscencePages.profileFrom): with Work "Military" and the
     setting left at no, no card speaks of service; with it set to yes, the service card may come (the control that the setting is read) */
  const SERVICE = /Letters Home|\bservice\b|uniform|GI Bill|veteran|\barmy\b|\bnavy\b|military|a letter from far away/i;
  for (const stage of ["middle", "late"]) {
    const quiet = pageOf(await withPages(stage, "", { job: "Military", born: "1946" }), /Look, Hold and Smell/).join(" ");
    ok(quiet && !SERVICE.test(quiet), `${stage}: Work "Military" with military not marked welcome: no service card on the sensory page (${(quiet.match(SERVICE) || ["none"])[0]})`);
  }
  const welcome = pageOf(await withPages("middle", "", { job: "Military", born: "1946", milOk: "welcome" }), /Look, Hold and Smell/).join(" ");
  ok(/Letters Home/.test(welcome), "control: with military marked welcome, the service card comes (Letters Home)");
  /* with no year of birth the engine reads an assumed window: the page does not call it their years */
  /* (the form asks for a year of birth before it makes a packet, so the page maker is run on its own, as packetSteps runs it, with the
     words it sets collected) */
  const noYear = await p.evaluate(() => { const r = readForm(); r.born = ""; r.stage = "middle"; const D = new Doc(); D.setStage("middle"); D.who = "Ruth";
    const said = [], body = D.body.bind(D); D.body = (t, o) => { said.push(t); return body(t, o); }; sensoryCardsPage(D, r, "brain"); return said.join(" "); });
  ok(/Things from years gone by to look at, to hold and to smell/.test(noYear) && !/from your years/.test(noYear), `with no year of birth the sensory page says "Things from years gone by", never "your years" (${noYear.slice(0, 80)})`);
  const withYear = cards.join(" ").replace(/\s+/g, " ");
  ok(/Things from your years to look at/.test(withYear), "control: with a year of birth it says \"Things from your years\"");
  ok(errors.length === 0, "no script errors" + (errors.length ? ": " + errors.slice(0, 3).join("; ") : ""));
} finally { await browser.close(); srv.close(); }

console.log(problems.length ? `packet looks check FAILED: ${problems.length} problem(s), ${passed} passed\n  - ` + problems.join("\n  - ")
  : `packet looks check passed: ${passed} checks in a real browser (four looks chosen by resident and month, one look per packet, the same pages and title heights in every look, black on white, the plain look at the late stage; Your years, My memory map and Look, Hold and Smell from the form, the sensory page the resident's; PDFs read back with PyMuPDF)`);
process.exit(problems.length ? 1 : 0);
