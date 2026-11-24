#!/usr/bin/env node
/* =====================================================================
   The sample packet: a real packet, made by the real tool.

   assets/samples/cognicopia-sample-packet.pdf is what the packet tool
   (packet.html) makes when a made-up resident is chosen (Ruth, born 1938,
   who likes gardening, big-band music and a river town, at the middle
   stage) and Generate is pressed at "Today" on 1 October 2026, every page
   in the print preview kept. A buyer can open it without typing anything
   (the front page, index.html, offers it as the free sample packet), and
   see the pages an Activity Director would print.

   The script opens packet.html in a real browser, with the clock and the
   random numbers held still (Math.random and crypto.getRandomValues, which
   seeds each Generate), saves Ruth in the page's own store, chooses her,
   presses Generate, downloads from the preview and keeps the PDF the page
   itself makes. Nothing is drawn by hand and nothing is sent anywhere.

     node scripts/sample-packet.mjs           write the PDF
     node scripts/sample-packet.mjs --check   fail if the tool would now make a different PDF
                                              (part of npm run build; skipped where Playwright is missing)

   If the packet engine or the PDF layout changes, --check fails; run the
   script without a flag, read the new PDF back, bring the front page's
   sample section (#sample in index.html: the page list, the page count and
   the size) in line with it, and commit both.
   ===================================================================== */
import fs from "fs";
import os from "os";
import path from "path";
import { loadPlaywright, serve, ROOT, agreed, chooseResident, makePacket } from "./lib/browser.mjs";

const OUT = path.join(ROOT, "assets", "samples", "cognicopia-sample-packet.pdf");
const check = process.argv.includes("--check");

/* Ruth is invented (CLAUDE.md: made-up people only). Her own fields replace the helper's test resident's; nothing of that one is kept. */
const RUTH = { id: "res-sample-ruth", createdAt: "2026-10-01T09:00:00Z",
  tier1_core: { preferredName: "Ruth", cognitiveTier: 2, occupation: null, topHobbies: [{ code: "gardening", label: "Gardening" }, { code: "other", label: "Big-band music" }] },
  tier2_enrichment: { birthYear: 1938, hometown: { place: "a river town" }, music: { genres: ["Big band"], artists: [], favoriteSong: "" }, tvMoviesSports: {}, activityPreferences: [] },
  tier3_deep: { people: [] } };

const { chromium } = loadPlaywright();
const { srv, base } = await serve();
const browser = await chromium.launch();
let bytes;
try {
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, serviceWorkers: "block", acceptDownloads: true, timezoneId: "UTC" }); await agreed(ctx);   // UTC: the PDF's creation date carries the time zone, so every computer makes the same bytes
  await ctx.addInitScript(() => {
    const FIXED = new Date(2026, 9, 1, 9, 0, 0).getTime();            // 1 October 2026, nine in the morning
    const RealDate = Date;
    class StillDate extends RealDate {
      constructor(...a){ if (a.length === 0) super(FIXED); else super(...a); }
      static now(){ return FIXED; }
    }
    window.Date = StillDate;
    let s = 0x2f6e2b1;                                                // a fixed seed: the PDF's own random file id is the same each time
    const next = () => { s |= 0; s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return (t ^ t >>> 14) >>> 0; };
    Math.random = () => next() / 4294967296;
    /* each Generate takes its seed from crypto.getRandomValues (assets/services/variety.js): held still the same way */
    try { crypto.getRandomValues = a => { const b = new Uint8Array(a.buffer, a.byteOffset, a.byteLength); for (let i = 0; i < b.length; i++) b[i] = next() & 255; return a; }; } catch (e) { /* not replaceable here */ }
  });
  const p = await ctx.newPage();
  const errors = []; p.on("pageerror", e => errors.push(e.message));
  await p.goto(base + "packet.html"); await p.waitForSelector("#pfChooser", { timeout: 15000 }); await p.waitForTimeout(800);
  await chooseResident(p, RUTH);
  await p.waitForTimeout(600);
  const { download, pages } = await makePacket(p, { size: "today" });
  console.log("the preview held: " + pages.join(" / "));
  const tmp = path.join(os.tmpdir(), "cognicopia-sample-" + process.pid + ".pdf");
  await download.saveAs(tmp);
  bytes = fs.readFileSync(tmp); fs.unlinkSync(tmp);
  if (errors.length) { console.error("sample packet: the page raised an error: " + errors[0]); process.exit(1); }
} finally {
  await browser.close(); srv.close();
}

if (!bytes || bytes.length < 20000 || bytes.slice(0, 5).toString() !== "%PDF-") { console.error("sample packet: the tool did not make a PDF"); process.exit(1); }
if (check) {
  const have = fs.existsSync(OUT) ? fs.readFileSync(OUT) : null;
  if (!have) { console.error("sample packet: assets/samples/cognicopia-sample-packet.pdf is missing. Run: node scripts/sample-packet.mjs"); process.exit(1); }
  if (!have.equals(bytes)) { console.error("sample packet: the tool now makes a different PDF from the one on the site. Run: node scripts/sample-packet.mjs and commit the new file."); process.exit(1); }
  console.log("sample packet check passed: the PDF on the site is the one the tool makes now (" + bytes.length + " bytes)");
} else {
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  fs.writeFileSync(OUT, bytes);
  console.log("wrote " + path.relative(ROOT, OUT) + " (" + bytes.length + " bytes)");
}
