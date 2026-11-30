#!/usr/bin/env node
/* =====================================================================
   "Pages they love (first in every packet)" on the resident profile (profile.html, Step 5), in a real browser.

     tiles      one star tile for each packet page kind of src/engine/ClinicalMatrix.js (tools include "packet", staff pages left
                out), labelled with the kind's plain name, no emoji
     keyboard   a tile is starred from the keyboard (Tab to it, Space)
     saves      two starred kinds are saved as tier1_core.favoritePages [{ code, label }] and come back, starred, after a reload
     four       at most four: with four starred the rest cannot be starred, and the count says to unstar one; a fifth is refused
     stage      a kind not made at the stage ticked in Step 4 is disabled with a plain reason; one starred before the stage changed
                is unstarred, with a note; the kinds that can be starred come first
     older      a profile saved before this change opens and saves with no favoritePages added; a plain code string is read too
     fingers    every tile at least 52 px tall and wide; every word in the section at 7:1 by day and in Night Shift, at 1366 x 768
                and 390 x 844, with no sideways scroll
     private    nothing requested from outside the page, no script errors
   Made-up people only. Needs Playwright. Run: node scripts/check-profile-favorites-ui.mjs
   ===================================================================== */
import fs from "fs";
import path from "path";
import vm from "vm";
import { loadPlaywright, serve, agreeToDialogs, ROOT } from "./lib/browser.mjs";

const { chromium } = loadPlaywright();
const { srv, base } = await serve();
const browser = await chromium.launch();
const problems = [], errors = [], foreign = []; let passed = 0;
const ok = (c, m) => { if (c) passed++; else problems.push(m); };

/* the kinds the page should offer, read from the stage rules themselves */
const vctx = vm.createContext({ console }); vctx.globalThis = vctx; vctx.window = vctx;
vm.runInContext(fs.readFileSync(path.join(ROOT, "src/engine/ClinicalMatrix.js"), "utf8"), vctx);
const CM = vctx.CognicopiaClinicalMatrix;
const KINDS = CM.ACTIVITIES.filter(a => a.tools.includes("packet") && a.domain !== "staff").map(a => ({ id: a.id, name: a.name }));
const NAME = Object.fromEntries(KINDS.map(k => [k.id, k.name]));
const EMOJI = /\p{Extended_Pictographic}/u;

async function open(w, h, night) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, serviceWorkers: "block" });
  await ctx.addInitScript(n => { try { localStorage.setItem("cognicopia_eula_accepted", "true"); if (n) localStorage.setItem("cognicopia_night_shift", "1"); } catch (e) { /* ignore */ } }, !!night);
  const p = await ctx.newPage(); await agreeToDialogs(p);
  p.on("pageerror", e => errors.push(e.message)); p.on("console", m => { if (m.type() === "error") errors.push("console: " + m.text().slice(0, 160)); });
  p.on("request", r => { const u = r.url(); if (!u.startsWith(base) && !/^(data|blob|about):/.test(u)) foreign.push(u); });
  return { ctx, p };
}
const load = async (p, q) => { await p.goto(base + "profile.html" + (q || ""), { waitUntil: "load" }); await p.waitForSelector("#rapName"); await p.waitForTimeout(1100); };
/* move to a step the way a person does: Next until it is reached, a done step's own button to go back */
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
const setTier = async (p, t) => { await go(p, 4); await p.click(`label:has(> input[name="tier"][value="${t}"])`); await p.waitForTimeout(150); await go(p, 5); };
const starred = p => p.$$eval('#rapFavTiles input[name="favoritePages"]:checked', e => e.map(x => x.value));
const tile = (p, code) => p.locator(`#rapFavTiles label:has(> input[value="${code}"])`);
const saved = (p, id) => p.evaluate(i => JSON.parse(window.CogniSecureStore.storage.getItem("cognicopia_resident_" + i)), id);
const residentIds = p => p.evaluate(() => { const s = window.CogniSecureStore.storage, out = []; for (let i = 0; i < s.length; i++) { const k = s.key(i); if (/^cognicopia_resident_res-/.test(k)) out.push(k.slice(20)); } return out; });
const save = async p => { await go(p, 6); await p.evaluate(() => document.getElementById("rapNext").click()); await p.waitForTimeout(1300); };

/* every word in a box at 7:1 against what is really behind it (translucent fills composited down to the first opaque one), and every
   tile at least 52 px */
const measure = (p, sel) => p.evaluate(s => {
  const rgba = c => { const m = (c.match(/[\d.]+/g) || []).map(Number); return { r: m[0] || 0, g: m[1] || 0, b: m[2] || 0, a: m.length > 3 ? m[3] : (m.length ? 1 : 0) }; };
  const lum = c => [c.r, c.g, c.b].map(v => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }).reduce((s, v, i) => s + v * [.2126, .7152, .0722][i], 0);
  const behind = el => {
    const layers = [];
    for (let e = el; e; e = e.parentElement) { const c = rgba(getComputedStyle(e).backgroundColor); if (c.a > 0) { layers.push(c); if (c.a >= 1) break; } }
    let out = { r: 255, g: 255, b: 255 };
    if (!layers.length || layers[layers.length - 1].a < 1) layers.push({ r: 255, g: 255, b: 255, a: 1 });
    for (let i = layers.length - 1; i >= 0; i--) { const l = layers[i]; out = { r: l.r * l.a + out.r * (1 - l.a), g: l.g * l.a + out.g * (1 - l.a), b: l.b * l.a + out.b * (1 - l.a) }; }
    return out;
  };
  const box = document.querySelector(s), small = [], low = []; let texts = 0, least = 99;
  if (!box) return { small: ["missing " + s], low, n: 0 };
  const tiles = box.querySelectorAll(".rap-fav");
  tiles.forEach(el => { const r = el.getBoundingClientRect(); if (r.height < 52 || r.width < 52) small.push(`${Math.round(r.width)}x${Math.round(r.height)} ${el.textContent.trim().slice(0, 20)}`); });
  box.querySelectorAll("*").forEach(el => {
    if (![...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) return; const r = el.getBoundingClientRect(); if (!r.width || !r.height) return;
    const cs = getComputedStyle(el), fg = rgba(cs.color), bg = behind(el), f = { r: fg.r * fg.a + bg.r * (1 - fg.a), g: fg.g * fg.a + bg.g * (1 - fg.a), b: fg.b * fg.a + bg.b * (1 - fg.a) };
    let op = 1; for (let e = el; e; e = e.parentElement) op *= Number(getComputedStyle(e).opacity);
    const a = lum(f), b = lum(bg), ratio = (Math.max(a, b) + .05) / (Math.min(a, b) + .05); texts++; least = Math.min(least, ratio);
    if (ratio < 7 || op < 1) low.push(`${ratio.toFixed(2)}${op < 1 ? " opacity " + op : ""} "${el.textContent.trim().slice(0, 24)}"`);
  });
  return { small, low, n: tiles.length, texts, least: Math.round(least * 100) / 100 };
}, sel);

try {
  const A = await open(1366, 900);
  let p = A.p;
  await load(p);
  await p.fill("#rapName", "Ruth Example"); await p.fill("#rapBorn", "1940");
  await setTier(p, 2);
  /* ----- the tiles ----- */
  const tiles = await p.$$eval("#rapFavTiles .rap-fav", e => e.map(x => ({ code: x.querySelector("input").value, name: x.querySelector(".rap-fav-name").textContent, text: x.textContent, svg: !!x.querySelector("svg.rap-star[aria-hidden=true]") })));
  ok(tiles.length === KINDS.length && tiles.every(t => NAME[t.code] === t.name), `one tile for each packet page kind, by its plain name (${tiles.length} of ${KINDS.length})`);
  ok(!tiles.some(t => t.code === "notes" || t.code === "facsupport"), "staff pages are not offered");
  ok(tiles.every(t => t.svg && !EMOJI.test(t.text) && !/[★☆]/.test(t.text)), "each star is a drawn picture, never an emoji or a star character");
  ok(/Pages they love \(first in every packet\)/.test(await p.textContent("#rapFavs legend")), "the section is called Pages they love (first in every packet)");
  /* ----- star two from the keyboard ----- */
  for (const code of ["lyric", "hybrid"]) { await p.focus(`#rapFavTiles input[value="${code}"]`); await p.keyboard.press("Space"); await p.waitForTimeout(80); }
  ok((await starred(p)).join() === "lyric,hybrid", `two kinds starred from the keyboard (${await starred(p)})`);
  ok(/2 of 4 starred/.test(await p.textContent("#rapFavCount")), "the count says 2 of 4");
  ok(await tile(p, "hybrid").evaluate(l => getComputedStyle(l.querySelector(".rap-star")).fill !== "none"), "a starred tile's star is filled");
  await save(p);
  const ids = await residentIds(p); ok(ids.length === 1, `one resident saved (${ids})`);
  const id = ids[0], s1 = await saved(p, id);
  ok(JSON.stringify(s1.tier1_core.favoritePages) === JSON.stringify([{ code: "lyric", label: "Finish the line" }, { code: "hybrid", label: "Trace and talk" }]), `saved as tier1_core.favoritePages [{code,label}] (${JSON.stringify(s1.tier1_core.favoritePages)})`);
  ok(await p.$eval("#rapGlance", e => /Pages they love/.test(e.textContent) && /Finish the line, Trace and talk/.test(e.textContent)), "At a glance lists them");
  const read = await p.evaluate(x => window.CogniResident.person(x).favoritePages, s1);
  ok(read.join() === "lyric,hybrid", `the one reader gives the codes (${read})`);
  /* ----- reload: they come back ----- */
  await load(p, "?edit=" + encodeURIComponent(id)); await go(p, 5);
  ok((await starred(p)).join() === "lyric,hybrid" && /2 of 4 starred/.test(await p.textContent("#rapFavCount")), `after a reload the two are starred again (${await starred(p)})`);
  /* ----- the stage ----- */
  ok(!(await p.$eval('#rapFavTiles input[value="wordsearch"]', b => b.disabled)), "at the middle stage a word search can be starred");
  await tile(p, "wordsearch").click(); await p.waitForTimeout(80);
  ok((await starred(p)).includes("wordsearch"), "and is starred");
  await setTier(p, 3);
  const ws = await p.$eval('#rapFavTiles input[value="wordsearch"]', b => ({ dis: b.disabled, on: b.checked, why: b.closest("label").querySelector(".rap-fav-why").textContent, desc: document.getElementById(b.getAttribute("aria-describedby")).textContent }));
  ok(ws.dis && !ws.on && /Not made at the late stage: it is for the early and middle stages\./.test(ws.why) && ws.desc === ws.why, `at the late stage a word search is disabled, with the reason read with it (${JSON.stringify(ws)})`);
  ok(/Word search was unstarred: not made at the late stage\./.test(await p.textContent("#rapFavNote")), `the star it had is taken off, with a note (${await p.textContent("#rapFavNote")})`);
  const off = await p.$$eval("#rapFavTiles .rap-fav", e => e.filter(x => x.querySelector("input").disabled).map(x => x.querySelector("input").value));
  const lateOff = KINDS.filter(k => !CM.allowed(3, k.id, "packet")).map(k => k.id);
  ok(off.slice().sort().join() === lateOff.slice().sort().join(), `exactly the kinds the stage rules keep from the late stage are disabled (${off.length} of ${lateOff.length})`);
  const order = await p.$$eval("#rapFavTiles .rap-fav", e => e.map(x => ({ off: x.querySelector("input").disabled, top: x.getBoundingClientRect().top })));
  ok(Math.max(...order.filter(o => !o.off).map(o => o.top)) <= Math.min(...order.filter(o => o.off).map(o => o.top)), "the kinds that can be starred come first");
  /* ----- four at most ----- */
  for (const code of ["mandala", "color"]) { await tile(p, code).click(); await p.waitForTimeout(80); }
  ok((await starred(p)).length === 4 && /4 of 4 starred\. Unstar one to choose another\./.test(await p.textContent("#rapFavCount")), `four starred, and the count says to unstar one (${await p.textContent("#rapFavCount")})`);
  const fifth = await p.$eval('#rapFavTiles input[value="talk"]', b => b.disabled);
  await tile(p, "talk").click({ force: true }); await p.waitForTimeout(80);
  await p.evaluate(() => document.querySelector('#rapFavTiles input[value="talk"]').click()); await p.waitForTimeout(80);
  ok(fifth && !(await starred(p)).includes("talk") && (await starred(p)).length === 4, `a fifth star is refused (${await starred(p)})`);
  await tile(p, "mandala").click(); await p.waitForTimeout(80);
  ok(!(await p.$eval('#rapFavTiles input[value="talk"]', b => b.disabled)), "unstarring one lets another be chosen");
  await tile(p, "mandala").click(); await p.waitForTimeout(80);
  await save(p);
  const s2 = await saved(p, id);
  ok(s2.tier1_core.favoritePages.length === 4 && s2.tier1_core.favoritePages.map(x => x.code).join() === "lyric,color,mandala,hybrid" && s2.tier1_core.favoritePages.every(x => x.label === NAME[x.code]), `saved with four, each with its plain name (${JSON.stringify(s2.tier1_core.favoritePages)})`);
  ok(s2.tier1_core.cognitiveTier === 3 && !s2.tier1_core.favoritePages.some(x => !CM.allowed(3, x.code, "packet")), "none of them a kind the late stage does not make");

  /* ----- an older profile, and one with a plain code ----- */
  const OLD = { schema: "cognicopia.residentProfile", version: 2, id: "res-old-fav", createdAt: "2026-09-01T10:00:00Z", updatedAt: "2026-09-01T10:00:00Z",
    tier1_core: { preferredName: "Albert Sample", cognitiveTier: 2, topHobbies: [], printNeeds: {}, topicsToAvoid: { topics: [], eras: [], people: "", places: "", other: "" }, difficulty: { level: 3 } },
    tier2_enrichment: { birthYear: 1933 }, tier3_deep: { notes: "Likes the radio.", people: [] } };
  const PLAIN = JSON.parse(JSON.stringify(OLD)); PLAIN.id = "res-plain-fav"; PLAIN.tier1_core.preferredName = "Bea Sample"; PLAIN.tier1_core.favoritePages = ["hybrid", { code: "talk", label: "Conversation starters" }];
  await p.evaluate(list => { list.forEach(x => window.CogniSecureStore.storage.setItem("cognicopia_resident_" + x.id, JSON.stringify(x))); return window.CogniSecureStore.flush(); }, [OLD, PLAIN]);
  await load(p, "?edit=res-old-fav"); await go(p, 5);
  ok((await starred(p)).length === 0 && /0 of 4 starred/.test(await p.textContent("#rapFavCount")), "an older profile opens with nothing starred");
  await save(p);
  const o2 = await saved(p, "res-old-fav");
  ok(!("favoritePages" in o2.tier1_core) && o2.tier3_deep.notes === "Likes the radio." && o2.createdAt === OLD.createdAt, "and saves with no favoritePages added, losing nothing");
  await load(p, "?edit=res-plain-fav"); await go(p, 5);
  ok((await starred(p)).join() === "talk,hybrid", `a plain code string is read as well as {code,label} (${await starred(p)})`);
  await A.ctx.close();

  /* ----- fingers and eyes ----- */
  for (const [vw, vh, night] of [[1366, 768, false], [390, 844, false], [1366, 768, true], [390, 844, true]]) {
    const c = await open(vw, vh, night); await load(c.p); await c.p.fill("#rapName", "Cora Example"); await setTier(c.p, 3);
    await tile(c.p, "hybrid").click(); await c.p.waitForTimeout(100);
    await c.p.$eval("#rapFavs", e => e.scrollIntoView());
    const m = await measure(c.p, "#rapFavs"), side = await c.p.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1);
    const label = `${vw}${night ? " night" : ""}`; console.log(`  ${label}: ${m.texts} words measured, the least ${m.least}:1`);
    ok(m.n === KINDS.length && !m.small.length, `${label}: every tile is at least 52 px${m.small.length ? " (" + m.small.slice(0, 3).join(", ") + ")" : ""}`);
    ok(m.texts > KINDS.length && !m.low.length, `${label}: every word in the section reads at 7:1, a disabled tile too (${m.texts} measured, the least ${m.least}:1)${m.low.length ? " (" + m.low.slice(0, 4).join(", ") + ")" : ""}`);
    ok(!side, `${label}: no sideways scroll`);
    await c.ctx.close();
  }
} finally { await browser.close(); srv.close(); }

ok(!foreign.length, `nothing requested from outside the page: ${foreign.slice(0, 3).join(", ")}`);
ok(!errors.length, `no script errors: ${errors.slice(0, 3).join(" | ")}`);
console.log(problems.length ? `profile favourites check FAILED: ${problems.length} problem(s), ${passed} passed\n  - ` + problems.join("\n  - ")
  : `profile favourites check passed: ${passed} checks in a real browser (a star tile for each packet page kind, starred from the keyboard, saved as {code,label} and back after a reload, four at most, the stage's kinds disabled with a reason, older profiles untouched, 52 px and 7:1 by day and in Night Shift)`);
process.exit(problems.length ? 1 : 0);
