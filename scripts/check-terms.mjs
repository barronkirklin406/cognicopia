#!/usr/bin/env node
/* =====================================================================
   The Terms of Service and non-medical disclaimer, in a real browser (Playwright; exit 2 where it is not installed).

     wording    the owner's paragraph is the same, letter for letter, in js/legal.js, terms.html and this check;
                the print line is the same in js/legal.js, the PDF maker (assets/vendor/jspdf-atkinson.js and its copy
                inside packet.html) and the print style of the Packet Builder and the packet tool (packet.html)
     agreement  nothing covers a page on arrival (the owner's playbook, Phase 2); the first time someone presses a button that prints
                or makes a PDF, the agreement opens in a window first, with the owner's wording; "I agree, continue" saves
                cognicopia_eula_accepted = "true" and makes the PDF, Close makes nothing and saves nothing, and the next press goes
                straight through; the calming buttons (Instant Soothe) never wait; nothing is requested from outside the page
     links      "Terms of Service & Disclaimer" is in the footer of every page that has one, in the Packet Builder's menu
                and on the front page's and the packet tool's footer
     pdf        a PDF made by the PDF maker carries the line on every page, in black, in the top margin and inside the page;
                a maker that opts out (doc.__noLegal) carries none; a maker that chooses pages (doc.__legalPages) carries it only
                on those; a real Week packet from the packet tool carries it on the Staff Companion Sheet, the cover and the answer
                key and never on a resident's own page (owner's decision, November 24, 2026)
     print      the Packet Builder's printed staff sheets carry the line, in black, inside the page and clear of the page's own text;
                its resident sheets (coloring pages) carry none (owner's decision, November 24, 2026)
   ===================================================================== */
import fs from "fs";
import os from "os";
import path from "path";
import { spawnSync } from "child_process";
import { loadPlaywright, chooseResident, serve, ROOT, agreeToDialogs } from "./lib/browser.mjs";

const TEXT = "Cognicopia is an educational and cognitive enrichment activity tool designed for resident engagement. It does not provide medical diagnoses, clinical treatment, physical health evaluation, or medical advice. Cognicopia is not a medical device under FDA regulations. All activities and printed packets are intended solely for recreational and cognitive stimulation purposes under the supervision of senior living staff.";
const LINE = "Cognicopia Enrichment Activity — For Cognitive Engagement Only. Not Medical Advice.";
const KEY = "cognicopia_eula_accepted";

let passed = 0; const problems = [], notes = [];
const ok = (c, m) => { if (c) passed++; else problems.push(m); };
const read = f => fs.readFileSync(path.join(ROOT, f), "utf8");

/* ---------- wording ---------- */
const legal = read("js/legal.js"), terms = read("terms.html"), pdfMaker = read("assets/vendor/jspdf-atkinson.js");
const jsString = (src, name) => { const m = new RegExp("var " + name + " = \"((?:[^\"\\\\]|\\\\.)*)\";").exec(src); return m ? JSON.parse('"' + m[1] + '"') : null; };
ok(jsString(legal, "TEXT") === TEXT, "js/legal.js holds the owner's paragraph word for word");
ok(jsString(legal, "PRINT_LINE") === LINE, "js/legal.js holds the print line word for word");
ok(jsString(pdfMaker, "LEGAL") === LINE, "the PDF maker holds the print line word for word");
const inl = /<script id="pdffont">([\s\S]*?)<\/script>/.exec(read("packet.html"));
ok(inl && inl[1] === pdfMaker, "packet.html's copy of the PDF maker is the same file");
ok(/typeof d\.__legalPages === "function"/.test(pdfMaker) && /d\.__noLegal/.test(pdfMaker), "the PDF maker has the per-page choice (doc.__legalPages) beside the whole-file opt-out (doc.__noLegal)");
ok(/doc\.__legalPages\s*=\s*p\s*=>\s*!own\(p\)/.test(read("packet.html")), "packet.html's shell gives the line only to the pages that are not the resident's own");
const body = /<p id="legalBody">([^<]*)<\/p>/.exec(terms);
ok(body && body[1].replace(/&amp;/g, "&") === TEXT, "terms.html holds the owner's paragraph word for word");
ok(/<h2 id="legalHead">Cognicopia Terms of Service &amp; Disclaimer<\/h2>/.test(terms), "terms.html carries the heading");
for (const f of ["builder.html", "packet.html"]) ok(read(f).split(LINE).length - 1 >= 1, `${f}'s print style carries the print line`);
ok(/js\/legal\.js/.test(read("sw.js")) && /terms\.html/.test(read("sw.js")), "the offline cache holds the agreement script and the terms page");
for (const f of ["index.html", "packet.html", "builder.html", "profile.html", "terms.html"]) ok(/<script src="js\/legal\.js"><\/script>/.test(read(f)), `${f} loads js/legal.js`);
ok(!/https?:\/\//.test(legal.replace(/\/\*[\s\S]*?\*\//g, "")), "js/legal.js names no web address");
ok(!/fetch\(|XMLHttpRequest|sendBeacon|WebSocket/.test(legal), "js/legal.js makes no request");

/* ---------- links ---------- */
for (const f of ["index.html", "packet.html", "builder.html", "profile.html", "pricing.html", "contact.html", "pilot.html", "tablet.html", "terms.html", "resources/index.html"])
  ok(/href="(\.\.\/)*terms\.html"/.test(read(f)), `${f} links to the terms`);

/* ---------- the browser ---------- */
const { chromium } = loadPlaywright();
const { srv, base } = await serve();
const browser = await chromium.launch();
const foreign = [], errors = [];
const watch = p => {
  p.on("request", r => { const u = r.url(); if (!u.startsWith(base) && !/^(data|blob|about):/.test(u)) foreign.push(u); });
  p.on("pageerror", e => errors.push(e.message));
};
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cg-terms-"));
const PY = `
import sys, json
import pymupdf as fitz
doc = fitz.open(sys.argv[1]); out = []
for pg in doc:
    W, H = pg.rect.width, pg.rect.height
    hit = None; others = []
    for blk in pg.get_text("dict")["blocks"]:
        for ln in blk.get("lines", []):
            t = "".join(s["text"] for s in ln["spans"]).strip()
            if not t: continue
            if "Not Medical Advice" in t or "For Cognitive Engagement Only" in t:
                hit = {"text": t, "bbox": ln["bbox"], "color": [s["color"] for s in ln["spans"]], "size": [s["size"] for s in ln["spans"]]}
            else: others.append(ln["bbox"])
    clear = True
    if hit:
        for b in others:
            if not (b[3] <= hit["bbox"][1] - 1 or b[1] >= hit["bbox"][3] + 1 or b[2] <= hit["bbox"][0] or b[0] >= hit["bbox"][2]): clear = False
    out.append({"w": W, "h": H, "hit": hit, "clear": clear, "below": max([b[3] for b in others] or [0]), "above": min([b[1] for b in others] or [9999])})
print(json.dumps(out))
`;
const readPdf = file => {
  const r = spawnSync("python3", ["-I", "-c", PY, file], { encoding: "utf8", timeout: 60000 });
  try { return JSON.parse(r.stdout.trim().split("\n").pop()); } catch (e) { return null; }
};
const lineOnPage = (pg, label, scaled) => {
  const h = pg.hit; if (!h) { problems.push(`${label}: the line is missing`); return; }
  const joined = h.text.replace(/\s+/g, " ");
  ok(joined === LINE || (joined.includes("Cognicopia Enrichment Activity") && joined.includes("Not Medical Advice")), `${label}: the line reads as the owner wrote it`);
  const [x0, y0, x1, y1] = h.bbox;
  if (scaled) {
    /* the browser's own PDF of a web page is shrunk to fit, so sizes are not the printed ones: here only the order on the sheet is proved
       (the printed distances are read from the style, below) */
    ok(x0 >= 0 && x1 <= pg.w && y1 <= pg.h, `${label}: the line is inside the page`);
    ok(y1 <= pg.above + 0.5, `${label}: the line is above everything else on the sheet`);
  } else {
    ok(x0 >= 36 - .5 && x1 <= pg.w - 36 + .5, `${label}: the line sits inside the side margins (${x0.toFixed(0)} to ${x1.toFixed(0)} of ${pg.w.toFixed(0)} pt)`);
    ok(y0 >= 14 && y1 <= 36, `${label}: the line is in the top margin, at least 14 pt below the edge and above the 0.5 in line (top ${y0.toFixed(1)}, bottom ${y1.toFixed(1)} pt)`);
    ok(Math.min(...h.size) >= 6, `${label}: the line is not smaller than 6 pt`);
  }
  ok(h.color.every(c => c === 0), `${label}: the line is pure black`);
  ok(pg.clear, `${label}: nothing else is printed on the line`);
};

try {
  /* the first visit: nothing over the page; the agreement is asked at the first print, then never again */
  for (const [file, name] of [["index.html", "front page"], ["packet.html", "packet tool"], ["builder.html", "Packet Builder"], ["profile.html", "Resident Profiles"]]) {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, serviceWorkers: "block" });
    const p = await ctx.newPage(); watch(p);
    await p.goto(base + file); await p.waitForTimeout(1200);
    ok(await p.$("#cgLegal") === null && await p.$("#cgLegalModal") === null, `${name}: nothing covers the page on a first visit`);
    ok(await p.evaluate(k => localStorage.getItem(k), KEY) === null, `${name}: nothing is saved on arrival`);
    await ctx.close();
  }
  {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, serviceWorkers: "block", acceptDownloads: true });
    const p = await ctx.newPage(); watch(p);
    let downloads = 0; p.on("download", () => { downloads++; });
    await p.goto(base + "packet.html"); await p.waitForTimeout(1500);
    /* the tool is profile-first (November 23, 2026): choose a made-up resident, then the first press of Generate asks; Generate shows
       the print preview, whose Download PDF makes the file */
    await chooseResident(p, { tier1_core: { preferredName: "Ruthanne" } }); await p.fill("#born", "1941");
    const download = async () => { await p.waitForSelector("#genPreview[open]", { timeout: 90000 }); const d = p.waitForEvent("download", { timeout: 90000 }).catch(() => null); await p.click("#gpDownload"); return d; };
    /* Close: nothing is made and nothing is saved */
    await p.click("#go"); await p.waitForSelector("#cgLegalModal[open]", { timeout: 5000 }).catch(() => {});
    const w = await p.evaluate(() => { const m = document.getElementById("cgLegalModal"); return m ? { open: m.open, text: document.getElementById("cgmText").textContent, head: document.getElementById("cgmHead").textContent, lead: (document.getElementById("cgmLead") || {}).textContent || "", ok: document.getElementById("cgmOk").textContent, sizes: [...m.querySelectorAll("button, a")].map(e => Math.round(e.getBoundingClientRect().height)) } : null; });
    ok(w && w.open, "packet tool: the first press of Generate opens the agreement first");
    ok(w && w.text === TEXT && w.head === "Cognicopia Terms of Service & Disclaimer", "it shows the owner's wording word for word");
    ok(w && /first page prints/.test(w.lead) && w.ok === "I agree, continue", `it says why it is asked now, and its button continues (${w && w.ok})`);
    ok(w && w.sizes.every(h => h >= 52), `its controls are at least 52 px (${w && w.sizes.join(", ")})`);
    await p.click("#cgmClose"); await p.waitForTimeout(1500);
    ok(downloads === 0 && await p.evaluate(k => localStorage.getItem(k), KEY) === null, "Close makes no PDF and saves nothing");
    /* I agree, continue: the PDF is made, and the agreement is kept */
    await p.click("#go"); await p.waitForSelector("#cgLegalModal[open]", { timeout: 5000 }).catch(() => {});
    await p.click("#cgmOk");
    const made = await download().catch(() => null);
    ok(!!made && await p.evaluate(k => localStorage.getItem(k), KEY) === "true", `"I agree, continue" saves ${KEY} = "true" and goes on to the print preview, whose Download PDF makes the PDF`);
    await p.click("#go"); await p.waitForTimeout(400);
    const noWindow = await p.$("#cgLegalModal") === null, again = await download().catch(() => null);
    ok(noWindow && !!again, "the next press goes straight through, with no window");
    await p.reload(); await p.waitForTimeout(900);
    ok(await p.$("#cgLegal") === null, "after a reload nothing covers the page");
    await ctx.close();
  }
  {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, serviceWorkers: "block" });
    const p = await ctx.newPage(); watch(p);
    await p.goto(base + "packet.html"); await p.waitForTimeout(1200);
    const calm = await p.$$eval("button", bs => bs.filter(x => /soothe/i.test(x.textContent + " " + x.id)).map(x => [x.id || x.textContent.trim().slice(0, 20), window.CognicopiaLegal.holdsUp(x)]));
    ok(calm.length >= 3 && calm.every(c => c[1] === false), `the calming buttons never wait for the agreement (${calm.map(c => c[0]).join(", ")})`);
    const make = await p.$$eval("#go, #staffOnlyBtn, #blankForm", bs => bs.map(x => window.CognicopiaLegal.holdsUp(x)));
    ok(make.length === 3 && make.every(Boolean), "the packet tool's make and print buttons do wait for it");
    await ctx.close();
  }
  {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, serviceWorkers: "block" });
    const p = await ctx.newPage(); watch(p);
    await p.goto(base + "terms.html"); await p.waitForTimeout(900);
    ok(await p.$("#cgLegal") === null, "terms.html never shows the bar over its own text");
    ok((await p.textContent("#legalBody")) === TEXT, "terms.html shows the owner's paragraph in the page");
    ok(await p.$("#legalAgain") === null && await p.$("#legalState") === null && !/Show the agreement box again|Not yet agreed on this computer/.test(await p.textContent("body")), "terms.html has no debug button and no agreement-status label");
    const heads = await p.$$eval("main .card h2", h => h.map(x => x.textContent.trim()));
    for (const h of ["Not a medical or clinical tool", "Your resident information stays on your computer", "Used with staff and family nearby", "Copyright, printing and license"]) ok(heads.includes(h), `terms.html has the section: ${h}`);
    const body = await p.textContent("main");
    ok(/No resident data leaves the device/.test(body) && /BarronCrafts/.test(body) && /no diagnostic ability/i.test(body) && /supervision of facility staff/i.test(body), "the four sections say what was asked: no diagnosis, no resident data leaves the device, staff supervision, BarronCrafts copyright");
    ok(!/HIPAA[- ]compliant|ensures? compliance|guarantee/i.test(body), "terms.html claims no compliance and promises nothing it cannot");
    await p.click("a[data-cg-terms]"); await p.waitForTimeout(300);
    ok(await p.$("#cgLegalModal") === null, "on terms.html the footer link does not open a window over the page that already holds the text");
    await ctx.close();
  }
  /* the footer link, on pages that carry only the link: a window on demand, never the first-visit bar */
  for (const [url, pre] of [["contact.html", ""], ["resources/staff-guide/", "../../"]]) {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, serviceWorkers: "block" });
    const p = await ctx.newPage(); watch(p);
    await p.goto(base + url); await p.waitForTimeout(900);
    ok(await p.$("#cgLegal") === null, `${url}: no first-visit bar on a page that only has the footer link`);
    const link = await p.$("a[data-cg-terms]"); ok(!!link, `${url}: the footer link is marked to open the agreement`);
    await link.scrollIntoViewIfNeeded(); await link.focus(); await p.keyboard.press("Enter"); await p.waitForTimeout(300);
    ok(await p.$eval("#cgLegalModal", d => d.open).catch(() => false), `${url}: the footer link opens the agreement window`);
    ok((await p.textContent("#cgmText")) === TEXT && /In short/.test(await p.textContent("#cgLegalModal")), `${url}: it shows the owner's paragraph and a short summary`);
    const sizes = await p.$$eval("#cgLegalModal button, #cgLegalModal a", els => els.map(e => Math.round(e.getBoundingClientRect().height)));
    ok(sizes.length === 3 && sizes.every(h => h >= 52), `${url}: its controls are at least 52 px (${sizes.join(", ")})`);
    ok((await p.getAttribute("#cgmFull", "href")) === pre + "terms.html", `${url}: "Read the full terms" goes to ${pre}terms.html`);
    ok(await p.evaluate(k => localStorage.getItem(k), KEY) === null, `${url}: opening it saves nothing`);
    await p.keyboard.press("Escape"); await p.waitForTimeout(200);
    ok(await p.$("#cgLegalModal") === null && await p.evaluate(() => document.activeElement && document.activeElement.hasAttribute("data-cg-terms")), `${url}: Escape closes it and puts focus back on the link`);
    await link.click(); await p.waitForSelector("#cgLegalModal[open]", { timeout: 5000 }).catch(() => {}); await p.waitForTimeout(200); await p.click("#cgmOk");
    await p.waitForSelector("#cgLegalModal", { state: "detached", timeout: 5000 }).catch(() => {});   /* the window is removed a moment after the click */
    ok(await p.evaluate(k => localStorage.getItem(k), KEY) === "true" && await p.$("#cgLegalModal") === null, `${url}: "I agree" in the window saves the agreement and closes it`);
    await p.emulateMedia({ media: "print" }); await link.click({ force: true }).catch(() => {});
    await ctx.close();
  }
  {
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
    const p = await ctx.newPage(); watch(p);
    await p.goto(base + "contact.html"); await p.waitForTimeout(700);
    const link = await p.$("a[data-cg-terms]"); await link.scrollIntoViewIfNeeded(); await link.click(); await p.waitForTimeout(300);
    const m = await p.evaluate(() => { const r = document.querySelector("#cgLegalModal").getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, vw: innerWidth, vh: innerHeight }; });
    ok(m.l >= 0 && m.r <= m.vw && m.t >= 0 && m.b <= m.vh, "on a phone the agreement window fits the screen");
    await ctx.close();
  }
  {
    /* on a phone the agreement window, opened by the first print in the Packet Builder, fits the screen */
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: "block" });
    const p = await ctx.newPage(); watch(p);
    await p.goto(base + "builder.html"); await p.waitForTimeout(1200);
    ok(await p.$("#cgLegal") === null, "on a phone nothing covers the Packet Builder on arrival");
    await p.evaluate(() => { const b = document.createElement("button"); b.type = "button"; b.id = "cgtProbe"; b.textContent = "Print"; b.style.cssText = "position:fixed;left:8px;top:200px;min-height:52px;z-index:5"; document.body.appendChild(b); });
    await p.click("#cgtProbe"); await p.waitForSelector("#cgLegalModal[open]", { timeout: 5000 }).catch(() => {});
    const m = await p.evaluate(() => { const r = document.querySelector("#cgLegalModal").getBoundingClientRect(); return { l: r.left, r: r.right, t: r.top, b: r.bottom, vw: innerWidth, vh: innerHeight, sw: document.documentElement.scrollWidth, cw: document.documentElement.clientWidth }; });
    ok(m.l >= 0 && m.r <= m.vw && m.t >= 0 && m.b <= m.vh, "and the agreement window a print opens fits the screen");
    ok(m.sw <= m.cw + 1, "and does not make the page scroll sideways");
    await ctx.close();
  }

  /* a PDF made by the PDF maker */
  {
    const ctx = await browser.newContext({ viewport: { width: 1100, height: 800 }, serviceWorkers: "block", acceptDownloads: true });
    const p = await ctx.newPage(); watch(p);
    await p.addInitScript(k => { try { localStorage.setItem(k, "true"); } catch (e) { /* ignore */ } }, KEY);
    await p.goto(base + "packet.html"); await p.waitForTimeout(900);
    const b64 = await p.evaluate(() => {
      const J = window.jspdf.jsPDF, d = new J({ unit: "pt", format: "letter" });
      d.setFont("helvetica", "bold"); d.setFontSize(20); d.text("Page one of a test packet", 72, 90);
      d.addPage(); d.text("Page two", 72, 90);
      d.setFontSize(12); d.text("Page two foot", 306, 753, { align: "center" });
      d.save("a.pdf"); d.output("arraybuffer");
      const buf = new Uint8Array(d.output("arraybuffer")); let s = ""; for (let i = 0; i < buf.length; i += 8192) s += String.fromCharCode.apply(null, buf.subarray(i, i + 8192));
      const e = new J({ unit: "pt", format: "letter" }); e.__noLegal = true; e.text("An invoice", 72, 90);
      const eb = new Uint8Array(e.output("arraybuffer")); let t = ""; for (let i = 0; i < eb.length; i += 8192) t += String.fromCharCode.apply(null, eb.subarray(i, i + 8192));
      /* the per-page choice (owner's decision, November 24, 2026): a staff sheet, a resident's page and an answer key; only the first and the last say yes */
      const c = new J({ unit: "pt", format: "letter" }); c.setFontSize(20); c.text("Staff Companion Sheet", 72, 90);
      c.addPage(); c.text("A resident's own page", 72, 90); c.addPage(); c.text("Answer key", 72, 90);
      c.__legalPages = n => n !== 2;
      const cb = new Uint8Array(c.output("arraybuffer")); let u = ""; for (let i = 0; i < cb.length; i += 8192) u += String.fromCharCode.apply(null, cb.subarray(i, i + 8192));
      const pages = d.internal.getNumberOfPages();
      return { a: btoa(s), b: btoa(t), c: btoa(u), pages };
    });
    const fa = path.join(tmp, "a.pdf"), fb = path.join(tmp, "b.pdf"), fc = path.join(tmp, "c.pdf");
    fs.writeFileSync(fa, Buffer.from(b64.a, "base64")); fs.writeFileSync(fb, Buffer.from(b64.b, "base64")); fs.writeFileSync(fc, Buffer.from(b64.c, "base64"));
    const ra = readPdf(fa), rb = readPdf(fb), rc = readPdf(fc);
    if (!ra || !rb || !rc) problems.push("the test PDFs could not be read back with PyMuPDF");
    else {
      ok(ra.length === 2, `the test PDF has two pages (${ra.length})`);
      ra.forEach((pg, i) => lineOnPage(pg, `PDF page ${i + 1}`));
      ok(rb.length === 1 && rb[0].hit === null, "a PDF from a maker that opts out carries no line");
      ok(rc.length === 3, `the per-page test PDF has three pages (${rc.length})`);
      if (rc.length === 3) {
        lineOnPage(rc[0], "a staff sheet chosen by doc.__legalPages"); lineOnPage(rc[2], "an answer key chosen by doc.__legalPages");
        ok(rc[1].hit === null, "a resident's own page that doc.__legalPages leaves out carries no line");
      }
    }
    await ctx.close();
  }

  /* a real packet from the packet tool: the line on the Staff Companion Sheet, the cover and the answer key, never on a resident's own page */
  {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, serviceWorkers: "block", acceptDownloads: true });
    const p = await ctx.newPage(); watch(p);
    await p.addInitScript(k => { try { localStorage.setItem(k, "true"); } catch (e) { /* ignore */ } }, KEY);
    await p.goto(base + "packet.html"); await p.waitForTimeout(1200);
    await chooseResident(p, { tier1_core: { preferredName: "Ruthanne" } }); await p.fill("#born", "1941");
    await p.selectOption("#size", "week").catch(() => {});
    await p.click("#go"); await p.waitForSelector("#genPreview[open]", { timeout: 90000 });
    const dl = p.waitForEvent("download", { timeout: 90000 }).catch(() => null); await p.click("#gpDownload");
    const made = await dl;
    const pf = path.join(tmp, "packet.pdf");
    if (made) await made.saveAs(pf);
    const rp = made ? readPdf(pf) : null;
    const PYT = `
import sys, json
import pymupdf as fitz
print(json.dumps([pg.get_text() for pg in fitz.open(sys.argv[1])]))
`;
    const texts = made ? (() => { const r = spawnSync("python3", ["-I", "-c", PYT, pf], { encoding: "utf8", timeout: 60000, maxBuffer: 1 << 26 }); try { return JSON.parse(r.stdout.trim().split("\n").pop()); } catch (e) { return null; } })() : null;
    if (!rp || !texts || rp.length !== texts.length) problems.push("the packet tool's packet could not be made and read back");
    else {
      /* a resident's own page opens with their name banner ("PREPARED ESPECIALLY FOR:", "MADE FOR:" at the late stage); the cover, the
         Staff Companion Sheet and the answer key do not */
      const BANNER = /(PREPARED ESPECIALLY FOR|MADE FOR):/, COVER = /Your Personalized Activity Packet/;
      const own = texts.map(t => BANNER.test(t) && !COVER.test(t));
      const staffIdx = own.map((o, i) => o ? -1 : i).filter(i => i >= 0), residentIdx = own.map((o, i) => o ? i : -1).filter(i => i >= 0);
      ok(residentIdx.length >= 3 && texts.some(t => COVER.test(t)) && /For Staff/.test(texts[0] || ""), `the Week packet has the Staff Companion Sheet first, a cover and resident pages (${residentIdx.length})`);
      lineOnPage(rp[0], "the packet's Staff Companion Sheet");
      const cover = texts.findIndex(t => COVER.test(t)), key = texts.findIndex(t => /Answer Key/i.test(t));
      if (cover >= 0) lineOnPage(rp[cover], "the packet's cover");
      if (key >= 0) lineOnPage(rp[key], "the packet's answer key");
      ok(staffIdx.every(i => !!rp[i].hit), `every staff page, the cover and the answer key carry the line (${staffIdx.filter(i => !rp[i].hit).map(i => i + 1).join(", ") || "all do"})`);
      ok(residentIdx.every(i => rp[i].hit === null), `no resident page carries the non-medical line (${residentIdx.filter(i => rp[i].hit).map(i => i + 1).join(", ") || "none does"})`);
    }
    await ctx.close();
  }

  /* the Packet Builder's printed sheets */
  {
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, serviceWorkers: "block" });
    const p = await ctx.newPage(); watch(p);
    await p.addInitScript(k => { try { localStorage.setItem(k, "true"); } catch (e) { /* ignore */ } window.__pr = 0; window.print = () => { window.__pr++; }; }, KEY);
    p.on("dialog", d => d.accept()); await agreeToDialogs(p);
    await p.goto(base + "builder.html#/coloring"); await p.waitForSelector("#ccTabMk", { timeout: 20000 });
    await p.click("#ccTabMk"); await p.waitForSelector("#ccMkQ");
    for (const q of ["Ice Cream Soda", "Water Lily"]) {
      await p.fill("#ccMkQ", q); await p.click("#ccMkFind");
      await p.waitForFunction(() => !document.querySelector(".cc-mk-wait") && document.querySelector(".cc-mk-card"), null, { timeout: 30000 });
      await p.click("#ccMkAdd");
    }
    await p.evaluate(() => document.getElementById("generatePdf").click()); await p.waitForTimeout(4000);
    await p.emulateMedia({ media: "print" });
    const st = await p.evaluate(() => [...document.querySelectorAll("#printRoot .sheet")].map(sh => { const a = getComputedStyle(sh, "::before"), px = v => parseFloat(v); return { pos: a.position, content: a.content, top: px(a.top), left: px(a.left), right: px(a.right), size: px(a.fontSize) * 0.75, color: a.color, h: sh.getBoundingClientRect().height, w: sh.getBoundingClientRect().width }; }));
    const file = path.join(tmp, "sheets.pdf");
    fs.writeFileSync(file, await p.pdf({ preferCSSPageSize: true, printBackground: true }));
    const rs = readPdf(file);
    if (!rs) problems.push("the printed sheets could not be read back with PyMuPDF");
    else {
      /* coloring pages are the resident's own: no line on them (owner's decision, November 24, 2026: the line is for the staff sheet, the cover and the answer key) */
      ok(rs.length >= 2, `the Packet Builder printed ${rs.length} sheets`);
      ok(rs.every(pg => pg.hit === null), "the resident's printed coloring sheets carry no non-medical line");
      ok(st.length >= 2 && st.every(x => x.content === "none" && Math.abs(x.h - 1056) < 1 && Math.abs(x.w - 816) < 1), "every resident sheet is 8.5 x 11 in, with no line drawn on it");
    }
    /* a staff sheet printed through the same print root keeps the line, in the top margin */
    await p.emulateMedia({ media: "screen" });
    await p.evaluate(() => BookUI.print([{ html: '<section class="sheet"><h1 style="margin:1in .75in 0">A staff sheet for the check</h1><p style="margin:.2in .75in">Staff notes go here.</p></section>' }], "Staff sheet test", null, { staff: true }));
    await p.waitForTimeout(800); await p.emulateMedia({ media: "print" });
    const ss = await p.evaluate(() => [...document.querySelectorAll("#printRoot .sheet")].map(sh => { const a = getComputedStyle(sh, "::before"), px = v => parseFloat(v); return { staff: sh.classList.contains("sheet-staff"), pos: a.position, top: px(a.top), left: px(a.left), right: px(a.right), size: px(a.fontSize) * 0.75, color: a.color }; }));
    const sfile = path.join(tmp, "staff-sheet.pdf");
    fs.writeFileSync(sfile, await p.pdf({ preferCSSPageSize: true, printBackground: true }));
    const rsf = readPdf(sfile);
    if (!rsf) problems.push("the printed staff sheet could not be read back with PyMuPDF");
    else {
      ok(rsf.length === 1, `the staff sheet printed as one page (${rsf.length})`);
      rsf.forEach((pg, i) => lineOnPage(pg, `printed staff sheet ${i + 1}`, true));
      ok(ss.length === 1 && ss.every(x => x.staff && x.pos === "absolute" && x.top >= 14.4 - .1 && x.top <= 24 && x.left >= 48 - .1 && x.right >= 48 - .1 && x.size >= 6 && x.color === "rgb(0, 0, 0)"), `the staff sheet is marked as one and carries the line ${ss[0] ? (ss[0].top * .75).toFixed(1) : "?"} pt below the top edge, inside the 0.5 in side margins, pure black, ${ss[0] ? ss[0].size.toFixed(0) : "?"} pt`);
    }
    await ctx.close();
  }
  ok(foreign.length === 0, "nothing was requested from outside the page" + (foreign.length ? ": " + foreign.slice(0, 3).join(", ") : ""));
  ok(errors.length === 0, "no script error" + (errors.length ? ": " + [...new Set(errors)].slice(0, 3).join("; ") : ""));
} finally { await browser.close(); srv.close(); fs.rmSync(tmp, { recursive: true, force: true }); }

console.log(problems.length ? `terms check FAILED: ${problems.length} problem(s), ${passed} passed\n  - ` + problems.join("\n  - ") : `terms check passed: ${passed} checks (the owner's wording word for word, the agreement asked at the first print and kept in this browser only, the line on every PDF page a maker chooses and on printed staff sheets, on a packet's staff sheet, cover and answer key, none on a resident's page, nothing leaving the page)`);
process.exit(problems.length ? 1 : 0);
