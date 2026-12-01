/* =====================================================================
   Browser helpers for the scripts that drive a real page: where Playwright
   is, and a static server for the repository on a free local port. They
   make no request but to that port. Node built-ins only.
   ===================================================================== */
import fs from "fs";
import http from "http";
import path from "path";
import { createRequire } from "module";
import { fileURLToPath } from "url";

export const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

/* Playwright is not a dependency of the repository (the checks that run in npm test need no browser). It is found in
   node_modules, or where the cloud sandbox keeps it. Exit code 2 means "not installed here": callers may skip. */
export function loadPlaywright(){
  for (const base of [ROOT + "/", "/opt/node22/lib/node_modules/", "/usr/lib/node_modules/", "/usr/local/lib/node_modules/"]){
    try { return createRequire(base)("playwright"); } catch (e) { /* try the next place */ }
  }
  console.error("Playwright was not found. Install it (npm install --no-save playwright) or run where it is available.");
  process.exit(2);
}

const TYPES = { ".html": "text/html; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".mjs": "text/javascript; charset=utf-8", ".json": "application/json", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".webmanifest": "application/manifest+json", ".woff2": "font/woff2", ".txt": "text/plain" };

/* A browser where the staff member has already agreed to the terms. Since the owner's playbook (Phase 2) the agreement
   is asked in a window at the first print or PDF on a computer (js/legal.js); a check about something else starts past
   it, as a returning staff member would. scripts/check-terms.mjs is the one that proves the window itself.
   Use: const ctx = await browser.newContext({...}); await agreed(ctx); */
export const TERMS_KEY = "cognicopia_eula_accepted";
export async function agreed(ctx){
  await ctx.addInitScript(k => { try { localStorage.setItem(k, "true"); } catch (e) { /* storage blocked: nothing to set */ } }, TERMS_KEY);
  return ctx;
}

/* A person who agrees to every question the page asks. The site asks its questions in its own windows (js/dialogs.js, CogniDialog) and not with the
   browser's confirm(), so Playwright's "dialog" event never fires for them: this presses "yes" in each one as it opens, the way
   p.on("dialog", d => d.accept()) used to. target: a context or a page; call it before the page loads. */
export async function agreeToDialogs(target){
  await target.addInitScript(() => {
    const press = () => { const y = document.querySelector("dialog.cg-dlg[open] .cg-dlg-yes"); if (y) setTimeout(() => { try { y.click(); } catch (e) { /* the window closed first */ } }, 30); };
    const start = () => new MutationObserver(press).observe(document.documentElement, { subtree: true, childList: true, attributes: true, attributeFilter: ["open"] });
    if (document.documentElement) start(); else document.addEventListener("DOMContentLoaded", start);
  });
  return target;
}

/* The packet tool (packet.html) is profile-first since November 23, 2026: its settings and Generate show only once a resident is chosen,
   and Generate shows every page in a preview before the PDF downloads. A check that drives the tool chooses a made-up resident first
   (chooseResident, after the page has loaded) and makes its packet through the preview (makePacket). Made-up people only (CLAUDE.md). */
export const TEST_RESIDENT = { schema: "cognicopia.residentProfile", version: 2, id: "res-check-ada", createdAt: "2026-11-01T10:00:00Z",
  tier1_core: { preferredName: "Ada", cognitiveTier: 2, occupation: { code: "teacher", label: "Teacher" }, topHobbies: [{ code: "gardening", label: "Gardening" }, { code: "baking", label: "Baking" }],
    printNeeds: {}, topicsToAvoid: { topics: [], eras: [], people: "", places: "", other: "" }, difficulty: { level: 3, label: "Moderate" } },
  tier2_enrichment: { birthYear: 1939, hometown: { place: "Stillwater, Minnesota" }, music: { genres: [], artists: [], favoriteSong: "" }, tvMoviesSports: {}, activityPreferences: [] },
  tier3_deep: { people: [{ name: "Walter", relationship: { code: "spouse", label: "Husband" } }] } };
/* Saves the resident in the page's own sealed store, as Resident Profiles does, and chooses it. over: fields to change, deep-merged one level
   ({ tier1_core: { cognitiveTier: 3 } }). Resolves with the profile. */
export async function chooseResident(p, over){
  const prof = JSON.parse(JSON.stringify(TEST_RESIDENT));
  for (const k of Object.keys(over || {})) prof[k] = over[k] && typeof over[k] === "object" && !Array.isArray(over[k]) && prof[k] ? Object.assign(prof[k], over[k]) : over[k];
  await p.evaluate(async pr => { await CG_STORE_READY; CG_LS.setItem("cognicopia_resident_" + pr.id, JSON.stringify(pr)); window.loadSavedProfilesList(); }, prof);
  await p.click(`#pfList button[data-resident="${prof.id}"]`);
  await p.waitForSelector("#go", { state: "visible", timeout: 20000 });
  return prof;
}
/* Generate at a size ("today", "week" or "month"), wait for the preview, leave out the pages whose title matches untick (a RegExp, or
   none), and download. Resolves with { download, pages: [the titles in the preview] }. */
export async function makePacket(p, { size = "week", untick = null, timeout = 120000 } = {}){
  if (size) await p.selectOption("#size", size);
  await p.click("#go");
  await p.waitForSelector("#genPreview[open]", { timeout });
  const pages = await p.$$eval("#gpGrid .gp-tick span", e => e.map(x => x.textContent.replace(/^\d+\.\s*/, "")));
  if (untick) for (const box of await p.$$("#gpGrid .gp-tick")) { if (untick.test(await box.textContent())) await (await box.$("input")).uncheck(); }
  const [download] = await Promise.all([p.waitForEvent("download", { timeout }), p.click("#gpDownload")]);
  return { download, pages };
}

/* Serve the repository: resolves { srv, base }. Close srv when done. */
export function serve(root = ROOT){
  return new Promise(ok => {
    const srv = http.createServer((req, res) => {
      let p = decodeURIComponent(req.url.split("?")[0]); if (p.endsWith("/")) p += "index.html";
      const f = path.join(root, p);
      if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()){ res.writeHead(404); res.end("not found"); return; }
      res.writeHead(200, { "content-type": TYPES[path.extname(f)] || "application/octet-stream", "cache-control": "no-store" });
      fs.createReadStream(f).pipe(res);
    }).listen(0, "127.0.0.1", () => ok({ srv, base: `http://127.0.0.1:${srv.address().port}/` }));
  });
}
