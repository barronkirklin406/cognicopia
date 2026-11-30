#!/usr/bin/env node
/* =====================================================================
   The survey binder in one click (js/surveyBinder.js) on the Facility Portal's Audit readiness tab, in a real browser, on made-up residents,
   a made-up learner and the portal's example community:

     the card       a month choice and "Print the survey binder", 52 px, readable at 7:1 by day and in Night Shift, at 1366 x 768 and 390 x 844
     the license    without a license or a pilot key the license window opens and nothing prints; with a signed key it prints once, as a staff
                    document: no free packet is spent
     the binder     one document: the cover titled to support survey readiness with the exact sentence ("This binder gathers what is recorded on
                    this computer. It supports a facility's survey readiness; it is not an assessment, a finding or proof of compliance."), the
                    contents, then a tab and the pages of each section in order: the activity calendar, the monthly participation summary (one
                    page a resident), sample packets (a tab only: "File printed sample packets behind this tab" and where to make them) and the
                    Academy's staff training records
     page numbers   read back from the PDF with PyMuPDF: the page the contents gives for each section is the page that section's tab is on,
                    and every page carries "Page N of M" in print order
     the paper      the binder's own pages and the summaries are 16 pt or larger and pure black, inside the 0.5 in margins
     words          no claim of proof, a guarantee, a deficiency-free survey or passing a survey; aliases unless names are kept
     nothing else   nothing is requested from outside the page, and no page script fails
   Needs Playwright and PyMuPDF. Run: node scripts/check-survey-binder-ui.mjs
   ===================================================================== */
import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import { execFileSync } from "child_process";
import { loadPlaywright, serve, ROOT, agreed, agreeToDialogs } from "./lib/browser.mjs";
import { issue } from "./issue-license.mjs";

const { chromium } = loadPlaywright();
const { srv, base } = await serve();
const browser = await chromium.launch();
const problems = [], errors = [], foreign = [], notes = []; let passed = 0, missingPdf = false;
const ok = (c, m) => { if (c) passed++; else problems.push(m); };

const { privateKey, publicKey } = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" });
const pem = privateKey.export({ type: "pkcs8", format: "pem" }), jwk = publicKey.export({ format: "jwk" });
const hx = b => Buffer.from(b, "base64url").toString("hex").padStart(64, "0");
const CFG = fs.readFileSync(path.join(ROOT, "src/config/license.js"), "utf8").replace(/PUBLIC_KEYS: Object\.freeze\(\[[^\]]*\]\)/, `PUBLIC_KEYS: Object.freeze(["04${hx(jwk.x)}${hx(jwk.y)}"])`);
const KEY = issue({ facility: "Maple Court", tier: "annual_facility", until: "2027-10-31", id: "lic_binder_test" }, pem).token;
const PURPOSE = "This binder gathers what is recorded on this computer. It supports a facility’s survey readiness; it is not an assessment, a finding or proof of compliance.";
const CLAIMS = /\b(ensures?|guarantees?|proves?|deficiency[- ]free|survey[- ]proof|pass(es)? (the|your|a) survey)\b/i;

const person = (id, name, unit, wing) => ({ schema: "cognicopia.residentProfile", version: 2, id, tier1_core: { preferredName: name, cognitiveTier: 2, unitNumber: unit, wing, topHobbies: [], topicsToAvoid: { topics: [], eras: [], people: "", places: "", other: "" } }, tier2_enrichment: {}, tier3_deep: { notes: "" } });
const DOT = person("res-dot", "Dorothy", "302-B", "Memory Care West"), SAM = person("res-sam", "Samuel", "110", "Memory Care West");

const PY = `
import sys, json
try:
    import pymupdf as fitz
except Exception:
    try:
        import fitz
    except Exception:
        print(json.dumps({"missing": True})); sys.exit(0)
doc = fitz.open(sys.argv[1]); out = []
for pg in doc:
    d = pg.get_text("dict"); small = []; colors = set(); x0 = y0 = 9999; x1 = y1 = 0
    for b in d["blocks"]:
        for l in b.get("lines", []):
            for s in l["spans"]:
                if not s["text"].strip() or s["bbox"][3] <= 30: continue
                colors.add(s["color"]); x0 = min(x0, s["bbox"][0]); y0 = min(y0, s["bbox"][1]); x1 = max(x1, s["bbox"][2]); y1 = max(y1, s["bbox"][3])
                if s["size"] < 15.9: small.append(round(s["size"], 1))
    out.append({"small": small, "colors": sorted(colors), "ink": [x0, y0, x1, y1], "text": pg.get_text()})
print(json.dumps(out))
`;
const lumJs = "const lum=c=>{const m=c.match(/[\\d.]+/g);const[r,g,b]=m.slice(0,3).map(v=>{v=v/255;return v<=.03928?v/12.92:Math.pow((v+.055)/1.055,2.4)});return .2126*r+.7152*g+.0722*b};const bgOf=el=>{for(let e=el;e;e=e.parentElement){const c=getComputedStyle(e).backgroundColor,m=c.match(/[\\d.]+/g);if(m&&(m.length<4||+m[3]>.5))return c}return 'rgb(255,255,255)'};";
const measure = new Function(lumJs + `const sec=document.querySelector("#fpBinderH").closest("section"),ctl=[...sec.querySelectorAll("button,select")].filter(e=>e.offsetParent!==null),
  small=ctl.filter(e=>Math.min(e.getBoundingClientRect().width,e.getBoundingClientRect().height)<51.5).map(e=>e.id||e.textContent.slice(0,24)),
  q=[...sec.querySelectorAll("*")].filter(e=>e.offsetParent!==null&&[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())).map(e=>{const a=lum(getComputedStyle(e).color),b=lum(bgOf(e));return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)});
  return {small,n:ctl.length,low:Math.min(...q),sideways:document.documentElement.scrollWidth>innerWidth+1}`);

async function open(w, h, night, licensed) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: "block" }); await agreed(ctx);
  await ctx.addInitScript(n => { try { if (n) localStorage.setItem("cognicopia_night_shift", "1"); } catch (e) { /* ignore */ } window.print = () => { window.__printed = (window.__printed || 0) + 1; }; }, !!night);
  if (licensed) await ctx.route("**/src/config/license.js", r => r.fulfill({ contentType: "text/javascript", body: CFG }));
  const p = await ctx.newPage(); await agreeToDialogs(p);
  p.on("pageerror", e => errors.push(e.message)); p.on("console", m => { if (m.type() === "error") errors.push("console: " + m.text().slice(0, 140)); });
  p.on("request", r => { const u = r.url(); if (!u.startsWith(base) && !/^(data|blob|about):/.test(u)) foreign.push(u); });
  await p.goto(base + "builder.html#/facility", { waitUntil: "load" }); await p.waitForTimeout(1500);
  return { ctx, p };
}
const toAudit = async p => { await p.click('.fp-tab[data-tab="audit"]'); await p.waitForTimeout(700); return p.locator("#fpBinderH").isVisible(); };
/* two residents with a few outcomes this month, a learner who finished a masterclass, and the example community's calendars filled for this month */
async function seed(p) {
  await p.evaluate(async l => { const S = window.CogniSecureStore.storage; l.forEach(x => S.setItem("cognicopia_resident_" + x.id, JSON.stringify(x))); await window.CogniSecureStore.flush(); }, [DOT, SAM]);
  await p.reload({ waitUntil: "load" }); await p.waitForTimeout(1500);
  await p.evaluate(async () => {
    const T = window.CogniTracker, d = todayISO(), now = new Date();
    let t = TrackerUI.read("res-dot"); [["morning", "engaged"], ["afternoon", "joined"]].forEach(([slot, how]) => { t = T.addEntry(t, { day: d, slot, activity: "Singing together", pillar: "music", participation: how, mood: "happy" }, now, []).track; }); TrackerUI.write(t);
    const A = window.CogniAcademy; let a = A.normalizeAcademy(null); const r = A.addLearner(a, "Pat Example", "cna"); a = r.academy;
    const m = A.MODULES.filter(x => x.track === "pro")[0]; a = A.markRead(a, r.id, m.id); a = A.recordQuiz(a, r.id, m.id, A.grade(m, m.quiz.map(q => q.answer))); a = A.complete(a, r.id, m.id).academy;
    window.CogniSecureStore.storage.setItem(A.STORE_KEY, JSON.stringify(a)); await window.CogniSecureStore.flush();
  });
  await p.reload({ waitUntil: "load" }); await p.waitForTimeout(1500);
  for (let i = 0; i < 4; i++) { const b = await p.$("[data-fill]"); if (!b) break; await b.click(); await p.waitForTimeout(900); }
}
const sheets = p => p.evaluate(() => { const root = document.getElementById("printRoot"), keep = root.style.cssText; root.style.cssText = "display:block;position:absolute;left:-10000px;top:0";
  const out = [...root.querySelectorAll(".sheet")].map(s => ({ cls: s.className, section: s.getAttribute("data-sb-section") || "", text: s.innerText.replace(/\s+/g, " "), box: [s.offsetWidth, s.offsetHeight], clip: (b => b ? b.scrollHeight - b.clientHeight : 0)(s.querySelector(".ads-body")),
    toc: [...s.querySelectorAll(".sb-toc-table tbody tr")].map(r => [...r.children].map(c => c.textContent.trim())) })); root.style.cssText = keep; return out; });

try {
  /* ---------- without a license ---------- */
  {
    const { ctx, p } = await open(1366, 768, false, false);
    ok(await toAudit(p), "the Audit readiness tab has the survey binder card");
    const before = await p.evaluate(() => genCount());
    await p.click('[data-act="binder-print"]'); await p.waitForTimeout(500);
    ok(await p.locator("#cgPromoModal").isVisible().catch(() => false) && /survey binder/i.test(((await p.locator("#cgPromoModal").textContent().catch(() => "")) || "").replace(/\s+/g, " ")), "without a license the license window opens and names the survey binder");
    ok(!(await p.evaluate(() => window.__printed)) && (await p.evaluate(() => genCount())) === before, "and nothing prints and no free packet is spent");
    const m = await p.evaluate(measure);
    ok(m.n >= 2 && m.small.length === 0 && m.low >= 7 && !m.sideways, `1366: the card is 52 px (${m.small.join(", ") || "all"}) and 7:1 (${m.low.toFixed(2)})`);
    await ctx.close();
  }
  /* ---------- with a license: the binder ---------- */
  {
    const { ctx, p } = await open(1366, 768, false, true);
    await seed(p);
    await p.evaluate(async k => { await window.CognicopiaLicense.activate(k); }, KEY).catch(() => {});
    await toAudit(p);
    await p.check('[data-privacy-choice="fpNames"] input[value="alias"]', { force: true }); await p.waitForTimeout(200);
    const before = await p.evaluate(() => genCount());
    await p.click('[data-act="binder-print"]'); await p.waitForTimeout(2500);
    ok((await p.evaluate(() => window.__printed)) === 1, "with a signed key the binder prints once");
    ok((await p.evaluate(() => genCount())) === before, "and spends no free packet (a staff document)");
    const sh = await sheets(p), all = sh.map(s => s.text).join(" ");
    ok(sh.length >= 9 && sh.every(s => s.box[0] === 816 && s.box[1] === 1056), `every page is US Letter (${sh.length} pages)`);
    ok(sh.every(s => s.clip <= 0), `nothing is cut off at the foot of a page (${sh.map(s => s.clip).filter(c => c > 0).join(", ") || "none"})`);
    ok(/Survey binder/.test(sh[0].text) && /To support survey readiness/.test(sh[0].text) && sh[0].text.includes(PURPOSE), "the cover is titled to support survey readiness and says what the binder is, word for word");
    ok(/Contents/.test(sh[1].text) && sh[1].toc.length === 6, `the contents lists the cover, itself and four sections (${sh[1].toc.length})`);
    const toc = sh[1].toc.map(r => ({ title: r[0], page: +String(r[1]).replace(/\D+/g, "") }));
    const want = ["Activity calendar", "Monthly participation summary", "Sample packets", "Staff training records"];
    ok(want.every((t, i) => toc[i + 2] && toc[i + 2].title === `${i + 1}. ${t}`), `the sections in order (${toc.slice(2).map(t => t.title).join(" | ")})`);
    ok(toc.slice(2).every((t, i) => sh[t.page - 1] && /sb-tab/.test(sh[t.page - 1].cls) && sh[t.page - 1].text.includes(want[i])), "the page the contents gives for each section is that section's tab, on screen");
    const tab = id => sh.findIndex(s => s.section === id), cal = tab("calendar"), part = tab("participation"), samp = tab("samples"), train = tab("training");
    ok(part - cal - 1 >= 1 && sh.slice(cal + 1, part).every(s => /fp-msheet/.test(s.cls)), `calendar pages follow the calendar tab (${part - cal - 1})`);
    ok(samp - part - 1 === 2 && sh.slice(part + 1, samp).every(s => /Monthly participation summary/.test(s.text)), `one participation page a resident (${samp - part - 1})`);
    ok(train - samp === 1 && /File printed sample packets behind this tab\./.test(sh[samp].text) && /packet tool/.test(sh[samp].text) && /made-up samples/.test(sh[samp].text), "the sample packet tab says to file printed packets behind it and where to make them, and nothing else is printed there");
    ok(sh.length - train - 1 >= 1 && /Staff training records/.test(sh[train + 1].text) && /Pat Example/.test(sh[train + 1].text) && /CA-[0-9A-Z]{4}-[0-9A-Z]{4}/.test(sh[train + 1].text), "the training records list the learner and the certificate ID");
    ok(!/Dorothy|Samuel/.test(all) && /Resident 302-B/.test(all), "aliases: no resident's name in the binder");
    ok(!CLAIMS.test(all.replace(PURPOSE, "")) && /not an assessment, a finding or proof of compliance/.test(all), "no claim of proof, a guarantee, a deficiency-free survey or passing a survey");
    /* the paper */
    const pdf = path.join(os.tmpdir(), "survey-binder-check.pdf");
    await p.emulateMedia({ media: "print" }); fs.writeFileSync(pdf, await p.pdf({ width: "8.5in", height: "11in", printBackground: true, preferCSSPageSize: true })); await p.emulateMedia({ media: "screen" });
    let back = null; try { back = JSON.parse(execFileSync("python3", ["-I", "-c", PY, pdf], { encoding: "utf8", maxBuffer: 1 << 27 })); } catch (e) { notes.push("PyMuPDF could not read the PDF here"); }
    if (!back || back.missing) { missingPdf = true; notes.push("PyMuPDF is not installed for python3: the binder was not read back, so its page numbers are not proved here (exit 2)"); }
    else {
      ok(back.length === sh.length, `the PDF has every page (${back.length} of ${sh.length})`);
      ok(back.every((g, i) => g.text.replace(/\s+/g, " ").includes(`Page ${i + 1} of ${back.length}`)), `every page carries its number in print order (${back.map((g, i) => g.text.replace(/\s+/g, " ").includes(`Page ${i + 1} of ${back.length}`) ? "" : i + 1).filter(Boolean).join(", ") || "all"})`);
      const tocPdf = [...back[1].text.replace(/\s+/g, " ").matchAll(/(\d)\. ([A-Z][a-z ]+?) Page (\d+)/g)].map(m => ({ n: +m[1], title: m[2].trim(), page: +m[3] }));
      ok(tocPdf.length === 4, `the contents page of the PDF lists four sections (${tocPdf.length})`);
      ok(tocPdf.every((t, i) => t.title === want[i] && back[t.page - 1] && new RegExp("Section " + t.n + "\\b", "i").test(back[t.page - 1].text) && back[t.page - 1].text.replace(/\s+/g, " ").includes(want[i])), `each section starts on the page the contents gives (${tocPdf.map(t => t.title + " " + t.page).join(", ")})`);
      const staff = back.filter((g, i) => /sb-sheet|ads-sheet/.test(sh[i].cls));
      ok(staff.length >= 7 && staff.every(g => g.small.length === 0), `the binder's own pages, the summaries and the training records are 16 pt or larger (${[...new Set(staff.flatMap(g => g.small))]})`);
      ok(back.every(g => g.colors.every(c => c === 0)), `pure black on white (${[...new Set(back.flatMap(g => g.colors))]})`);
      ok(staff.every(g => g.ink[0] >= 35.9 && g.ink[1] >= 35.9 && g.ink[2] <= 576.1 && g.ink[3] <= 756.1), `inside the 0.5 in margins (${[...new Set(staff.map(g => g.ink.map(v => Math.round(v)).join(" ")))].slice(0, 4).join(" | ")})`);
      ok(back[0].text.replace(/\s+/g, " ").includes(PURPOSE), "the printed cover carries the sentence word for word");
      ok(!back.some(g => /Dorothy|Samuel/.test(g.text)), "no resident's name on paper");
    }
    /* names kept: the summaries carry the names */
    await p.check('[data-privacy-choice="fpNames"] input[value="keep"]', { force: true }); await p.waitForTimeout(200);
    await p.click('[data-act="binder-print"]'); await p.waitForTimeout(1500);
    ok(/Dorothy/.test((await sheets(p)).map(s => s.text).join(" ")), "with names kept the summaries carry the names");
    await ctx.close();
  }
  /* ---------- on a phone and in Night Shift ---------- */
  for (const [w, h, night] of [[390, 844, false], [1366, 768, true], [390, 844, true]]) {
    const { ctx, p } = await open(w, h, night, false);
    await toAudit(p);
    const m = await p.evaluate(measure);
    ok(m.small.length === 0 && m.low >= 7 && !m.sideways, `${w}${night ? " night" : ""}: 52 px (${m.small.join(", ") || "all"}), 7:1 (${m.low.toFixed(2)}), no sideways scroll`);
    await ctx.close();
  }
} finally { await browser.close(); srv.close(); }

ok(!foreign.length, `nothing requested from outside the page: ${foreign.slice(0, 3).join(", ")}`);
ok(!errors.length, `no script errors: ${errors.slice(0, 3).join(" | ")}`);
if (notes.length) console.log("note: " + notes.join("; "));
console.log(problems.length ? `survey binder check FAILED: ${problems.length} problem(s), ${passed} passed\n  - ` + problems.slice(0, 30).join("\n  - ") : `survey binder check passed: ${passed} checks (the license gate, the cover's wording, the contents' page numbers read back from the PDF, the four sections in order, 16 pt black, aliases, 52 px and 7:1)`);
process.exit(problems.length ? 1 : missingPdf ? 2 : 0);
