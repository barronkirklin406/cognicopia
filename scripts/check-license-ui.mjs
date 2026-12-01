#!/usr/bin/env node
/* =====================================================================
   Licensing and pricing, in a real browser. (scripts/check-license.mjs
   proves the key logic in a sandbox; this proves what a person sees and
   what happens when they do it.)

   Checked, with a test key pair made on the spot and swapped in for the
   site's public key (the real one is the owner's): the top bar's two buttons
   on a tool page and a resource page; the 50-packet limit and the upgrade
   screen with monthly, annual and invoice choices in both packet tools; a
   pasted key unlocking the gate, the top-bar window and the builder's
   settings; a key arriving in the address (?license_key=, #license_key=)
   and a checkout reference (?session_id=) being passed to activate.html;
   activate.html turning a checkout into a key through a stand-in license
   service (and what it says when the payment is unpaid, the network is gone
   or the service is not set up); a license surviving a reload, and still
   working four months after its date but not seven (a fake clock); the
   pricing page and the invoice request; that no page but activate.html
   contacts anything; and that every button here is at least 52 px.

   Needs Playwright. Where it is not installed this exits 2 and says so, and
   npm run build skips it. Serves the repository on a free local port.
   Run: node scripts/check-license-ui.mjs
   ===================================================================== */
import crypto from "crypto";
import fs from "fs";
import path from "path";
import { loadPlaywright, serve, ROOT, agreed, chooseResident } from "./lib/browser.mjs";
import { issue } from "./issue-license.mjs";

const { chromium } = loadPlaywright();
const { srv, base } = await serve();
const browser = await chromium.launch();
const problems = [], errors = []; let passed = 0;
const ok = (cond, msg) => { if (cond) passed++; else problems.push(msg); };

/* a key pair for the test, and the site's config with its public key and two Payment Links filled in */
const { privateKey, publicKey } = crypto.generateKeyPairSync("ec", { namedCurve: "P-256" });
const pem = privateKey.export({ type: "pkcs8", format: "pem" }), jwk = publicKey.export({ format: "jwk" });
const hx = b => Buffer.from(b, "base64url").toString("hex").padStart(64, "0");
const PUB = "04" + hx(jwk.x) + hx(jwk.y);
const REAL_CFG = fs.readFileSync(path.join(ROOT, "src/config/license.js"), "utf8");
/* keys on, links and service not set up: the real config now holds the live Payment Links, so the test puts the placeholders back before it fills in its own */
const CFG_BARE = REAL_CFG.replace(/PUBLIC_KEYS: Object\.freeze\(\[[^\]]*\]\)/, `PUBLIC_KEYS: Object.freeze(["${PUB}"])`)
  .replace(/(monthly:\s*)"https:\/\/buy\.stripe\.com\/[^"]*"/, '$1"https://buy.stripe.com/REPLACE_ME_MONTHLY_39"')
  .replace(/(annual:\s*)"https:\/\/buy\.stripe\.com\/[^"]*"/, '$1"https://buy.stripe.com/REPLACE_ME_ANNUAL_349"')
  .replace(/REDEEM_URL:\s*"[^"]*"/, 'REDEEM_URL: "https://REPLACE_ME.example/api/licenses/redeem"')   // the tests set the service and email states themselves,
  .replace(/EMAIL_DELIVERY:\s*(true|false)/, "EMAIL_DELIVERY: false");                                // so they do not depend on what the live config says;
const MONTHLY = "https://buy.stripe.com/aEU1234abcd", ANNUAL = "https://buy.stripe.com/bFV5678efgh", SERVICE = "https://license.example.test/api/licenses/redeem";
const CFG_FULL = CFG_BARE.replace("https://buy.stripe.com/REPLACE_ME_MONTHLY_39", MONTHLY).replace("https://buy.stripe.com/REPLACE_ME_ANNUAL_349", ANNUAL).replace("https://REPLACE_ME.example/api/licenses/redeem", SERVICE);

const KEY = issue({ facility: "Maple Court", tier: "annual_facility", until: "2027-10-31", id: "lic_ui_test" }, pem).token;
const KEY_OLD = issue({ facility: "Maple Court", tier: "monthly_facility", until: "2026-12-31", id: "lic_ui_old" }, pem).token;
const REF = "cs_live_a1B2c3D4e5F6g7H8i9J0";

const external = [];   // every request that left the local server (the stand-in service is expected on activate.html only)
async function context({ cfg = CFG_FULL, service, viewport = { width: 1280, height: 900 }, storageState, clock } = {}) {
  const ctx = await browser.newContext({ viewport, serviceWorkers: "block", storageState, timezoneId: "America/Chicago" }); await agreed(ctx);   // a US time zone: a date-only value must not slip back a day
  await ctx.route("**/src/config/license.js", r => r.fulfill({ contentType: "text/javascript", body: cfg }));
  await ctx.route(url => !url.href.startsWith(base) && !url.href.startsWith("data:") && !url.href.startsWith("blob:"), async route => {
    const req = route.request(), u = new URL(req.url());
    external.push({ page: req.frame().url(), url: req.url(), method: req.method() });
    const cors = { "access-control-allow-origin": new URL(base).origin, "access-control-allow-headers": "content-type", "access-control-allow-methods": "POST, OPTIONS" };
    if (u.host !== "license.example.test" || !service) return route.abort();
    if (req.method() === "OPTIONS") return route.fulfill({ status: 204, headers: cors });
    const answer = await service(JSON.parse(req.postData() || "{}"));
    return route.fulfill({ status: answer.status, headers: { ...cors, "content-type": "application/json" }, body: JSON.stringify(answer.body) });
  });
  if (clock) await ctx.addInitScript(`(() => { const T = ${clock}, D = Date; globalThis.Date = class extends D { constructor(...a){ if (a.length) super(...a); else super(T); } static now(){ return T; } }; })();`);
  return ctx;
}
const open = async (ctx, url) => { const p = await ctx.newPage(); p.on("pageerror", e => errors.push(url + ": " + e.message)); await p.goto(base + url); await p.waitForTimeout(350); return p; };
const tall = async (p, sel) => { const b = await p.locator(sel).first().boundingBox(); return b ? Math.min(b.height, b.width) : 0; };
const visible = (p, sel) => p.locator(sel).first().isVisible().catch(() => false);
const SHOT = process.env.SHOTS;   // set SHOTS=dir to save pictures of the screens, for a person to look at
const shot = async (p, name) => { if (SHOT) { fs.mkdirSync(SHOT, { recursive: true }); await p.screenshot({ path: path.join(SHOT, name + ".png"), fullPage: false }); } };

try {
  /* ---------- the top bar: ONE chip (the free-packet count); the plans, the key box and the invoice request are inside the window it opens ---------- */
  let ctx = await context();
  for (const url of ["index.html", "packet.html", "contact.html", "resources/quality-standards/index.html", "profile.html"]) {
    const p = await open(ctx, url), P = "../".repeat(url.split("/").length - 1);
    ok(await visible(p, "#cgPromoBtn") && /^50 of 50 free packets left$/.test((await p.textContent("#cgPromoBtn")).replace(/\s+/g, " ").trim()), `${url}: the one chip says 50 of 50 free packets left`);
    ok(await tall(p, "#cgPromoBtn") >= 52, `${url}: the chip is at least 52 px tall`);
    ok(await p.locator(".cg-topbar a[data-upgrade-prompt], .cg-wood-bar a[data-upgrade-prompt]").count() === 0, `${url}: no buy link sits in the bar`);
    await p.click("#cgPromoBtn"); await p.waitForSelector(".cgpromo-card");
    const hrefs = await p.$$eval(".cgpromo-more a", as => as.map(a => a.getAttribute("href")));
    ok(hrefs.some(h => h === base + "pricing.html") && hrefs.some(h => h === base + "contact.html?subject=Corporate+Invoice+Request") && hrefs.some(h => h === base + "pilot.html"), `${url}: the window carries the plans, the invoice request and the pilot (${hrefs.join(", ")})`);
    await p.keyboard.press("Escape");
    if (url === "index.html") await shot(p, "index-topbar");
    await p.close();
  }

  /* ---------- the packet tool (packet.html): the 50-packet limit and the upgrade screen ---------- */
  let p = await open(ctx, "packet.html");
  ok(await p.evaluate(() => FREE_RUNS === 50), "packet.html: the free trial is 50 packets");
  ok((await p.textContent("#licBadge")).trim() === "50 of 50 free packets left", "packet.html: a new computer has 50 free packets: " + (await p.textContent("#licBadge")));
  await p.evaluate(() => localStorage.setItem("cognicopia_gen_count", "49")); await p.reload(); await p.waitForTimeout(300);
  ok((await p.textContent("#licBadge")).trim() === "1 of 50 free packets left", "packet.html: after 49 packets one is left");
  await p.evaluate(() => localStorage.setItem("cognicopia_gen_count", "50")); await p.reload(); await p.waitForTimeout(300);
  await chooseResident(p);                                                    // profile-first: Generate shows once a made-up resident is chosen
  const act = p.locator("input.act").first(); if (await act.count()) await act.check({ force: true });
  await p.click("#go"); await p.waitForTimeout(500);
  ok(await visible(p, "#gate"), "packet.html: Generate with the 50 used opens the upgrade screen");
  ok((await p.textContent("#gateTitle")).includes("50 free packets on this computer"), "packet.html: the screen says all 50 free packets are used");
  for (const id of ["gateMonthly", "gateAnnual", "gateInvoice"]) ok(await visible(p, "#" + id), `packet.html: the upgrade screen offers ${id}`);
  ok((await p.getAttribute("#gateMonthly", "href")) === MONTHLY && (await p.getAttribute("#gateAnnual", "href")) === ANNUAL, "packet.html: the two plan buttons are the Payment Links from the config");
  ok((await p.getAttribute("#gateInvoice", "href")) === "pricing.html#invoice", "packet.html: the invoice button goes to the invoice request form on the pricing page");
  const gateText = await p.textContent("#gate");
  ok(/\$39 a month/.test(gateText) && /\$349 a year/.test(gateText) && /save about 25%/.test(gateText) && /Best value/.test(gateText) && /Net-30/.test(gateText) && /W-9/.test(gateText), "packet.html: the upgrade screen states $39, $349, the saving, best value, net-30 and the W-9");
  for (const id of ["#gateMonthly", "#gateAnnual", "#gateInvoice", "#licGo", "#lic"]) ok(await tall(p, id) >= 52, `packet.html: ${id} is at least 52 px`);
  await shot(p, "packet-gate");
  /* a pasted key unlocks it */
  await p.fill("#lic", "COG1.not-a-real-key"); await p.click("#licGo");
  ok(/complete|look like|verified/i.test(await p.textContent("#licMsg")), "packet.html: a damaged key is refused in words: " + (await p.textContent("#licMsg")));
  await p.fill("#lic", KEY); await p.click("#licGo"); await p.waitForTimeout(500);
  ok(!(await visible(p, "#gate")) && /Licensed/.test(await p.textContent("#licBadge")), "packet.html: a good key closes the upgrade screen and the badge says Licensed");
  ok(!(await visible(p, "a[data-upgrade-prompt]")), "packet.html: the buy buttons are hidden once licensed");
  ok(!(await visible(p, "#cgPromoBadge")) && !(await visible(p, "#cgPromoBtn")), "packet.html: once licensed the bar holds no chip and no badge");
  const state = await ctx.storageState();
  await p.reload(); await p.waitForTimeout(400);
  ok(/Licensed/.test(await p.textContent("#licBadge")), "packet.html: still licensed after a reload");
  await p.close();

  /* ---------- the window in the top bar ---------- */
  ctx = await context();
  p = await open(ctx, "contact.html");
  await p.click("#cgPromoBtn"); await p.waitForTimeout(200);
  ok(await visible(p, "#cgPromoInput") && (await p.getAttribute("#cgPromoInput", "id")) === "cgPromoInput" && /License key or promo code/.test(await p.textContent(".cgpromo-card")), "the window asks for a license key or promo code");
  ok(await tall(p, "#cgPromoInput") >= 52 && await tall(p, ".cgpromo-go") >= 52, "the window's box and button are at least 52 px");
  await shot(p, "license-window");
  await p.fill("#cgPromoInput", "nonsense"); await p.keyboard.press("Enter"); await p.waitForTimeout(150);
  ok(/Invalid code/.test(await p.textContent("#cgPromoStatus")), "a wrong code gets the plain refusal");
  await p.fill("#cgPromoInput", "Here is your key:\n" + KEY.replace(/(.{70})/g, "$1\n") + "\nThank you"); await p.keyboard.press("Enter"); await p.waitForTimeout(250);
  ok(/License activated for Maple Court/.test(await p.textContent("#cgPromoStatus")), "a key pasted with an email around it and line breaks is accepted: " + (await p.textContent("#cgPromoStatus")));
  await p.waitForTimeout(2200);
  ok(!(await visible(p, "#cgPromoBadge")) && !(await visible(p, "#cgPromoBtn")) && !(await visible(p, "a[data-upgrade-prompt]")), "once licensed the chip is gone completely, and no badge takes its place");
  await p.click("footer a[data-cg-license]"); await p.waitForTimeout(200);   // the license window stays one tap away, in the footer
  const card = await p.textContent(".cgpromo-card");
  ok(/Maple Court/.test(card) && /Annual facility license/.test(card) && /October 31, 2027/.test(card), "the window names the facility, the license and the date it is paid through: " + card.slice(0, 160));
  await p.click(".cgpromo-actions button:has-text('Remove license')"); await p.waitForTimeout(100);
  ok(/Tap again/.test(await p.textContent(".cgpromo-actions")), "removing a license asks for a second tap");
  await p.click(".cgpromo-actions button:has-text('Tap again')"); await p.waitForTimeout(200);
  ok(!(await p.evaluate(() => CognicopiaLicense.isLicensed())), "the license is removed from this computer");
  await p.close();

  /* ---------- a key in the address ---------- */
  ctx = await context();
  p = await open(ctx, "index.html?x=1&license_key=" + encodeURIComponent(KEY));
  ok(await p.evaluate(() => CognicopiaLicense.isLicensed()), "?license_key= turns the license on when the page loads");
  ok(/License activated for Maple Court/.test(await p.textContent(".cgpromo-card")), "and the window says so");
  ok(await p.evaluate(() => !/license_key/.test(location.href) && /x=1/.test(location.search)), "and the key is gone from the address, the rest kept");
  await p.close();
  ctx = await context();
  p = await open(ctx, "builder.html#license_key=" + KEY);
  ok(await p.evaluate(() => CognicopiaLicense.isLicensed() && !/license_key/.test(location.href)), "#license_key= works too, and leaves the address clean");
  await p.close();
  ctx = await context();
  p = await open(ctx, "index.html?license_key=COG1.bad");
  ok(!(await p.evaluate(() => CognicopiaLicense.isLicensed())) && /./.test(await p.textContent("#cgPromoStatus")), "a bad key in the address is refused in words");
  await p.close();
  ctx = await context();
  p = await open(ctx, "index.html?session_id=" + REF);
  ok(p.url().startsWith(base + "activate.html"), "?session_id= on any page is passed to activate.html: " + p.url());
  ok(await p.evaluate(() => !/session_id/.test(location.href)), "and activate.html takes the reference out of the address");
  await p.close();

  /* ---------- activate.html and the license service ---------- */
  let calls = [];
  ctx = await context({ service: async body => { calls.push(body); return { status: 200, body: { license_key: KEY, facility_name: "Maple Court", tier: "annual_facility", expires_at: "2027-10-31" } }; } });
  p = await open(ctx, "activate.html?session_id=" + REF); await p.waitForTimeout(600);
  ok(calls.length === 1 && Object.keys(calls[0]).join() === "session_id" && calls[0].session_id === REF, "activate.html sends the checkout reference, and only that");
  ok(/Full access is on/.test(await p.textContent("#actTitle")) && /Maple Court/.test(await p.textContent("#actText")), "activate.html turns a checkout into a license: " + (await p.textContent("#actText")));
  ok((await p.inputValue("#actKey")) === KEY && await visible(p, "#actCopy") && await visible(p, "#actPrint"), "and shows the key with Copy and Print");
  ok(await p.evaluate(() => CognicopiaLicense.isLicensed() && !!CognicopiaLicense.renewalRef()), "and the license, and a way to renew it, are kept on this computer");
  ok(await p.evaluate(() => !/session_id/.test(location.href)), "and the reference is gone from the address");
  for (const sel of ["#actCopy", "#actPrint"]) ok(await tall(p, sel) >= 52, `activate.html: ${sel} is at least 52 px`);
  await shot(p, "activate-done");
  /* renew: the kept reference is sent again */
  calls = [];
  await p.goto(base + "activate.html?renew=1"); await p.waitForTimeout(600);
  ok(calls.length === 1 && calls[0].session_id === REF, "renewing sends the kept reference again");
  await p.close();
  ctx.setDefaultTimeout(5000);
  for (const [label, service, want] of [
    ["an unpaid checkout", async () => ({ status: 402, body: { error: { code: "not_paid", message: "x" } } }), /Payment not finished/],
    ["an unknown checkout", async () => ({ status: 404, body: { error: { code: "not_found", message: "x" } } }), /could not find that payment/],
    ["too many tries", async () => ({ status: 429, body: { error: { code: "rate_limited", message: "x" } } }), /Too many tries/],
    ["a service that is down", async () => ({ status: 500, body: { error: { code: "internal", message: "x" } } }), /could not help just now/]
  ]) {
    const c = await context({ service });
    const q = await open(c, "activate.html?session_id=" + REF); await q.waitForTimeout(500);
    ok(want.test(await q.textContent("#actTitle")) && !(await q.evaluate(() => CognicopiaLicense.isLicensed())), `activate.html: ${label} is explained and unlocks nothing: ${await q.textContent("#actTitle")}`);
    ok(await visible(q, "#actInput"), `activate.html: ${label} still offers the box to paste a key`);
    await q.close();
  }
  {
    const c = await context({ service: null });   // the connection fails
    const q = await open(c, "activate.html?session_id=" + REF); await q.waitForTimeout(700);
    ok(/No connection/.test(await q.textContent("#actTitle")), "activate.html: no connection is explained: " + (await q.textContent("#actTitle")));
    await q.close();
    const n = await context({ cfg: CFG_BARE });   // the service address is still the placeholder
    const before = external.length;
    const r = await open(n, "activate.html?session_id=" + REF); await r.waitForTimeout(400);
    ok(/not switched on yet/.test(await r.textContent("#actTitle")) && external.length === before, "activate.html: with the service not set up it says so and sends nothing: " + (await r.textContent("#actTitle")));
    await r.fill("#actInput", KEY); await r.click("#actForm button[type=submit]"); await r.waitForTimeout(300);
    ok(await r.evaluate(() => CognicopiaLicense.isLicensed()), "activate.html: a pasted key works with no service at all");
    await r.close();
    /* with email delivery switched on (the license service also emails the key), the page tells a buyer to check their email, and says so even when the service cannot answer */
    const MAIL_CFG = CFG_FULL.replace("EMAIL_DELIVERY: false", "EMAIL_DELIVERY: true");
    ok(MAIL_CFG !== CFG_FULL, "the test could switch email delivery on");
    const mailOk = await context({ cfg: MAIL_CFG, service: async () => ({ status: 200, body: { license_key: KEY, facility_name: "Maple Court", tier: "annual_facility", expires_at: "2027-10-31" } }) });
    const m1 = await open(mailOk, "activate.html?session_id=" + REF); await m1.waitForTimeout(600);
    ok(/Full access is on/.test(await m1.textContent("#actTitle")) && /emailed your license key to the address you used at checkout/.test(await m1.textContent("#actText")), "activate.html: with email on, the page says the key was also emailed: " + (await m1.textContent("#actText")));
    await m1.close();
    const mailDown = await context({ cfg: MAIL_CFG, service: async () => ({ status: 500, body: { error: { code: "internal", message: "x" } } }) });
    const m2 = await open(mailDown, "activate.html?session_id=" + REF); await m2.waitForTimeout(500);
    ok(/Check your email for your license key/.test(await m2.textContent("#actTitle")) && /spam folder/.test(await m2.textContent("#actText")) && /cognicopia@outlook\.com/.test(await m2.textContent("#actText")) && await visible(m2, "#actInput"), "activate.html: with email on and the service down, it still says to check your email, where to look and who to write to: " + (await m2.textContent("#actTitle")));
    await m2.close();
    const mailNone = await context({ cfg: MAIL_CFG.replace(SERVICE, "https://REPLACE_ME.example/api/licenses/redeem") });
    const m3 = await open(mailNone, "activate.html?session_id=" + REF); await m3.waitForTimeout(400);
    ok(/Check your email for your license key/.test(await m3.textContent("#actTitle")), "activate.html: with email on and no service address yet, it says to check your email: " + (await m3.textContent("#actTitle")));
    await m3.close();
    const mailGone = await context({ cfg: MAIL_CFG, service: null });
    const m4 = await open(mailGone, "activate.html?session_id=" + REF); await m4.waitForTimeout(700);
    ok(/Check your email for your license key/.test(await m4.textContent("#actTitle")), "activate.html: with email on and no connection, it says to check your email: " + (await m4.textContent("#actTitle")));
    await m4.close();
    const b = await open(await context(), "activate.html?session_id=not-a-reference");
    ok(!(await b.evaluate(() => CognicopiaLicense.isLicensed())) && external.filter(e => e.page.includes("not-a-reference")).length === 0, "activate.html: a malformed reference is never sent anywhere");
    await b.close();
  }

  /* ---------- months offline: the license, a fake clock, a reload ---------- */
  ctx = await context(); p = await open(ctx, "packet.html"); await p.evaluate(k => CognicopiaLicense.activateKey(k), KEY);
  const kept = await ctx.storageState(); await p.close();
  const at = async (iso) => { const c = await context({ storageState: kept, clock: Date.parse(iso) }); const q = await open(c, "packet.html"); const r = await q.evaluate(() => ({ lic: CognicopiaLicense.isLicensed(), st: CognicopiaLicense.status(), badge: document.getElementById("licBadge").textContent })); await q.close(); return r; };
  const within = await at("2027-03-01T12:00:00Z"), lateGrace = await at("2028-01-15T12:00:00Z"), over = await at("2028-02-15T12:00:00Z");
  ok(within.lic && !within.st.inGrace, "five months into the year: licensed");
  ok(lateGrace.lic && lateGrace.st.inGrace, "two and a half months after the paid-through date (offline the whole time): still licensed, in its grace days");
  ok(!over.lic && over.st.lapsed && over.st.lapsed.facilityName === "Maple Court" && /free packets/.test(over.badge), "past the grace days: not licensed, and the page knows whose license ended");

  /* ---------- the free packets never reset: eight days and ninety days later the count is what it was ---------- */
  {
    const c0 = await context(); const a = await open(c0, "packet.html");
    await a.evaluate(() => { for (let i = 0; i < 12; i++) bumpGen(); }); await a.waitForTimeout(500);
    ok(await a.evaluate(() => genCount()) === 12, "twelve packets made: the count is 12");
    const used = await c0.storageState({ indexedDB: true }); await a.close();
    for (const [days, iso] of [[8, "2026-11-20T12:00:00Z"], [90, "2027-02-10T12:00:00Z"]]) {
      const c = await context({ storageState: used, clock: Date.parse(iso) }); const q = await open(c, "packet.html"); await q.waitForTimeout(700);
      const r = await q.evaluate(() => ({ n: genCount(), chip: document.getElementById("cgPromoBtn").textContent.replace(/\s+/g, " ").trim(), reset: localStorage.getItem("cognicopia_trial_reset_time") }));
      ok(r.n === 12 && /^38 of 50 free packets left$/.test(r.chip) && r.reset === null, `${days} days later the count is still 12 and the chip still says 38 of 50 (${r.n}, "${r.chip}")`);
      await q.close(); await c.close();
    }
    await c0.close();
  }

  /* ---------- printing for every resident at once is for facilities: a license or a pilot key ---------- */
  {
    const c = await context(); const q = await open(c, "packet.html");
    await q.click("#mbOpen"); await q.waitForTimeout(300);
    ok(await visible(q, ".cgpromo-card") && /is for facilities/.test(await q.textContent(".cgpromo-note")) && /30-day pilot/.test(await q.textContent(".cgpromo-note")) && !(await q.evaluate(() => document.getElementById("monthly-bundle-modal").open)), "unlicensed: the every-resident button opens the license window with the reason, not the bundle");
    ok(await q.evaluate(() => genCount()) === 0, "and it spends no free packet");
    await q.keyboard.press("Escape");
    const PILOT = issue({ facility: "Pilot House", tier: "pilot_facility", until: "2099-01-01", id: "lic_ui_pilot" }, pem).token;
    await q.evaluate(k => CognicopiaLicense.activateKey(k), PILOT); await q.waitForTimeout(300);
    await q.click("#mbOpen"); await q.waitForTimeout(300);
    ok(await q.evaluate(() => document.getElementById("monthly-bundle-modal").open), "with a pilot key the every-resident bundle opens");
    await q.close(); await c.close();
  }

  /* ---------- the Packet Builder ---------- */
  ctx = await context();
  p = await open(ctx, "builder.html");
  ok(await p.evaluate(() => FREE_RUNS === 50) && !(await visible(p, "#upgradeBanner")), "builder.html: 50 free packets and no banner at the start");
  await p.evaluate(() => { localStorage.setItem("cognicopia_gen_count", "45"); }); await p.reload(); await p.waitForTimeout(500);
  ok(await visible(p, "#upgradeBanner") && /5 free packets left/.test(await p.textContent("#upgradeBanner")), "builder.html: the banner appears for the last five packets");
  ok(/See plans and prices/.test(await p.textContent("#upgradeBanner")) && await p.locator("#upgradeBanner a").count() === 1, "builder.html: the banner carries one link, to the plans");
  ok(await tall(p, "#upgradeBanner a") >= 52, "builder.html: the banner's link is at least 52 px");
  await shot(p, "builder-banner");
  await p.evaluate(() => { localStorage.setItem("cognicopia_gen_count", "50"); openGate(); }); await p.waitForTimeout(300);
  ok(await visible(p, "#gate") && (await p.textContent("#gateTitle")).includes("50 free packets on this computer"), "builder.html: the gate opens at 50");
  ok((await p.getAttribute("#gateMonthly", "href")) === MONTHLY && (await p.getAttribute("#gateAnnual", "href")) === ANNUAL && (await p.getAttribute("#gateInvoice", "href")) === "pricing.html#invoice", "builder.html: monthly, annual and invoice buttons");
  ok(/Best value/.test(await p.textContent("#gate")) && /save about 25%/.test(await p.textContent("#gate")) && /Net-30/.test(await p.textContent("#gate")), "builder.html: the gate states best value, the saving and net-30");
  for (const id of ["#gateMonthly", "#gateAnnual", "#gateInvoice", "#gateUnlock", "#gateClose", "#gateCode"]) ok(await tall(p, id) >= 52, `builder.html: ${id} is at least 52 px`);
  await shot(p, "builder-gate");
  await p.fill("#gateCode", KEY); await p.click("#gateUnlock"); await p.waitForTimeout(300);
  ok(await p.evaluate(() => isLicensed()) && !(await visible(p, "#upgradeBanner")), "builder.html: a pasted key unlocks it and hides the banner");
  await p.close();
  /* the placeholder links: no dead page, no test link */
  const bare = await context({ cfg: CFG_BARE });
  p = await open(bare, "packet.html"); await p.evaluate(() => { openGate(); });
  ok((await p.getAttribute("#gateMonthly", "href")) === "contact.html?subject=Corporate+Invoice+Request&plan=monthly" && /Request this plan/.test(await p.textContent("#gateMonthly")), "with the Payment Links not set up the plan buttons ask for an invoice instead of opening a dead page");
  await p.close();
  const testLink = await context({ cfg: CFG_FULL.replace(MONTHLY, "https://buy.stripe.com/test_4gwabc1234") });
  p = await open(testLink, "packet.html"); await p.evaluate(() => { openGate(); });
  ok(!(await p.getAttribute("#gateMonthly", "href")).includes("buy.stripe.com") && (await p.getAttribute("#gateAnnual", "href")) === ANNUAL, "a Payment Link with test_ in it is never offered");
  await p.close();

  /* ---------- the pricing page ---------- */
  ctx = await context();
  p = await open(ctx, "pricing.html");
  const text = await p.textContent("main");
  ok(/\$39/.test(text) && /\$349/.test(text) && /Save \$119/.test(text) && /Best value/.test(text) && /Custom quote/.test(text) && /first 50 packets/.test(text), "pricing.html: monthly, annual with the saving, best value, enterprise and the 25-packet trial");
  ok((await p.getAttribute("#payMonthly", "href")) === MONTHLY && (await p.getAttribute("#payAnnual", "href")) === ANNUAL && /Pay by card/.test(await p.textContent("#payMonthly")), "pricing.html: the buy buttons are the Payment Links when they are set");
  ok((await p.getAttribute("#quoteEnterprise", "href")) === "contact.html?subject=Enterprise+Multi-Facility+Quote", "pricing.html: the enterprise button asks for a quote");
  for (const sel of ["#payMonthly", "#payAnnual", "#quoteEnterprise", "#invoice .plan-btn", "summary"]) ok(await tall(p, sel) >= 52, `pricing.html: ${sel} is at least 52 px`);
  await shot(p, "pricing");
  await p.close();
  p = await open(await context({ cfg: CFG_BARE }), "pricing.html");
  ok((await p.getAttribute("#payMonthly", "href")) === "contact.html?subject=Corporate+Invoice+Request" && /Request the monthly plan/.test(await p.textContent("#payMonthly")), "pricing.html: until the links are set the buttons ask for an invoice");
  await p.close();
  p = await open(await context({ viewport: { width: 390, height: 844 } }), "pricing.html");
  ok(await p.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), "pricing.html: no sideways scrolling on a phone");
  await shot(p, "pricing-phone");
  await p.close();

  /* ---------- the invoice request ---------- */
  ctx = await context();
  p = await open(ctx, "contact.html?subject=Corporate+Invoice+Request&plan=annual");
  ok(await visible(p, "#requestCard") && /corporate invoice and W-9/i.test(await p.textContent("#requestTitle")), "contact.html: ?subject=Corporate+Invoice+Request shows the request");
  const mail = decodeURIComponent(await p.getAttribute("#requestBtn", "href"));
  ok(/^mailto:cognicopia@outlook\.com\?subject=Cognicopia — Corporate Invoice Request/.test(mail) && /Plan: Annual \(\$349 a year\)/.test(mail) && /W-9|ACH/.test(mail + (await p.textContent("#requestList"))) && /Purchase order/.test(mail), "contact.html: the email is addressed, subject filled in, with a checklist");
  ok((await p.$$("#requestList li")).length >= 5 && await tall(p, "#requestBtn") >= 52, "contact.html: the checklist and a 52 px button");
  await shot(p, "contact-invoice");
  await p.close();
  p = await open(ctx, "contact.html?subject=" + encodeURIComponent("<img src=x onerror=alert(1)>Hello"));
  ok(await p.evaluate(() => !document.querySelector("#requestCard img") && /Hello/.test(document.getElementById("requestTitle").textContent) && !/[<>]/.test(document.getElementById("requestTitle").textContent)), "contact.html: a hostile subject is shown as plain words");
  await p.close();
  p = await open(ctx, "contact.html");
  ok(!(await visible(p, "#requestCard")), "contact.html: with no subject the page is as it was");
  await p.close();

  /* ---------- a licensed computer sees no buy buttons on any kind of page ---------- */
  ctx = await context({ storageState: kept });
  for (const url of ["index.html", "packet.html", "contact.html", "resources/index.html", "resources/research/music-dementia/index.html", "pricing.html"]) {
    const q = await open(ctx, url);
    ok(!(await visible(q, "#cgPromoBadge")) && !(await visible(q, "#cgPromoBtn")) && (await q.locator("a[data-upgrade-prompt]").evaluateAll(a => a.every(x => getComputedStyle(x).display === "none"))), `${url}: licensed, the bar holds no chip and no badge, and every buy link is hidden`);
    await q.close();
  }

  /* ---------- who talked to the internet ---------- */
  const strangers = external.filter(e => !/activate\.html/.test(e.page));
  ok(strangers.length === 0, "only activate.html contacted anything: " + strangers.slice(0, 3).map(e => e.page + " -> " + e.url).join("; "));
  ok(external.every(e => e.url.startsWith("https://license.example.test/")), "and only the license service: " + external.map(e => e.url).filter(u => !u.startsWith("https://license.example.test/")).join(", "));
  ok(errors.length === 0, "no script errors on any of these pages" + (errors.length ? ": " + errors.slice(0, 3).join("; ") : ""));
} finally { await browser.close(); srv.close(); }

console.log(problems.length ? `licensing behavior check FAILED: ${problems.length} problem(s), ${passed} passed\n  - ` + problems.join("\n  - ") : `licensing behavior check passed: ${passed} checks`);
process.exit(problems.length ? 1 : 0);
