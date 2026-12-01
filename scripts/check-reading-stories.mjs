#!/usr/bin/env node
/* =====================================================================
   The reading stories (assets/services/readingStories.js, CogniStories), in node:

     entries    unique ids "rd-<decade>-<slug>", sane scene years, a title, everyday tags, a blank faith, review marks listed in REVIEW,
                and the file is listed as hand-written in scripts/build-services.mjs
     words      every text 150 to 250 words in paragraphs, exactly two talk lines that invite and never test, one or two staff tips
     dignity    no loss, quiz, illness, war or military words, the safety rules (src/pcg/data/safety.json) and CM.dignity.lint clean,
                no year, age or digit printed, no he/she/his/her/him, no church, prayer or hymn words, no brand, no quoted span over
                eight words, and a dated word (sock hop, big band) always agrees with the scene's own years
     coverage   at least four stories in each decade from the 1920s to the 1970s, and at least six inside the years of every birth
                year 1915 to 1965
     pick       only fitting stories, never one the avoid function rejects (title, text or talk), preferred tags first, the same
                answer for the same seed, the decades given when there is no birth year, and a Month (four picks with the variety
                memory) never repeats a story
   Node built-ins only. Run: node scripts/check-reading-stories.mjs
   ===================================================================== */
import fs from "fs";
import path from "path";
import vm from "vm";
import { fileURLToPath } from "url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = f => fs.readFileSync(path.join(ROOT, f), "utf8");
let passed = 0; const problems = [];
const ok = (c, m) => { if (c) passed++; else problems.push(m); };

function world(withVariety = true) {
  const m = {};
  const ctx = vm.createContext({ console }); ctx.globalThis = ctx; ctx.window = ctx; ctx.self = ctx;
  ctx.localStorage = { getItem: k => (k in m ? m[k] : null), setItem: (k, v) => { m[k] = String(v); }, removeItem: k => { delete m[k]; } };
  const files = ["assets/services/eraWindow.js"].concat(withVariety ? ["assets/services/variety.js"] : [], ["assets/services/readingStories.js"]);
  for (const f of files) vm.runInContext(read(f), ctx, { filename: f });
  return ctx;
}
function rng(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/* the rulebook's dignity filter, loaded the way a page loads it, so its safety rules are live */
const CM = (() => {
  const ctx = vm.createContext({ console, Date, Math, JSON, Object, Array, String, Number, RegExp, Map, Set, WeakMap, Error, Intl, parseInt, parseFloat, isFinite, isNaN });
  ctx.globalThis = ctx; ctx.window = ctx;
  for (const f of ["assets/pcg/pcg-data.bundle.js", "src/pcg/prng.js", "src/pcg/matrix.js", "src/engine/ClinicalMatrix.js"]) vm.runInContext(read(f), ctx, { filename: f });
  return ctx.CognicopiaClinicalMatrix;
})();
ok(!!CM && CM.dignity && typeof CM.dignity.lint === "function", "the rulebook's dignity filter loads");
ok(CM.dignity.lint("Tell me if you remember the fair.").length > 0 && CM.dignity.lint("a sticker for homework").length > 0, "the dignity filter is live, with the safety rules (a memory-quiz line is caught)");

const w = world(), S = w.CogniStories, E = w.CogniEra, V = w.CogniVariety;
ok(!!S && Array.isArray(S.ALL), "CogniStories loads");
if (!S || !Array.isArray(S.ALL)) { console.error("reading stories check FAILED: the file did not load"); process.exit(1); }

const safety = JSON.parse(read("src/pcg/data/safety.json")), banned = safety.banned.map(b => new RegExp(b.pattern, b.flags));
/* the bank check's lists (scripts/check-variety.mjs), word for word */
const LOSS = /\b(war|wars|death|dead|die|died|dying|kill|killed|killing|gun|guns|bomb|bombs|funeral|lonely|grave|cancer|stroke|hurt|pain|sick)\b/i;
const QUIZ = /\b(do you remember|can you recall|quiz|test your|guess|correct answer|wrong)\b/i;
const ILLNESS = /\b(ill|illness|hospital|doctor|medicine|fever|flu|cough|passed away|lost|missing|grief|grieving|widow|widower|orphan|accident|ambulance|cemetery|remember|recall|forgot|forget)\b/i;
const WAR = /\b(war|wars|wartime|soldiers?|army|navy|marines?|military|troops|battles?|bombs?|bombers?|guns?|rifles?|combat|enemy|veterans?|uniforms?|draft|drafted|rations?|rationing|victory gardens?|air raids?|blackouts?|enlist|enlisted|sergeant|lieutenant|platoon|regiment|weapons?|v-?[ej] day|pearl harbor)\b/i;
const CHURCH = /\b(church|churches|chapel|pray|prays|prayed|prayer|prayers|praying|hymns?|bible|god|lord|sermon|pastor|priest|minister|rabbi|synagogue|mosque|temple|choir|bless|blessed|blessing|grace|sacred|holy|heaven|angels?|amen|worship|faith|christmas|easter|hanukkah|passover|ramadan|saints?|sunday school)\b/i;
const PRONOUN = /\b(he|she|his|her|hers|him|himself|herself)\b/i;
const YEAR_AGE = /\d|\byears? old\b|\b(age|aged)\s+(of\s+)?(\d|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty)\b|\bbirthday number\b/i;
const BRAND = /\b(coca-?cola|coke|pepsi|ford|chevrolet|chevy|buick|cadillac|sears|woolworth'?s?|kodak|hershey'?s?|kellogg'?s?|campbell'?s?|jell-?o|tupperware|schwinn|disney|elvis|beatles)\b/i;
const INVITE = /^(What|Which|Where|Who|How|Would|Tell me)\b/;

/* ---------- entries ---------- */
const seen = new Set();
for (const e of S.ALL) {
  const id = e.id || "(no id)";
  ok(/^rd-(1920|1930|1940|1950|1960|1970)-[a-z0-9]+(-[a-z0-9]+)*$/.test(id), `${id}: the id is not rd-<decade>-<slug> for the 1920s to the 1970s`);
  ok(!seen.has(id), `${id}: duplicate id`); seen.add(id);
  const y = e.years, dec = S.decadeOf(e);
  ok(Array.isArray(y) && y.length === 2 && Number.isInteger(y[0]) && Number.isInteger(y[1]) && y[0] >= 1915 && y[1] <= 1990 && y[0] <= y[1] && y[1] - y[0] <= 25,
    `${id}: the years ${JSON.stringify(y)} are not a sane scene span`);
  ok(y && dec + 9 >= y[0] && dec <= y[1], `${id}: the decade in the id (${dec}s) is outside the scene's years ${JSON.stringify(y)}`);
  ok(typeof e.title === "string" && e.title.length >= 8 && e.title.length <= 48 && !/story ?time/i.test(e.title), `${id}: a title of 8 to 48 characters, never "story time"`);
  ok(Array.isArray(e.tags) && e.tags.length >= 2 && e.tags.every(t => /^[a-z][a-z ]*$/.test(t)), `${id}: two or more lower-case everyday tags`);
  ok(e.faith === "", `${id}: faith must stay "" (no story is written for a faith yet)`);
  ok(typeof e.review === "boolean", `${id}: review is true or false`);

  const n = S.wordCount(e.text), paras = S.paragraphs(e);
  ok(n >= 150 && n <= 250, `${id}: ${n} words (150 to 250)`);
  ok(paras.length >= 3 && paras.every(p => p.trim().length > 20) && !/\n{3,}/.test(e.text) && e.text === e.text.trim(), `${id}: at least three paragraphs split by one blank line`);

  ok(Array.isArray(e.talk) && e.talk.length === 2, `${id}: exactly two talk lines`);
  for (const t of e.talk || []) {
    ok(INVITE.test(t) && /[?.]$/.test(t) && t.length <= 110, `${id}: the talk line "${t}" is not a short invitation ("What would you have ...?", "Tell me about ...")`);
    ok(!/\b(remember|recall|correct|right answer|name the|what year|how many|which year)\b/i.test(t), `${id}: the talk line "${t}" tests instead of inviting`);
  }
  ok(Array.isArray(e.tips) && e.tips.length >= 1 && e.tips.length <= 2, `${id}: one or two tips`);
  for (const t of e.tips || []) {
    ok(t.length >= 20 && t.length <= 170, `${id}: a tip of 20 to 170 characters: "${t}"`);
    ok(!/hand-over-hand|\bensures?\b|guarantee|\bproves?\b|therapy|therapeutic|improves?\b|\bclinical/i.test(t), `${id}: the tip "${t}" claims too much or says hand-over-hand`);
    ok(!/\{(?!name\})[^}]*\}/.test(t), `${id}: the tip "${t}" has a placeholder other than {name}`);
  }

  const printed = [e.title, e.text].concat(e.talk || []).join("\n");
  const all = [printed].concat((e.tips || []).map(t => t.replace(/\{name\}/g, "Ada"))).join("\n");
  ok(!LOSS.test(all) && !QUIZ.test(all), `${id}: loss or quiz wording (${(all.match(LOSS) || all.match(QUIZ) || [""])[0]})`);
  ok(!ILLNESS.test(all), `${id}: illness, loss or memory wording (${(all.match(ILLNESS) || [""])[0]})`);
  for (const re of banned) ok(!re.test(all), `${id}: breaks the safety rule ${re.source.slice(0, 40)} (${(all.match(re) || [""])[0]})`);
  const lint = CM.dignity.lint(all); ok(lint.length === 0, `${id}: the dignity filter objects: ${lint.join(", ")}`);
  ok(!YEAR_AGE.test(printed), `${id}: a year, an age or a digit is printed (${(printed.match(YEAR_AGE) || [""])[0]})`);
  ok(!PRONOUN.test(all), `${id}: he, she, his, her or him (${(all.match(PRONOUN) || [""])[0]})`);
  ok(!CHURCH.test(all), `${id}: church, prayer or hymn wording (${(all.match(CHURCH) || [""])[0]})`);
  ok(!WAR.test(all), `${id}: war or military wording (${(all.match(WAR) || [""])[0]})`);
  ok(!BRAND.test(all), `${id}: a brand or a named star (${(all.match(BRAND) || [""])[0]})`);
  ok(!/!{2,}|\?{2,}/.test(all), `${id}: no shouting`);
  const quotes = printed.match(/"[^"]*"|“[^”]*”/g) || [];
  ok(quotes.every(q => S.wordCount(q) <= 8), `${id}: a quoted span over eight words`);

  /* a dated word (a sock hop, a big band) must agree with the scene: anyone whose years touch the scene may also meet the dated thing */
  let lostTo = 0;
  for (let by = 1880; by <= 1985; by++) if (E.overlaps(y[0], y[1], by) && !E.datedOk(printed, by)) lostTo++;
  ok(lostTo === 0, `${id}: names a dated thing outside its own scene years (it would be withheld from ${lostTo} birth years its years touch)`);
}
ok(S.ALL.length >= 24, `at least 24 stories (${S.ALL.length})`);

/* ---------- review list and the services audit ---------- */
const flagged = S.ALL.filter(e => e.review === true).map(e => e.id);
ok(Array.isArray(S.REVIEW) && S.REVIEW.length === flagged.length && flagged.every(id => S.REVIEW.includes(id)), `REVIEW lists every story marked review:true (${(S.REVIEW || []).length} of ${flagged.length})`);
const doc = fs.existsSync(path.join(ROOT, "docs/reading-stories-review.md")) ? read("docs/reading-stories-review.md") : "";
ok(doc.length > 0, "docs/reading-stories-review.md exists");
ok(!/\{\{|\{%/.test(doc), "the review document holds no Liquid opener");
for (const e of S.ALL) ok(doc.includes(e.title) && doc.includes(e.id), `the review document lists "${e.title}" (${e.id})`);
const head = read("assets/services/readingStories.js").slice(0, 600);
ok(/hand-written/i.test(head) && !/built from src\/services|Do not edit this file/.test(head), "the file's first lines say it is hand-written");
const { HAND_WRITTEN } = await import("./build-services.mjs");
ok(HAND_WRITTEN.includes("readingStories.js"), "readingStories.js is listed in HAND_WRITTEN in scripts/build-services.mjs");

/* ---------- coverage ---------- */
for (let d = 1920; d <= 1970; d += 10) { const c = S.ALL.filter(e => S.decadeOf(e) === d).length; ok(c >= 4, `the ${d}s hold only ${c} stories (need 4)`); }
for (let by = 1915; by <= 1965; by++) { const c = S.ALL.filter(e => S.fits(e, by)).length; ok(c >= 6, `born ${by}: only ${c} stories inside their years (need 6)`); }
ok(S.ALL.every(e => S.fits(e, 0, null)), "with no birth year and no decades every story is offered");

/* ---------- pick ---------- */
const ids = l => l.map(e => e.id);
{
  /* only fitting stories, never an avoided one (title, text or talk) */
  for (let by = 1915; by <= 1965; by += 2) {
    V.clear();
    const got = S.pick({ born: by, R: rng(by), n: 99, record: false }), want = S.ALL.filter(e => S.fits(e, by));
    ok(got.length === want.length && got.every(e => S.fits(e, by)) && new Set(ids(got)).size === got.length, `born ${by}: pick hands back exactly the fitting stories, once each`);
  }
  const target = S.ALL.find(e => e.id === "rd-1950-pie-table") || S.ALL[0], born = target.years[0] - 10;
  const byPart = { title: target.title, text: S.paragraphs(target)[1], talk: target.talk[1] };
  for (const [part, needle] of Object.entries(byPart)) {
    V.clear(); let seenIt = 0, seenAvoided = 0;
    for (let i = 0; i < 40; i++) {
      if (ids(S.pick({ born, R: rng(100 + i), n: 99, record: false })).includes(target.id)) seenIt++;
      if (ids(S.pick({ born, R: rng(100 + i), n: 99, record: false, avoid: t => String(t).includes(needle) })).includes(target.id)) seenAvoided++;
    }
    ok(seenIt === 40 && seenAvoided === 0, `an avoid matching the ${part} keeps "${target.title}" out (offered ${seenIt} of 40 times without it, ${seenAvoided} with it)`);
  }
  V.clear();
  const pies = t => /\bpies?\b/i.test(t);
  ok(S.pick({ born: 1945, R: rng(3), n: 99, record: false, avoid: pies }).every(e => !pies([e.title, e.text, ...e.talk].join(" "))), "a whole-word avoid (pie) leaves out every story that mentions it");

  /* preferred tags first */
  for (const [born, prefer, re] of [[1945, ["Baking bread"], /^bak/], [1962, ["gardening"], /^garden/], [1925, ["the railroad"], /^(train|railroad)/], [1950, ["Dance"], /^danc/]]) {
    let first = 0;
    for (let i = 0; i < 20; i++) { V.clear(); const g = S.pick({ born, R: rng(500 + i), n: 3, prefer }); if (g[0] && g[0].tags.some(t => re.test(t))) first++; }
    ok(first === 20, `prefer ${JSON.stringify(prefer)} for born ${born}: a matching story comes first (${first} of 20)`);
  }
  V.clear();
  const noPref = new Set(); for (let i = 0; i < 30; i++) { V.clear(); noPref.add(S.pick({ born: 1945, R: rng(700 + i), n: 1 })[0].id); }
  ok(noPref.size >= 5, `with nothing preferred the first story varies with the seed (${noPref.size} different in 30)`);

  /* the same seed and the same memory give the same answer; R may be a function or an object with next() */
  V.clear(); const a = ids(S.pick({ born: 1940, R: rng(42), n: 5, prefer: ["music"] }));
  V.clear(); const b = ids(S.pick({ born: 1940, R: rng(42), n: 5, prefer: ["music"] }));
  V.clear(); const c = ids(S.pick({ born: 1940, R: { next: rng(42) }, n: 5, prefer: ["music"] }));
  ok(a.length === 5 && JSON.stringify(a) === JSON.stringify(b) && JSON.stringify(a) === JSON.stringify(c), "pick is deterministic for a fixed R");
  const bare = world(false).CogniStories;
  const d1 = ids(bare.pick({ born: 1955, R: rng(9), n: 4 })), d2 = ids(bare.pick({ born: 1955, R: rng(9), n: 4 }));
  ok(d1.length === 4 && JSON.stringify(d1) === JSON.stringify(d2), "without the variety memory, pick is still deterministic for a fixed R");

  /* no birth year: the decades given */
  V.clear();
  for (let i = 0; i < 20; i++) for (const e of S.pick({ decades: [1940, 1950, 1960], R: rng(800 + i), n: 4 }))
    ok(e.years[1] >= 1940 && e.years[0] <= 1969, `no birth year, the 1940s to 1960s: ${e.id} is outside them`);

  /* memory: record only what prints, record:false keeps none, use() marks a spare */
  V.clear(); const three = S.pick({ born: 1950, R: rng(1), n: 3 }), mem = V.used("stories-reading");
  ok(mem.length === 1 && mem[0] === three[0].id, "pick marks only the first story used (the spares stay fresh)");
  S.use(three[1], { born: 1950 }); const mem2 = V.used("stories-reading");
  ok(mem2.length === 2 && mem2[1] === three[1].id, "use() marks a spare that was printed instead");
  V.clear(); S.pick({ born: 1950, R: rng(1), n: 3, record: false }); ok(V.used("stories-reading").length === 0, "record:false marks nothing");

  /* a Month: four picks with the memory never repeat a story, for every birth year, with and without a preference */
  for (let by = 1915; by <= 1965; by++) for (const prefer of [[], ["cooking"], ["music", "dancing"]]) {
    V.clear(); const month = [];
    for (let wk = 0; wk < 4; wk++) { const g = S.pick({ born: by, R: rng(by * 10 + wk), n: 3, prefer, pool: "reading" }); if (g[0]) month.push(g[0].id); }
    ok(month.length === 4 && new Set(month).size === 4, `born ${by}, prefer ${JSON.stringify(prefer)}: a Month repeats a story (${month.join(", ")})`);
  }
  /* and the pool is used through before anything comes back */
  V.clear(); const pool = S.ALL.filter(e => S.fits(e, 1950)), run = [];
  for (let i = 0; i < pool.length; i++) run.push(S.pick({ born: 1950, R: rng(900 + i), n: 1 })[0].id);
  ok(new Set(run).size === pool.length, `born 1950: ${pool.length} picks in a row use every fitting story once (${new Set(run).size} different)`);
  const next = S.pick({ born: 1950, R: rng(999), n: 1 })[0].id;
  ok(!run.slice(-Math.max(1, Math.floor(pool.length / 4))).includes(next), "the first pick of the next round is not one of the most recent quarter");
}

console.log(problems.length
  ? `reading stories check FAILED: ${problems.length} problem(s), ${passed} passed\n  - ` + problems.slice(0, 60).join("\n  - ")
  : `reading stories check passed: ${passed} checks (${S.ALL.length} stories, ${S.REVIEW.length} awaiting the owner's review)`);
process.exit(problems.length ? 1 : 0);
