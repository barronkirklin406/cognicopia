#!/usr/bin/env node
/* =====================================================================
   The Deep Packet Customization panel of the reminiscence engine (js/reminiscence-engine.js), in the packet tool's form (packet.html),
   in a real browser (Playwright), with the packets it feeds read back from real PDFs with PyMuPDF (exit code 2 where either is missing).

   What changed (November 23, 2026, the owner's decisions): the agents' own three-page "Preview Packet" button (#previewPacketBtn and its
   window) was removed, since Generate's print preview shows the real pages; the panel stays in the form and its answers now feed Generate
   (packet.html readForm -> withDeep). So this check no longer drives that preview (its summary chips, its page-1 fit, its word search grid,
   its staff notes on page 2, "Make a different version"); it proves what the panel now does to the packet Generate makes. Made-up people only.

     panel      "Deep Packet Customization" sits in the packet form, closed until opened, every control 52 px or taller, every field has
                a label, three parts on by default, no "Make a different version" (Generate makes a new packet every click)
     clear      "Clear these fields" empties the fields, puts the memory focus back to mixed and ticks every part again
     staff      a staff note typed in the panel prints on the Staff Companion Sheet under "Notes from staff:", and on no page that carries
                the resident banner ("PREPARED ESPECIALLY FOR" or "MADE FOR:")
     keep-off   a word on the keep-off list, typed in a panel field, is on no resident page (the agents' sheet is checked as well)
     words      a word typed in "Extra words for the word search" (ORCHARD) is in a word search page's word list (Today, word search only)
     untick     unticking "A word search from their own words" leaves no word search page in a Week packet, even with every kind of word
                search ticked in the activities
     saved      nothing typed in the panel is written to the browser's storage, even after a packet is made
     all        no script error and no request outside the site
     printout   the agents' sheet (js/print-preview-modal.js, still used by js/todays-packet.js) is three Letter pages with every field full,
                and its word search squares stay square in print
     colors     every piece of text in the panel is 7:1 or better, in daylight and Night Shift
     phone      the panel fits a 390 px screen with no sideways scroll
   ===================================================================== */
import fs from "fs";
import os from "os";
import path from "path";
import { spawnSync } from "child_process";
import { loadPlaywright, serve, agreed, agreeToDialogs, chooseResident, makePacket } from "./lib/browser.mjs";

let passed = 0; const problems = [];
const ok = (c, m) => { if (c) passed++; else problems.push(m); };
const { chromium } = loadPlaywright();
const { srv, base } = await serve();
const browser = await chromium.launch();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cg-reminiscence-"));
const FIELDS = { goes: "Peggy", born: "1938", town: "Cedar Falls", state: "Iowa", job: "schoolteacher", spouse: "Walter", kids: "Susan, Tom", pets: "Biscuit", hobbies: "gardening, old radio music", favs: "Sunday radio programs" };

/* every page of a PDF as text */
const PY = `
import sys, json
try:
    import pymupdf as fitz
except Exception:
    import fitz
doc = fitz.open(sys.argv[1])
print(json.dumps([{"n": i + 1, "text": pg.get_text()} for i, pg in enumerate(doc)]))
`;
const readPdf = (f) => { const r = spawnSync(process.env.PYTHON || "python3", ["-I", "-c", PY, f], { encoding: "utf8", timeout: 120000, maxBuffer: 1 << 27 }); try { return JSON.parse(r.stdout); } catch (e) { return null; } };
const flat = (t) => t.replace(/\s+/g, " ");
const isStaff = (x) => /^(For Staff|Answer Key)/.test(x.text.trim());
const isResident = (x) => /PREPARED ESPECIALLY FOR|MADE FOR:/.test(x.text);

try {
  async function open(opts = {}) {
    const ctx = await browser.newContext({ viewport: opts.viewport || { width: 1366, height: 900 }, serviceWorkers: "block", acceptDownloads: true, timezoneId: "America/Chicago" }); await agreed(ctx);
    await ctx.addInitScript((night) => { try { if (night) localStorage.setItem("cognicopia_night_shift", "1"); } catch (x) { /* ignore */ } }, !!opts.night);
    const p = await ctx.newPage(), errs = [], outside = []; await agreeToDialogs(p);
    p.on("pageerror", (e) => errs.push(String(e).slice(0, 160)));
    p.on("request", (r) => { if (!r.url().startsWith(base) && !/^(data|blob|about):/.test(r.url())) outside.push(r.url()); });
    await p.goto(base + "packet.html"); await p.waitForTimeout(800); await p.evaluate(() => { window.print = () => {}; }); await ready(p);
    return { ctx, p, errs, outside };
  }
  /* the packet form (and the panel inside it) shows once a resident is chosen (profile-first, November 23, 2026) */
  async function ready(p) {
    await chooseResident(p);
    if (!(await p.$("#cgrePanel"))) {
      console.error("reminiscence UI check FAILED: the Deep Packet Customization panel (#cgrePanel) is not in the packet form: mountDeepCustomization did not fill #deepCustomMount in packet.html");
      await browser.close(); srv.close(); process.exit(1);
    }
    await p.waitForSelector("#cgrePanel"); await p.waitForTimeout(600);
  }
  const fill = async (p, f) => { for (const [id, v] of Object.entries(f)) await p.evaluate(([i, val]) => { const e = document.getElementById(i); if (e) { e.value = val; e.dispatchEvent(new Event("input", { bubbles: true })); e.dispatchEvent(new Event("change", { bubbles: true })); } }, [id, v]); };
  const stage = (p, v) => p.evaluate((x) => { const r = document.querySelector('input[name="stage"][value="' + x + '"]'); r.checked = true; r.dispatchEvent(new Event("change", { bubbles: true })); }, v);
  const acts = (p, want) => p.evaluate((w) => { for (const c of document.querySelectorAll(".act")) { if (c.disabled) continue; c.checked = w.includes(c.value); } }, want);
  const openPanel = async (p) => { if (!(await p.evaluate(() => document.getElementById("cgrePanel").open))) await p.click("#cgrePanel summary"); };
  /* Generate at a size, through the print preview, and read the PDF back */
  const make = async (p, name, size) => {
    const { download, pages: titles } = await makePacket(p, { size });
    const f = path.join(tmp, name + ".pdf"); await download.saveAs(f);
    const pages = readPdf(f);
    if (!pages) { console.log("reminiscence UI check skipped: PyMuPDF is not installed for python3 (pip install pymupdf)"); await browser.close(); srv.close(); process.exit(2); }
    return { pages, titles };
  };
  const sweep = (p, sel) => p.evaluate((s) => {
    const parse = (c) => { const m = c.match(/[\d.]+/g).map(Number); return { r: m[0], g: m[1], b: m[2], a: m.length > 3 ? m[3] : 1 }; };
    const over = (f, b) => ({ r: f.r * f.a + b.r * (1 - f.a), g: f.g * f.a + b.g * (1 - f.a), b: f.b * f.a + b.b * (1 - f.a), a: 1 });
    const lin = (v) => { v /= 255; return v <= .03928 ? v / 12.92 : Math.pow((v + .055) / 1.055, 2.4); }, L = (c) => .2126 * lin(c.r) + .7152 * lin(c.g) + .0722 * lin(c.b);
    const bg = (el) => { const st = []; for (let n = el; n && n.nodeType === 1; n = n.parentElement) { const c = parse(getComputedStyle(n).backgroundColor); if (c.a > 0) { st.push(c); if (c.a >= 1) break; } } let b = { r: 255, g: 255, b: 255, a: 1 }; for (let i = st.length - 1; i >= 0; i--) b = over(st[i], b); return b; };
    const root = document.querySelector(s), bad = []; let n = 0, min = 21;
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    for (let t; (t = w.nextNode());) { const tx = t.nodeValue.trim(); if (!tx) continue; const e = t.parentElement; if (!e.getClientRects().length) continue; const cs = getComputedStyle(e); if (cs.visibility === "hidden" || cs.display === "none") continue;
      const b = bg(e), f = over(parse(cs.color), b), l1 = L(f), l2 = L(b), r = (Math.max(l1, l2) + .05) / (Math.min(l1, l2) + .05); n++; min = Math.min(min, r); if (r < 7) bad.push(tx.slice(0, 40) + " " + r.toFixed(2)); }
    for (const e of root.querySelectorAll("input[type=text],textarea,select")) { const cs = getComputedStyle(e), b = bg(e), f = over(parse(cs.color), b), l1 = L(f), l2 = L(b), r = (Math.max(l1, l2) + .05) / (Math.min(l1, l2) + .05); n++; min = Math.min(min, r); if (r < 7) bad.push("field " + e.id + " " + r.toFixed(2)); }
    return { n, bad, min: Math.round(min * 100) / 100 };
  }, sel);
  const storedText = (p) => p.evaluate(() => { let t = ""; try { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); t += k + "=" + localStorage.getItem(k) + "\n"; } for (let i = 0; i < sessionStorage.length; i++) { const k = sessionStorage.key(i); t += k + "=" + sessionStorage.getItem(k) + "\n"; } } catch (e) { /* none */ }
    try { if (typeof CG_LS !== "undefined" && CG_LS) for (let i = 0; i < CG_LS.length; i++) { const k = CG_LS.key(i); t += k + "=" + CG_LS.getItem(k) + "\n"; } } catch (e) { /* the sealed store is not open */ }
    return t; });

  /* ---- the panel ---- */
  let { ctx, p, errs, outside } = await open();
  const info = await p.evaluate(() => {
    const d = document.getElementById("cgrePanel"), s = d.querySelector("summary"), form = document.getElementById("f");
    const startsOpen = d.open;
    d.open = true;
    const all = [...d.querySelectorAll("input,textarea,select")], boxes = [...d.querySelectorAll(".cgre-check")].map((e) => Math.round(e.getBoundingClientRect().height));
    const hit = [...d.querySelectorAll("input[type=text],textarea,select,button")].map((e) => Math.round(e.getBoundingClientRect().height));
    const labelled = all.every((e) => e.type === "checkbox" ? e.closest("label") && e.closest("label").textContent.trim().length > 4 : (document.querySelector('label[for="' + e.id + '"]') || {}).textContent);
    const mounted = !!document.getElementById("deepCustomMount") && form.contains(d);
    return { tag: d.tagName, startsOpen, summaryH: Math.round(s.getBoundingClientRect().height), hit, boxes, labelled, mounted, sumText: s.textContent.trim(), checkboxes: d.querySelectorAll("input[type=checkbox]").length, allChecked: [...d.querySelectorAll("input[type=checkbox]")].every((c) => c.checked),
      shuffle: !!document.getElementById("cgreShuffle"), staffSub: (document.querySelector('label[for="cgreStaff"]') || {}).textContent || "" };
  });
  ok(info.tag === "DETAILS" && info.mounted && /Deep Packet Customization/.test(info.sumText), "the panel is a details block in the packet form, named Deep Packet Customization");
  ok(!info.startsOpen, "the panel starts closed so the form stays short");
  ok(info.summaryH >= 52 && info.hit.every((h) => h >= 52) && info.boxes.every((h) => h >= 52), `every control is 52 px or taller (summary ${info.summaryH}, fields ${info.hit.join("/")}, checkboxes ${info.boxes.join("/")})`);
  ok(info.labelled && info.checkboxes === 3 && info.allChecked, "every field has a label; three parts are on by default");
  ok(!info.shuffle && /Staff Companion Sheet/.test(info.staffSub), "in the packet tool the panel has no \"Make a different version\" button, and says staff notes go on the Staff Companion Sheet (" + info.staffSub.trim().slice(0, 90) + ")");
  await p.evaluate(() => { document.getElementById("cgrePanel").open = false; });

  /* ---- Clear these fields ---- */
  await openPanel(p);
  await fill(p, { cgreMusic: "Patsy Cline", cgreFoods: "apple pie", cgrePlaces: "the farm", cgreWords: "orchard", cgreStaff: "Prefers the window seat" });
  await p.selectOption("#cgreFocus", "music"); await p.click("#cgreInc-wordSearch"); await p.click("#cgreInc-matching");
  await p.click("#cgreReset");
  const cleared = await p.evaluate(() => ({ empty: ["cgreMusic", "cgreFoods", "cgrePlaces", "cgreWords", "cgreStaff"].every((i) => document.getElementById(i).value === ""), focus: document.getElementById("cgreFocus").value,
    ticked: [...document.querySelectorAll("#cgrePanel input[type=checkbox]")].every((c) => c.checked), status: document.getElementById("cgreStatus").textContent, read: window.CognicopiaAgents.deepPanel.read() }));
  ok(cleared.empty && cleared.focus === "mixed" && cleared.ticked && /Cleared/.test(cleared.status), "Clear these fields empties the fields, puts the focus back to mixed, ticks every part again and says so");
  ok(!cleared.read.music.length && !cleared.read.words.length && !cleared.read.staffNotes.length && Object.values(cleared.read.include).every(Boolean), "after Clear these fields the panel gives Generate nothing of what was typed");

  /* the keep-off list holds for every deep field (the agents' sheet) */
  await fill(p, FIELDS);
  await fill(p, { avoid: "Patsy Cline, apple pie, Biscuit", cgreMusic: "Patsy Cline", cgreFoods: "apple pie", cgreStaff: "Biscuit is restless" });
  const kept = await p.evaluate(async () => JSON.stringify((await window.CognicopiaAgents.orchestrator.execute((await import("/js/reminiscence-engine.js")).buildRequest(window.CognicopiaAgents.profileFromForm(), window.CognicopiaAgents.deepPanel.read()))).asset));
  ok(!/Patsy Cline|apple pie|Biscuit/i.test(kept), "a keep-off word is printed from no field on the agents' sheet");
  await ctx.close();

  /* ---- Generate: a staff note goes on the Staff Companion Sheet only; a keep-off word from a panel field is on no resident page ---- */
  ({ ctx, p, errs, outside } = await open());
  await fill(p, { avoid: "Patsy Cline, apple pie" }); await stage(p, "early");
  await openPanel(p);
  await fill(p, { cgreStaff: "Likes the window seat by the aviary\nCalmer after a short walk", cgreMusic: "Patsy Cline, Glenn Miller", cgreFoods: "apple pie, fresh bread" });
  const one = await make(p, "staff-note", "today");
  const noteOn = one.pages.filter((x) => /window seat by the aviary|Calmer after a short walk/.test(flat(x.text)));
  const sheet = one.pages.find((x) => /^For Staff/.test(x.text.trim()) && /Notes from staff:/.test(x.text));
  ok(sheet && /Notes from staff: ?Likes the window seat by the aviary ?Calmer after a short walk/.test(flat(sheet.text)), "the staff notes print on the Staff Companion Sheet under \"Notes from staff:\"" + (sheet ? "" : " (no staff sheet holds them; pages: " + one.pages.map((x) => x.text.trim().split("\n")[0]).join(" | ") + ")"));
  ok(noteOn.length > 0 && noteOn.every((x) => isStaff(x) && !isResident(x)), "the staff notes are on no page carrying the resident banner (on pages " + noteOn.map((x) => x.n + (isResident(x) ? " (resident)" : "")).join(", ") + ")");
  const res1 = one.pages.filter(isResident);
  ok(res1.length > 0 && !res1.some((x) => /Patsy Cline|apple pie|PATSY|APPLEPIE/i.test(x.text)), "a keep-off word typed in a panel field is on no resident page (" + res1.filter((x) => /Patsy Cline|apple pie|PATSY|APPLEPIE/i.test(x.text)).map((x) => "page " + x.n).join(", ") + ")");
  /* nothing typed is stored, even after a packet is made */
  const stored = await storedText(p);
  ok(!/aviary|Calmer after a short walk|Glenn Miller|fresh bread/.test(stored), "nothing typed in the panel is written to browser storage, even after Generate");
  ok(errs.length === 0 && outside.length === 0, `no script error and no request outside the site while making a packet (${errs.concat(outside).slice(0, 2).join("; ")})`);
  await ctx.close();

  /* ---- Generate: an extra word reaches the word search's word list ---- */
  ({ ctx, p, errs, outside } = await open());
  await stage(p, "early"); await acts(p, ["wordsearch"]);
  await openPanel(p); await fill(p, { cgreWords: "orchard" });
  const two = await make(p, "extra-word", "today");
  const searches = two.pages.filter((x) => isResident(x) && /Find these words/.test(x.text));
  const listOf = (x) => x.text.slice(x.text.indexOf("Find these words"));
  ok(searches.length > 0, "a Today packet with only the word search ticked has a word search page (" + two.titles.join(" | ") + ")");
  ok(searches.some((x) => /\bORCHARD\b/.test(listOf(x))), "ORCHARD, typed in \"Extra words for the word search\", is in a word search page's word list (" + searches.map((x) => flat(listOf(x)).slice(0, 140)).join(" || ") + ")");
  ok(errs.length === 0 && outside.length === 0, `no script error and no request outside the site (${errs.concat(outside).slice(0, 2).join("; ")})`);
  await ctx.close();

  /* ---- Generate: an unticked word search leaves no word search page, even with it ticked in the activities ---- */
  ({ ctx, p, errs, outside } = await open());
  await stage(p, "early"); await acts(p, ["wordsearch", "erasearch", "search-large", "search-guided", "talk", "crossword", "rather", "color"]);
  const tickedSearch = await p.evaluate(() => [...document.querySelectorAll(".act:checked")].map((c) => c.value));
  await openPanel(p); await p.click("#cgreInc-wordSearch");
  ok(!(await p.isChecked("#cgreInc-wordSearch")) && tickedSearch.includes("wordsearch"), "the panel's word search box is unticked while the word search is ticked in the activities (" + tickedSearch.join(",") + ")");
  const three = await make(p, "no-search", "week");
  const searchTitles = three.titles.filter((t) => /word search|words to find|words from your life|words you may recognize/i.test(t));
  const searchPages = three.pages.filter((x) => /Find these words|Circle each word as you find it|Words You May Recognize|Words From Your Life|Words to Find/.test(x.text));
  ok(three.pages.filter(isResident).length >= 5, "the Week packet still has its resident pages (" + three.pages.filter(isResident).length + ")");
  ok(!searchTitles.length && !searchPages.length, "unticking \"A word search from their own words\" leaves no word search page in a Week packet (titles: " + searchTitles.join(", ") + "; PDF pages: " + searchPages.map((x) => x.n).join(", ") + ")");
  ok(errs.length === 0 && outside.length === 0, `no script error and no request outside the site (${errs.concat(outside).slice(0, 2).join("; ")})`);
  await ctx.close();

  /* ---- the agents' printout is three Letter pages, even with every field full ---- */
  const pdfPages = async (p, req) => {
    await p.evaluate(async (r) => { const mod = await import("/js/print-preview-modal.js"), res = await window.CognicopiaAgents.orchestrator.execute(r); r.__brand && (res.asset.branding = { facilityName: "Maple Grove Memory Care", headerText: "Activities Department" }); if (!document.getElementById("cgpp-sheet-style")) { const sty = document.createElement("style"); sty.id = "cgpp-sheet-style"; sty.textContent = mod.SHEET_CSS; document.head.appendChild(sty); }   // the modal adds this when it opens
    const st = document.createElement("div"); st.id = "cgpp-print-stage"; st.innerHTML = mod.renderAllPagesHtml(res.asset); document.body.append(st); document.documentElement.classList.add("cgpp-printing"); }, req);
    await p.emulateMedia({ media: "print" });
    const buf = await p.pdf({ preferCSSPageSize: true, printBackground: true }); await p.emulateMedia({ media: "screen" });
    return (buf.toString("latin1").match(/\/Type\s*\/Page(?![s\w])/g) || []).length;
  };
  const heavy = { cgreMusic: "a very long song title that goes on and on ".repeat(3), cgreFoods: "a very long food name that goes on ".repeat(3), cgrePlaces: "a place with a very long name indeed ".repeat(3), cgreWords: "orchard, piano, extraordinarily", cgreStaff: Array.from({ length: 4 }, (_, i) => "Staff note number " + (i + 1) + " " + "with a good deal of detail ".repeat(7)).join("\n") };
  const printed = [];
  for (const tier of ["early", "middle", "late"]) for (const brand of [false, true]) {
    ({ ctx, p } = await open()); await fill(p, FIELDS); await openPanel(p); await fill(p, heavy); await stage(p, tier);
    const n = await pdfPages(p, { profile: await p.evaluate(() => window.CognicopiaAgents.profileFromForm()), deep: await p.evaluate(() => window.CognicopiaAgents.deepPanel.read()), options: { template: "reminiscence" }, __brand: brand });
    printed.push(`${tier}${brand ? "+header" : ""}:${n}`); await ctx.close();
  }
  ok(printed.every((x) => /:3$/.test(x)), "the agents' printout is exactly three Letter pages in every stage, with every field full and with a facility header (" + printed.join(" ") + ")");

  /* ---- in print the squares stay square (the page's own print rules once stretched the table across the sheet) ---- */
  ({ ctx, p } = await open()); await fill(p, FIELDS); await openPanel(p);
  const prn = await p.evaluate(async () => {
    const mod = await import("/js/print-preview-modal.js"), eng = await import("/js/reminiscence-engine.js"), res = await window.CognicopiaAgents.orchestrator.execute(eng.buildRequest(window.CognicopiaAgents.profileFromForm(), window.CognicopiaAgents.deepPanel.read()));
    if (!document.getElementById("cgpp-sheet-style")) { const sty = document.createElement("style"); sty.id = "cgpp-sheet-style"; sty.textContent = mod.SHEET_CSS; document.head.appendChild(sty); }
    const st = document.createElement("div"); st.id = "cgpp-print-stage"; st.innerHTML = mod.renderAllPagesHtml(res.asset); document.body.append(st); document.documentElement.classList.add("cgpp-printing"); return true;
  });
  await p.emulateMedia({ media: "print" });
  const pm = await p.evaluate(() => { const t = document.querySelector("#cgpp-print-stage .cgpp-ws"), r = t.getBoundingClientRect(), tds = [...t.querySelectorAll("tr:first-child td")].map((d) => Math.round(d.getBoundingClientRect().width)), rows = [...t.querySelectorAll("tr")].map((x) => Math.round(x.getBoundingClientRect().height)); return { n: t.querySelectorAll("tr").length, cols: tds.length, w: Math.round(r.width), h: Math.round(r.height), cw: tds[0], rh: rows[0], even: new Set(tds).size === 1 && new Set(rows).size === 1 }; });
  ok(prn && pm.n === pm.cols && pm.even && Math.abs(pm.cw - pm.rh) <= 2 && Math.abs(pm.w - pm.h) <= 4, `in print the grid is ${pm.n} x ${pm.cols} with square cells (${pm.cw} x ${pm.rh} px) and a square block (${pm.w} x ${pm.h} px)`);
  await ctx.close();

  /* ---- any square grid is drawn square and inside the margins ---- */
  ({ ctx, p } = await open());
  const sq = await p.evaluate(async () => {
    const mod = await import("/js/print-preview-modal.js"), out = [];
    for (const n of [1, 2, 5, 12, 20, 25, 30]) {
      const grid = Array.from({ length: n }, (_, r) => Array.from({ length: n }, (_, c) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ"[(r * 7 + c * 3) % 26]).join(""));
      const asset = { title: "t", pages: { resident: { heading: "h", fontPt: 18, blocks: [{ type: "wordsearch", title: "Find", grid, words: ["ABC"], cellPx: 40 }] } } };
      const h = document.createElement("div"); h.style.cssText = "position:fixed;left:-9999px;top:0"; h.innerHTML = mod.renderPageHtml(asset, "resident", 1, 3) + "<style>" + mod.SHEET_CSS + "</style>"; document.body.append(h);
      const t = h.querySelector(".cgpp-ws"), rows = t.querySelectorAll("tr").length, cols = t.querySelector("tr").children.length, tr = t.getBoundingClientRect(), sheet = h.querySelector(".cgpp-sheet").getBoundingClientRect();
      out.push({ n, rows, cols, w: Math.round(tr.width), hgt: Math.round(tr.height), inside: tr.right <= sheet.right - 72 + 1 && tr.left >= sheet.left + 72 - 1 });
      h.remove();
    }
    return out;
  });
  ok(sq.every((g) => g.rows === g.n && g.cols === g.n && g.inside && Math.abs(g.w - g.hgt) <= 2), "grids of 1, 2, 5, 12, 20, 25 and 30 squares are drawn with as many columns as rows, equal width and height, inside the margins (" + sq.map((g) => g.n + ":" + g.w + "x" + g.hgt).join(" ") + ")");
  await ctx.close();

  /* ---- colors, daylight and Night Shift ---- */
  for (const night of [false, true]) {
    ({ ctx, p } = await open({ night })); await openPanel(p);
    const isNight = await p.evaluate(() => document.documentElement.classList.contains("cg-night-shift"));
    const s = await sweep(p, "#cgrePanel");
    ok(s.n > 20 && s.bad.length === 0 && (night ? isNight : !isNight), `panel text is 7:1 or better in ${night ? "Night Shift" : "daylight"} (${s.n} pieces of text, lowest ${s.min}${s.bad.length ? "; " + s.bad.slice(0, 3).join(", ") : ""})`);
    await ctx.close();
  }

  /* ---- a phone ---- */
  ({ ctx, p } = await open({ viewport: { width: 390, height: 844 } })); await openPanel(p);
  const ph = await p.evaluate(() => ({ sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth, panelW: Math.round(document.getElementById("cgrePanel").getBoundingClientRect().width), over: [...document.querySelectorAll("#cgrePanel *")].filter((e) => e.getBoundingClientRect().right > innerWidth + 1).length }));
  ok(ph.sw <= ph.cw + 1 && ph.over === 0 && ph.panelW <= 390, `on a phone the panel fits the screen with no sideways scroll (${ph.panelW}px wide)`);
  await ctx.close();
} finally { await browser.close(); srv.close(); }

if (problems.length) { console.error("reminiscence UI check FAILED: " + problems.length + " problem(s), " + passed + " passed"); problems.forEach((x) => console.error("  - " + x)); process.exit(1); }
console.log("reminiscence UI check passed: " + passed + " checks in a real browser (the panel, Clear these fields, staff notes on the Staff Companion Sheet only, keep-off words, an extra word in the word search, an unticked word search left out, all on real PDFs; nothing stored, the agents' printout, colors, a phone)");
