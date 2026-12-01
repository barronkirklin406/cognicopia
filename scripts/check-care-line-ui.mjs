#!/usr/bin/env node
/* =====================================================================
   The care-plan line on the resident profile (profile.html, "At a glance" in Step 6), in a real browser.

     model      a made-up resident filled in through the form: the read-only line is exactly what js/activityDocs.js careLine makes
                in Node from the saved profile (scripts/check-care-line.mjs proves that model), and it says what was filled in,
                without the person who has passed away, the hymn (religion is avoided) or the typed name to avoid
     follows    ticking another pastime changes the line; a new resident with only a name gets the thin line, THIN word for word
     copy       "Copy the care-plan line" puts the line on the clipboard and says so; when the browser refuses the clipboard,
                the line is selected and the status says how to copy it by keyboard; no pop-up either way
     fingers    the button is at least 52 px tall and wide; the words read at 7:1 by day and in Night Shift; at 390 x 844 nothing
                scrolls sideways
     private    nothing requested from outside the page, no script errors
   Made-up people only. Needs Playwright. Run: node scripts/check-care-line-ui.mjs
   ===================================================================== */
import fs from "fs";
import path from "path";
import vm from "vm";
import { loadPlaywright, serve, agreeToDialogs, ROOT } from "./lib/browser.mjs";

const { chromium } = loadPlaywright();
const { srv, base } = await serve();
const browser = await chromium.launch();
const problems = [], errors = [], foreign = [], dialogs = []; let passed = 0;
const ok = (c, m) => { if (c) passed++; else problems.push(m); };

/* the Node model: the same files the page loads */
const vctx = vm.createContext({ console }); vctx.globalThis = vctx; vctx.window = vctx;
for (const f of ["src/engine/ClinicalMatrix.js", "js/residentContext.js", "js/stageLabels.js", "js/activityDocs.js"]) vm.runInContext(fs.readFileSync(path.join(ROOT, f), "utf8"), vctx, { filename: f });
const R = vctx.CogniResident, D = vctx.CogniActivityDocs;
const model = prof => { const who = R.person(prof); return D.careLine(who, { stagePhrase: vctx.CogniStage.phrase, match: R.avoidMatcher(who.avoid.words) }).text; };

async function open(w, h, night, clip) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: "block", permissions: clip ? ["clipboard-read", "clipboard-write"] : [] });
  await ctx.addInitScript(n => { try { localStorage.setItem("cognicopia_eula_accepted", "true"); if (n) localStorage.setItem("cognicopia_night_shift", "1"); } catch (e) { /* ignore */ } }, !!night);
  const p = await ctx.newPage(); await agreeToDialogs(p);
  p.on("pageerror", e => errors.push(e.message)); p.on("console", m => { if (m.type() === "error") errors.push("console: " + m.text().slice(0, 160)); });
  p.on("dialog", d => { dialogs.push(d.type()); d.dismiss().catch(() => {}); });
  p.on("request", r => { const u = r.url(); if (!u.startsWith(base) && !/^(data|blob|about):/.test(u)) foreign.push(u); });
  await p.goto(base + "profile.html", { waitUntil: "load" }); await p.waitForSelector("#rapName"); await p.waitForTimeout(1100);
  return { ctx, p };
}
async function go(p, n) {
  for (let i = 0; i < 9; i++) {
    const at = await p.evaluate(() => +document.querySelector('#rapSteps button[aria-current="step"]').getAttribute("data-go"));
    if (at === n) return;
    if (at < n && await p.evaluate(k => document.querySelector('[data-go="' + k + '"]').disabled, n)) await p.evaluate(() => document.getElementById("rapNext").click());
    else await p.evaluate(k => document.querySelector('[data-go="' + k + '"]').click(), n);
    await p.waitForTimeout(250);
  }
  throw new Error("the form would not move to step " + n);
}
const tick = (p, name, value) => p.click(`label:has(> input[name="${name}"][value="${value}"])`);
const line = p => p.$eval("#rapCareLine", e => e.value);
const measure = (p, sel) => p.evaluate(s => {
  const rgba = c => { const m = (c.match(/[\d.]+/g) || []).map(Number); return { r: m[0] || 0, g: m[1] || 0, b: m[2] || 0, a: m.length > 3 ? m[3] : (m.length ? 1 : 0) }; };
  const lum = c => [c.r, c.g, c.b].map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }).reduce((t, v, i) => t + v * [.2126, .7152, .0722][i], 0);
  const behind = el => {
    const layers = [];
    for (let e = el; e; e = e.parentElement) { const c = rgba(getComputedStyle(e).backgroundColor); if (c.a > 0) { layers.push(c); if (c.a >= 1) break; } }
    if (!layers.length || layers[layers.length - 1].a < 1) layers.push({ r: 255, g: 255, b: 255, a: 1 });
    let out = { r: 255, g: 255, b: 255 };
    for (let i = layers.length - 1; i >= 0; i--) { const l = layers[i]; out = { r: l.r * l.a + out.r * (1 - l.a), g: l.g * l.a + out.g * (1 - l.a), b: l.b * l.a + out.b * (1 - l.a) }; }
    return out;
  };
  const box = document.querySelector(s), low = []; let texts = 0, least = 99;
  const one = el => { const cs = getComputedStyle(el), fg = rgba(cs.color), bg = behind(el), f = { r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a) };
    const a = lum(f), b = lum(bg), ratio = (Math.max(a, b) + .05) / (Math.min(a, b) + .05); texts++; least = Math.min(least, ratio); if (ratio < 7) low.push(`${ratio.toFixed(2)} "${(el.value || el.textContent).trim().slice(0, 24)}"`); };
  box.querySelectorAll("*").forEach(el => { const r = el.getBoundingClientRect(); if (!r.width || !r.height) return; if (el.tagName === "TEXTAREA" || [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) one(el); });
  return { low, texts, least: Math.round(least * 100) / 100 };
}, sel);

try {
  const A = await open(1366, 900, false, true);
  const p = A.p;
  /* ----- a made-up resident, filled in through the form ----- */
  await p.fill("#rapName", "Walter Sample"); await p.fill("#rapBorn", "1936");
  await go(p, 2); await p.selectOption("#rapJob", "farmer"); await p.fill("#rapTown", "Scobey, Montana");
  await go(p, 3);
  await tick(p, "hobbies", "fishing"); await tick(p, "hobbies", "cards");
  await p.selectOption("#rapGenre1", "country"); await p.fill("#rapArtist1", "Patsy Cline"); await p.fill("#rapSong", "Tennessee Waltz");
  await p.click("#rapAddPerson"); await p.waitForTimeout(150);
  await p.fill('#rapPeople .rap-person [data-person="name"]', "Harold Example"); await p.selectOption('#rapPeople .rap-person [data-person="rel"]', "brother");
  await p.check('#rapPeople .rap-person [data-person="passed"]');
  await go(p, 4);
  await tick(p, "avoidTopics", "religion"); await p.fill("#rapAvoidPeople", "Tom Sample");
  await p.click('label:has(> input[name="tier"][value="2"])');
  await go(p, 6);
  await p.click("#rapMore > summary"); await p.waitForTimeout(150);
  await tick(p, "comforts", "warm-tea"); await tick(p, "comforts", "hymn"); await p.waitForTimeout(150);
  const before = await line(p);
  ok(await p.$eval("#rapCareLine", e => e.readOnly && !e.name), "the line is read-only and is not part of the saved form");
  ok(/^Walter Sample enjoys card games and fishing\. Music: country and western, such as Patsy Cline; a favorite song is “Tennessee Waltz”\. Former work: Farmer or rancher\. Cognicopia pages are made for the middle stage, as set by the care team\. Comforts that help: warm tea\. Steer around: religion and 1 other thing listed on the profile\.$/.test(before), `the line says what was filled in: ${before}`);
  ok(!/Harold|hymn|prayer|Tom/.test(before), "never the brother who has passed away, the hymn (religion is avoided) or the name typed to avoid");
  /* save, and the Node model of the saved profile gives the same words */
  await p.evaluate(() => document.getElementById("rapNext").click()); await p.waitForTimeout(1400);
  const prof = await p.evaluate(() => { const s = window.CogniSecureStore.storage; for (let i = 0; i < s.length; i++) { const k = s.key(i); if (/^cognicopia_resident_res-/.test(k)) return JSON.parse(s.getItem(k)); } return null; });
  ok(prof && model(prof) === await line(p) && model(prof) === before, `the line matches the Node model of the saved profile (${prof ? model(prof).slice(0, 60) : "nothing saved"})`);
  /* ----- it follows the form ----- */
  await go(p, 3); await tick(p, "hobbies", "gardening"); await go(p, 6); await p.waitForTimeout(150);
  const after = await line(p);
  ok(after !== before && /enjoys gardening, card games and fishing\./.test(after), `ticking another pastime changes the line: ${after.slice(0, 80)}`);
  /* ----- copy ----- */
  ok(/Copy the care-plan line/.test(await p.textContent("#rapCareCopy")), "the button says Copy the care-plan line");
  ok(/For your care plan or EHR notes\. Read it before you paste it; the care team's assessment comes first\. Nothing is sent anywhere\./.test(await p.textContent("#rapCareHint")), "the hint says to read it first, that the assessment comes first, and that nothing is sent");
  await p.click("#rapCareCopy"); await p.waitForTimeout(300);
  ok(await p.evaluate(() => navigator.clipboard.readText()) === after, "Copy puts the line on the clipboard, word for word");
  ok(/^Copied\./.test(await p.textContent("#rapCareStatus")) && await p.$eval("#rapCareStatus", e => e.getAttribute("role") === "status"), `and says so in a status line (${await p.textContent("#rapCareStatus")})`);
  await p.evaluate(() => { Object.defineProperty(navigator, "clipboard", { value: { writeText: () => Promise.reject(new Error("denied")) }, configurable: true }); document.execCommand = () => false; });
  await p.click("#rapCareCopy"); await p.waitForTimeout(300);
  const fb = await p.evaluate(() => ({ status: document.getElementById("rapCareStatus").textContent, active: document.activeElement && document.activeElement.id, sel: (() => { const t = document.getElementById("rapCareLine"); return t.selectionEnd - t.selectionStart === t.value.length; })() }));
  ok(/Select the line and copy it with your keyboard/.test(fb.status) && fb.active === "rapCareLine" && fb.sel, `when the browser refuses, the line is selected and the status says how to copy it (${JSON.stringify(fb)})`);
  const btn = await p.$eval("#rapCareCopy", e => { const r = e.getBoundingClientRect(); return { w: r.width, h: r.height }; });
  ok(btn.h >= 52 && btn.w >= 52, `the button is at least 52 px (${Math.round(btn.w)} x ${Math.round(btn.h)})`);
  await A.ctx.close();

  /* ----- a new resident with only a name: the thin line ----- */
  const B = await open(1366, 900, false, false);
  await B.p.fill("#rapName", "Ivy Example"); await go(B.p, 4); await B.p.click('label:has(> input[name="tier"][value="3"])'); await go(B.p, 6);
  const thin = await line(B.p);
  ok(thin === "Few personal details are recorded for Ivy Example yet. Cognicopia pages are made for the late stage, as set by the care team. " + D.THIN, `a resident with only a name gets the thin line, THIN word for word: ${thin}`);
  await B.ctx.close();

  /* ----- fingers and eyes ----- */
  for (const [vw, vh, night] of [[1366, 768, false], [390, 844, false], [1366, 768, true], [390, 844, true]]) {
    const c = await open(vw, vh, night, false);
    await c.p.fill("#rapName", "Cora Example"); await go(c.p, 3); await tick(c.p, "hobbies", "baking"); await go(c.p, 6);
    await c.p.$eval(".rap-care", e => e.scrollIntoView({ block: "center" }));
    const m = await measure(c.p, ".rap-care"), side = await c.p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    const b = await c.p.$eval("#rapCareCopy", e => { const r = e.getBoundingClientRect(); return Math.min(r.width, r.height); });
    const whole = await c.p.$eval("#rapCareLine", e => e.scrollHeight <= e.clientHeight + 2);
    const label = `${vw}${night ? " night" : ""}`;
    ok(m.texts >= 4 && !m.low.length, `${label}: the label, hint, line and button read at 7:1 (${m.texts} measured, the least ${m.least}:1${m.low.length ? "; " + m.low.slice(0, 3).join(", ") : ""})`);
    ok(b >= 52 && !side && whole, `${label}: the button is 52 px, the whole line shows in its box, nothing scrolls sideways`);
    await c.ctx.close();
  }
} finally { await browser.close(); srv.close(); }

ok(!dialogs.length, `no browser pop-up (${dialogs.join(", ")})`);
ok(!foreign.length, `nothing requested from outside the page: ${foreign.slice(0, 3).join(", ")}`);
ok(!errors.length, `no script errors: ${errors.slice(0, 3).join(" | ")}`);
console.log(problems.length ? `care-plan line UI check FAILED: ${problems.length} problem(s), ${passed} passed\n  - ` + problems.join("\n  - ")
  : `care-plan line UI check passed: ${passed} checks in a real browser (the line matches the Node model, follows the form, copies to the clipboard or is selected for the keyboard, 52 px, 7:1 by day and in Night Shift, no sideways scroll at 390 px)`);
process.exit(problems.length ? 1 : 0);
