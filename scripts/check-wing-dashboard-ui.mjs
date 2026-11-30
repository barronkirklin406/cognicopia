#!/usr/bin/env node
/* =====================================================================
   The wing dashboard on the Facility Portal's Overview (js/wingDashboard.js), in a real browser on made-up residents and made-up logs:

     the screen    every resident shown, wing by wing (the wing on their profile, "No wing" last), with their room, the last packet, "X of 8" on
                   their profile and this month's sessions; the one who chose another time at the last three sessions carries "Needs attention",
                   nobody else does; the counts at the top and the totals under each wing match the logs that were seeded
     names         aliases by default (no name anywhere on the dashboard); names only when "Keep names" is chosen; the screen alias setting wins
     look          every control 52 px, everything readable at 7:1 by day and in Night Shift, at 1366 x 768 and 390 x 844, no sideways scroll
     the license   viewing is open; "Print the dashboard" opens the license window and prints nothing without a license or a pilot key; with a
                   signed key it prints once, as a staff document (no free packet spent)
     the paper     read back with PyMuPDF: every resident by alias, the flag, 16 pt or larger, pure black, inside the 0.5 in margins, a page number
     nothing else  nothing is requested from outside the page, and no page script fails
   Needs Playwright (and PyMuPDF for the paper). Run: node scripts/check-wing-dashboard-ui.mjs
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
const problems = [], errors = [], foreign = [], notes = []; let passed = 0;
const ok = (c, m) => { if (c) passed++; else problems.push(m); };

const { privateKey, publicKey } = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" });
const pem = privateKey.export({ type: "pkcs8", format: "pem" }), jwk = publicKey.export({ format: "jwk" });
const hx = b => Buffer.from(b, "base64url").toString("hex").padStart(64, "0");
const CFG = fs.readFileSync(path.join(ROOT, "src/config/license.js"), "utf8").replace(/PUBLIC_KEYS: Object\.freeze\(\[[^\]]*\]\)/, `PUBLIC_KEYS: Object.freeze(["04${hx(jwk.x)}${hx(jwk.y)}"])`);
const KEY = issue({ facility: "Maple Court", tier: "annual_facility", until: "2027-10-31", id: "lic_wdash_test" }, pem).token;

const person = (id, name, o = {}) => ({ schema: "cognicopia.residentProfile", version: 2, id, tier1_core: { preferredName: name, alias: o.alias || "", cognitiveTier: 2, unitNumber: o.unit || "", wing: o.wing || "",
  occupation: o.full ? { code: "teacher", label: "Teacher" } : undefined, topHobbies: o.full ? [{ code: "gardening", label: "Gardening" }] : [], topicsToAvoid: { topics: [], eras: [], people: "", places: "", other: "" } },
  tier2_enrichment: o.full ? { birthYear: 1938, hometown: { place: "Scobey, Montana" }, music: { genres: [], artists: ["Patsy Cline"], favoriteSong: "Tennessee Waltz" } } : {},
  tier3_deep: o.full ? { notes: "", comforts: ["a warm blanket"], signatureDish: { name: "Apple pie", ingredients: ["apples"], steps: ["bake"] }, people: [{ name: "Sarah Lee", relationship: { code: "daughter", label: "Daughter" } }] } : { notes: "" } });
const DOT = person("res-dot", "Dorothy", { full: true, unit: "302-B", wing: "Memory Care West" }), SAM = person("res-sam", "Samuel", { unit: "110", wing: "Memory Care West" }),
  RUTH = person("res-ruth", "Ruth", { unit: "204", wing: "Assisted Living East", alias: "Rose" }), WALT = person("res-walt", "Walter", { unit: "12" });
const NAMES = /Dorothy|Samuel|Walter|\bRuth\b/;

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
const measure = new Function(lumJs + `const sec=document.querySelector("#fpDashH").closest("section"),ctl=[...sec.querySelectorAll("button,input,select")].filter(e=>e.offsetParent!==null),
  small=ctl.filter(e=>Math.min(e.getBoundingClientRect().width,e.getBoundingClientRect().height)<(e.type==="radio"||e.type==="checkbox"?20:51.5)).map(e=>e.id||e.value||e.textContent.slice(0,24)),
  q=[...sec.querySelectorAll("*")].filter(e=>e.offsetParent!==null&&[...e.childNodes].some(n=>n.nodeType===3&&n.textContent.trim())).map(e=>{const a=lum(getComputedStyle(e).color),b=lum(bgOf(e));return {r:(Math.max(a,b)+.05)/(Math.min(a,b)+.05),t:e.textContent.trim().slice(0,30)}});
  const low=q.reduce((m,x)=>x.r<m.r?x:m,{r:99,t:""});return {small,low:low.r,lowAt:low.t,n:ctl.length,sideways:document.documentElement.scrollWidth>innerWidth+1}`);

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
/* the profiles and, for each, a record dated today: Samuel chose another time three times in a row; Dorothy took part twice, watched once,
   and had a packet made; Rose (Ruth) chose another time twice, then joined in; Walter has nothing logged */
const seed = async p => {
  await p.evaluate(async l => { const S = window.CogniSecureStore.storage; l.forEach(x => S.setItem("cognicopia_resident_" + x.id, JSON.stringify(x))); await window.CogniSecureStore.flush(); }, [DOT, SAM, RUTH, WALT]);
  await p.reload({ waitUntil: "load" }); await p.waitForTimeout(1500);
  await p.evaluate(async () => {
    const T = window.CogniTracker, d = todayISO(), now = new Date();
    const put = (id, list, packet) => { let t = TrackerUI.read(id); list.forEach(([slot, how]) => { t = T.addEntry(t, { day: d, slot, activity: "Singing together", pillar: "music", participation: how }, now, []).track; }); if (packet) t = T.notePacket(t, { pillars: [], names: ["Memory Lane"], minutes: 20 }, now); TrackerUI.write(t); };
    put("res-sam", [["morning", "declined"], ["afternoon", "declined"], ["evening", "declined"]]);
    put("res-dot", [["morning", "engaged"], ["afternoon", "joined"], ["evening", "watched"]], true);
    put("res-ruth", [["morning", "declined"], ["afternoon", "declined"], ["evening", "joined"]]);
    await window.CogniSecureStore.flush();
  });
  await p.reload({ waitUntil: "load" }); await p.waitForTimeout(1500);
};
const rows = p => p.$$eval(".fp-dash-table tbody tr", rs => rs.map(r => ({ id: r.dataset.dashRow, wing: r.closest("table").dataset.dashWing, cells: [...r.children].map(c => c.textContent.replace(/\s+/g, " ").trim()) })));
const sheets = p => p.evaluate(() => { const root = document.getElementById("printRoot"), keep = root.style.cssText; root.style.cssText = "display:block;position:absolute;left:-10000px;top:0";
  const out = [...root.querySelectorAll(".sheet")].map(s => ({ wd: s.classList.contains("wd-sheet"), text: s.innerText.replace(/\s+/g, " "), box: [s.offsetWidth, s.offsetHeight], clip: (b => b ? b.scrollHeight - b.clientHeight : 0)(s.querySelector(".ads-body")) })); root.style.cssText = keep; return out; });

try {
  /* ---------- the screen, with nothing licensed (viewing is open) ---------- */
  {
    const { ctx, p } = await open(1366, 768, false, false);
    await seed(p);
    ok(await p.locator("#fpDashH").isVisible(), "the Overview shows the wing dashboard without a license");
    const r = await rows(p), by = id => r.find(x => x.id === id) || { cells: [] };
    ok(r.length === 4, `every resident is a row (${r.length})`);
    ok(JSON.stringify([...new Set(r.map(x => x.wing))]) === JSON.stringify(["assisted living east", "memory care west", "none"]), `wings by name with No wing last (${[...new Set(r.map(x => x.wing))]})`);
    const heads = await p.$$eval(".fp-dash-wing", h => h.map(x => x.textContent.trim()));
    ok(heads.join("|") === "Assisted Living East|Memory Care West|No wing", `the wing headings (${heads.join(", ")})`);
    ok(r.filter(x => x.wing === "memory care west").map(x => x.cells[0]).join(",") === "110,302-B", "rooms in order inside a wing");
    ok(/Needs attention/.test(by("res-sam").cells[5]) && r.filter(x => /Needs attention/.test(x.cells[5])).length === 1, "only the resident who chose another time three times in a row needs attention");
    ok(/today/.test(by("res-dot").cells[2]) && /None recorded/.test(by("res-sam").cells[2]), "the last packet: today for Dorothy, none for Samuel");
    ok(by("res-dot").cells[3] === "8 of 8" && by("res-sam").cells[3] === "0 of 8", `profile completeness (${by("res-dot").cells[3]}, ${by("res-sam").cells[3]})`);
    ok(/2 of 3 took part/.test(by("res-dot").cells[4]) && /0 of 3 took part, 3 another time/.test(by("res-sam").cells[4]) && /1 of 3 took part, 2 another time/.test(by("res-ruth").cells[4]) && /Nothing logged/.test(by("res-walt").cells[4]), "this month's sessions for each resident");
    const foot = await p.$$eval(".fp-dash-table tfoot", f => f.map(x => x.textContent.replace(/\s+/g, " ").trim()));
    const west = foot[1] || "";
    ok(/2 residents/.test(west) && /2 of 6 sessions took part/.test(west) && /1 to look in on/.test(west) && /1 with no packet in 7 days/.test(west) && /1 under 3 of 8/.test(west), `the Memory Care West totals add up (${west})`);
    const kpis = await p.$$eval(".fp-dash .fp-kpi", k => k.map(x => [...x.children].map(c => c.textContent.trim()).join(" ").replace(/\s+/g, " ")));
    ok(/^4 Residents/.test(kpis[0]) && /^1 Need attention/.test(kpis[1]) && /^3 No packet in 7 days/.test(kpis[2]) && /^3 of 9 Took part/.test(kpis[3]), `the counts at the top match the seeded logs (${kpis.join(" | ")})`);
    const text = await p.$eval(".fp-dash", e => e.textContent);
    ok(!NAMES.test(text.replace(/Keep names as they are[\s\S]*$/, "")) && /Resident 302-B/.test(text) && /Rose/.test(text), "aliases by default: no name on the dashboard");
    await p.check('.fp-dash [data-privacy-choice="fpNames"] input[value="keep"]', { force: true }); await p.waitForTimeout(400);
    const named = (await rows(p)).map(x => x.cells[1]).join("|");
    ok(/Dorothy/.test(named) && /Samuel/.test(named) && /Walter/.test(named), `names when names are kept (${named})`);
    await p.evaluate(() => { settings.aliasScreen = true; }); await p.check('.fp-dash [data-privacy-choice="fpNames"] input[value="alias"]', { force: true }); await p.check('.fp-dash [data-privacy-choice="fpNames"] input[value="keep"]', { force: true }); await p.waitForTimeout(300);
    ok(!NAMES.test((await rows(p)).map(x => x.cells[1]).join("|")), "when the screen is set to aliases, the dashboard never shows a name");
    await p.evaluate(() => { settings.aliasScreen = false; });
    const m = await p.evaluate(measure);
    ok(m.n >= 4 && m.small.length === 0, `every control is 52 px (${m.n} controls; too small: ${m.small.join(", ") || "none"})`);
    ok(m.low >= 7, `the dashboard reads at 7:1 (${m.low.toFixed(2)} at worst, "${m.lowAt}")`);
    /* without a license: nothing prints */
    const before = await p.evaluate(() => genCount());
    await p.click('[data-act="dash-print"]'); await p.waitForTimeout(500);
    ok(await p.locator("#cgPromoModal").isVisible().catch(() => false) && /wing dashboard/i.test(((await p.locator("#cgPromoModal").textContent().catch(() => "")) || "").replace(/\s+/g, " ")), "without a license, Print the dashboard opens the license window and names it");
    ok(!(await p.evaluate(() => window.__printed)) && (await p.evaluate(() => genCount())) === before, "and prints nothing and spends no free packet");
    await ctx.close();
  }
  /* ---------- with a license: the paper ---------- */
  {
    const { ctx, p } = await open(1366, 768, false, true);
    await seed(p);
    await p.evaluate(async k => { await window.CognicopiaLicense.activate(k); }, KEY).catch(() => {});
    await p.evaluate(() => { location.hash = "#/facility"; }); await p.waitForTimeout(600);
    const before = await p.evaluate(() => genCount());
    await p.check('.fp-dash [data-privacy-choice="fpNames"] input[value="alias"]', { force: true }); await p.waitForTimeout(300);
    await p.click('[data-act="dash-print"]'); await p.waitForTimeout(1500);
    ok((await p.evaluate(() => window.__printed)) === 1, "with a signed key, Print the dashboard opens the print window once");
    ok((await p.evaluate(() => genCount())) === before, "and spends no free packet (a staff document)");
    const sh = await sheets(p), all = sh.map(s => s.text).join(" ");
    ok(sh.length === 3 && sh.every(s => s.wd && s.box[0] === 816 && s.box[1] === 1056), `one US Letter sheet for each of three wings (${sh.length})`);
    ok(["Resident 302-B", "Resident 110", "Rose", "Resident 12"].every(n => all.includes(n)) && !NAMES.test(all), "every resident is on the paper by alias, with no name");
    ok(/Needs attention/.test(sh[1].text) && !/Needs attention/.test(sh[0].text.replace(/“Needs attention”/g, "")), "the flag is printed for the resident who needs it");
    const pdf = path.join(os.tmpdir(), "wing-dashboard-check.pdf");
    await p.emulateMedia({ media: "print" }); fs.writeFileSync(pdf, await p.pdf({ width: "8.5in", height: "11in", printBackground: true, preferCSSPageSize: true })); await p.emulateMedia({ media: "screen" });
    let back = null; try { back = JSON.parse(execFileSync("python3", ["-I", "-c", PY, pdf], { encoding: "utf8", maxBuffer: 1 << 26 })); } catch (e) { notes.push("PyMuPDF could not read the PDF here"); }
    if (!back || back.missing) notes.push("PyMuPDF is not installed for python3: the printed pages were not read back");
    else {
      ok(back.length === 3, `the PDF has the three sheets (${back.length})`);
      ok(back.every((g, i) => new RegExp("Page " + (i + 1) + " of 3").test(g.text) && /Wing dashboard/.test(g.text)), "each page is titled and numbered");
      ok(back.every(g => g.small.length === 0), `no text under 16 pt (${[...new Set(back.flatMap(g => g.small))]})`);
      ok(back.every(g => g.colors.every(c => c === 0)), "pure black on white");
      ok(back.every(g => g.ink[0] >= 35.9 && g.ink[1] >= 35.9 && g.ink[2] <= 576.1 && g.ink[3] <= 756.1), `inside the 0.5 in margins (${[...new Set(back.map(g => g.ink.map(v => Math.round(v)).join(" ")))].join(" | ")})`);
      ok(!back.some(g => NAMES.test(g.text)), "no name in the PDF");
    }
    ok(sh.every(s => s.clip <= 0), `nothing is cut off at the foot of a sheet (${sh.map(s => s.clip)})`);
    /* a full wing: eighteen residents with long rows still fit, a sheet at a time */
    await p.evaluate(async () => {
      const S = window.CogniSecureStore.storage, T = window.CogniTracker, d = todayISO(), now = new Date();
      for (let i = 0; i < 18; i++) {
        const id = "res-full-" + i; S.setItem("cognicopia_resident_" + id, JSON.stringify({ schema: "cognicopia.residentProfile", version: 2, id, tier1_core: { preferredName: "Person " + i, alias: "Neighbor in the long north corridor " + i, unitNumber: String(1000 + i) + "-B", wing: "North Wing of the Garden Building", topHobbies: [] }, tier2_enrichment: {}, tier3_deep: { notes: "" } }));
        let t = TrackerUI.read(id); ["morning", "afternoon", "evening"].forEach(slot => { t = T.addEntry(t, { day: d, slot, activity: "Walk", participation: "declined" }, now, []).track; }); TrackerUI.write(t);
      }
      await window.CogniSecureStore.flush();
    });
    await p.reload({ waitUntil: "load" }); await p.waitForTimeout(1500);
    await p.click('[data-act="dash-print"]'); await p.waitForTimeout(1500);
    const full = await sheets(p);
    ok(full.length >= 6 && full.every(s => s.clip <= 0 && s.box[1] === 1056), `a wing of eighteen long rows prints on more sheets with nothing cut off (${full.length} sheets; cut: ${full.map(s => s.clip).filter(c => c > 0).join(", ") || "none"})`);
    await ctx.close();
  }
  /* ---------- on a phone and in Night Shift ---------- */
  for (const [w, h, night] of [[390, 844, false], [1366, 768, true], [390, 844, true]]) {
    const { ctx, p } = await open(w, h, night, false);
    await seed(p);
    const m = await p.evaluate(measure);
    ok(m.small.length === 0 && m.low >= 7, `${w}${night ? " night" : ""}: 52 px (${m.small.join(", ") || "all"}), 7:1 (${m.low.toFixed(2)}, "${m.lowAt}")`);
    ok(!m.sideways, `${w}${night ? " night" : ""}: no sideways scroll of the page`);
    await ctx.close();
  }
} finally { await browser.close(); srv.close(); }

ok(!foreign.length, `nothing requested from outside the page: ${foreign.slice(0, 3).join(", ")}`);
ok(!errors.length, `no script errors: ${errors.slice(0, 3).join(" | ")}`);
if (notes.length) console.log("note: " + notes.join("; "));
console.log(problems.length ? `wing dashboard ui check FAILED: ${problems.length} problem(s), ${passed} passed\n  - ` + problems.slice(0, 30).join("\n  - ") : `wing dashboard ui check passed: ${passed} checks (every resident by wing, the flag, the totals, aliases, 52 px and 7:1 by day and night at two widths, the license gate, the paper)`);
process.exit(problems.length ? 1 : 0);
