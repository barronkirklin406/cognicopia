#!/usr/bin/env node
/* =====================================================================
   What goes into a packet's pages (packet.html), the owner's content decisions of November 24, 2026, proved on the page's own makers in a
   real browser and on real PDFs read back with PyMuPDF (made-up residents only):

     no filler      FAMILY, HOME, LOVE, HEART and CHERISH are never put into a grid, a bingo card, the scramble or the tablet's word search
                    as filler: a thin profile's grid fills from the era bank of the person's own years (eraFillWords: CogniBanks.pick and
                    eraWords), and every resident page stays at least 60% full
     single words   no entry with a space, a hyphen, a digit or a period is squashed into one word (Sodashop, Johndeere, FORDF, THEFUZZ) in
                    bingo, the word searches, the crossword or fit-the-words, or the scramble; a bingo cell is one word
     no strange     no city or place the person has no tie to: eraWords holds no city, and the talk and song pages name one only when it is
     city           the person's own town or state
     slang          "the fuzz" and "split-level" are off the 1960s slang list
     proverbs       one proverb page by default ("Finish the Saying"; "Finish the Old Saying" is off), and with both ticked no proverb repeats
     maze           the maze is off by default and in the packet tool is for the early stage only (the Packet Builder's maze keeps its rules)
     spirituals     "Swing low" and "When the saints" are hymns: never for a blank, Catholic or Jewish faith box, offered for a Protestant one
     honest note    "Something to Do" tells staff it is "a job that used to be" theirs only when a row really comes from their own trade
     every word     a word search places every word it is given that fits its grid (200 grids of seven long words, read back from the
                    grid): the page lists only placed words, and random tries alone once left one out of a thin profile's search
   Needs Playwright and PyMuPDF (exit 2 where either is missing). Run: node scripts/check-content-hygiene.mjs
   ===================================================================== */
import fs from "fs";
import os from "os";
import path from "path";
import { spawnSync } from "child_process";
import { loadPlaywright, serve, agreed, agreeToDialogs, chooseResident, makePacket, ROOT } from "./lib/browser.mjs";

const problems = [], errs = []; let passed = 0;
const ok = (c, m) => { if (c) passed++; else problems.push(m); };
const FILLERS = ["FAMILY", "HOME", "LOVE", "HEART", "CHERISH"];

/* ---------- the source itself ---------- */
const packet = fs.readFileSync(path.join(ROOT, "packet.html"), "utf8");
ok(!/the fuzz/i.test(packet) && !/"split-level"/.test(packet), 'the 1960s slang list holds neither "the fuzz" nor "split-level"');
ok(!/famAnchors/.test(packet) && !/no place quite like ____/.test(packet) && !/Cherished memories with ____/.test(packet), "the tablet's word search and fill-ins add no FAMILY, HOME or HEART filler");
const prefMazes = /mazes:\s*\[([^\]]*)\]/.exec(packet);
ok(prefMazes && !/"maze"/.test(prefMazes[1]), `a profile's "mazes" preference does not tick the packet maze (${prefMazes && prefMazes[1]})`);

const { chromium } = loadPlaywright();
const { srv, base } = await serve();
const browser = await chromium.launch();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cg-hygiene-"));
const TOP = 64, BOTTOM = 706;
const PY = `
import sys, json, re
try:
    import pymupdf as fitz
except Exception:
    import fitz
doc = fitz.open(sys.argv[1]); out = []
RES = re.compile(r"PREPARED ESPECIALLY FOR|MADE FOR:")
for i, pg in enumerate(doc):
    text = pg.get_text(); bottom = ${TOP}
    for b in pg.get_text("blocks"):
        if ${TOP} <= b[3] <= ${BOTTOM} + 6: bottom = max(bottom, b[3])
    for d in pg.get_drawings():
        r = d["rect"]
        if r.y0 >= ${TOP} - 1 and r.y1 <= ${BOTTOM} + 6 and (r.width > 0.5 or r.height > 0.5): bottom = max(bottom, r.y1)
    for im in pg.get_image_info():
        r = fitz.Rect(im["bbox"])
        if r.y1 <= ${BOTTOM} + 6: bottom = max(bottom, r.y1)
    out.append({"n": i + 1, "resident": bool(RES.search(text)), "text": text, "util": round((bottom - ${TOP}) / (${BOTTOM} - ${TOP}), 3)})
print(json.dumps(out))
`;
const readPdf = f => { const r = spawnSync("python3", ["-I", "-c", PY, f], { encoding: "utf8", timeout: 120000, maxBuffer: 1 << 27 }); try { return JSON.parse(r.stdout); } catch (e) { return null; } };

const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, serviceWorkers: "block", acceptDownloads: true }); await agreed(ctx);
const p = await ctx.newPage(); await agreeToDialogs(p);
p.on("pageerror", e => errs.push(e.message));
await p.goto(base + "packet.html", { waitUntil: "load" }); await p.waitForTimeout(1000);
await p.evaluate(() => { window.print = () => {}; });

/* ---------- the page's own makers, in the browser ---------- */
const E = await p.evaluate(({ FILLERS }) => {
  const out = {};
  const blank = { first: "", last: "", goes: "", born: NaN, pronoun: "", town: "", state: "", job: "", spouse: "", kids: [], pets: [], hobbies: [], favs: [],
    mil: "", milOk: false, faith: "", avoid: [], mother: "", school: "", firstcar: "", firstjob: "", sibs: [], sibInfo: "", petInfo: "",
    carMake: "", carModel: "", carYear: "", carColor: "", crew: [], holidays: [], staffNotes: [], acts: {} };
  const who = o => Object.assign(readForm(), blank, o, { goes: o.goes || o.first });
  const doc = st => { const D = new Doc(); D.setStage(st); D.who = "Test"; return D; };
  /* every entry the era lists hold, for births 1920 to 1965: the multi-word ones are what a grid must never squash */
  const squashed = new Set(), singles = new Set(), cities = new Set();
  const letters = w => foldAccents(String(w)).toUpperCase().replace(/[^A-Z]/g, "");
  for (let b = 1920; b <= 1965; b += 5) {
    const raw = [...eraBits(b, "words"), ...popBits(b, "words"), ...["culture", "autos", "technology", "printToys", "slang", "radio", "venues", "places", "cities"].flatMap(f => historicalBits(b, f))];
    raw.filter(x => /[\s\-\d.]/.test(String(x).trim())).forEach(x => squashed.add(letters(x)));
    raw.filter(x => !/[\s\-\d.]/.test(String(x).trim())).forEach(x => singles.add(letters(x)));          // "boombox" is a word of its own, whatever "boom box" squashes to
    [...historicalBits(b, "cities"), ...historicalBits(b, "places")].forEach(x => cities.add(String(x)));
  }
  singles.forEach(w => squashed.delete(w));
  ["Sioux City", "New York", "John Deere", "Air Force", "Mary Ann", "square dancing", "Ford F-150", "soda shop", "the fuzz"].forEach(x => squashed.add(letters(x)));
  out.cities = [...cities];
  const bad = list => (list || []).map(w => String(w).toUpperCase().replace(/[^A-Z]/g, "")).filter(w => squashed.has(w) || FILLERS.includes(w));

  /* a thin profile: a first name and a year of birth */
  const thin = who({ first: "Al", born: 1932, stage: "middle" });
  out.thinLex = lexFor(thin).thin;
  out.thinPersonal = bad(personalWords(thin, 9, []));
  out.thinFamily = bad(extractFamilyWords(thin, 9));
  out.thinScramble = bad(scrambleWords(thin, STAGE.middle));
  out.thinFill = eraFillWords(thin, 9);
  out.thinFillBad = bad(out.thinFill);
  { const D = doc("middle"); out.thinBingo = bingoPage(D, thin, STAGE.middle, "brain") || []; out.thinBingoBad = bad(out.thinBingo); }
  { const D = doc("middle"); out.thinSearch = wordSearchPage(D, thin, STAGE.middle, "brain", [[], eraWords(thin.born), tradeGridWords(thin), regionBits(thin, "words")]) || []; out.thinSearchBad = bad(out.thinSearch); out.thinSearchWant = STAGE.middle.words; }
  /* a word search places every word it is given that fits its grid (the page lists only placed words, and random tries alone left one
     out now and then: "5 of 6"): 200 middle-stage grids, 9 by 9, across and down only, of seven long words; each one read back from the grid */
  {
    const seven = ["BLUEBIRD", "SUNSHINE", "KITCHEN", "GARDENS", "HOLIDAY", "PICNICS", "HARVEST"];
    const inGrid = (g, w) => { const n = g.length; for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) for (const [dx, dy] of [[1, 0], [0, 1], [1, 1]]) {
      let k = 0; while (k < w.length && r + k * dy < n && c + k * dx < n && g[r + k * dy][c + k * dx] === w[k]) k++; if (k === w.length) return true; } return false; };
    let short = 0, unseen = 0;
    for (let t = 0; t < 200; t++) { const { grid, placed } = wordSearch(seven, 9, [[1, 0], [0, 1]]); if (placed.length < seven.length) short++; if (placed.some(w => !inGrid(grid, w))) unseen++; }
    out.searchShort = short; out.searchUnseen = unseen;
  }

  /* a profile full of two-word answers */
  const rich = who({ first: "Mabel", born: 1956, stage: "early", town: "Sioux City", state: "New York", carMake: "John Deere", hobbies: ["square dancing", "quilting"],
    kids: ["Mary Ann", "Joe"], mil: "Air Force", job: "secretary", favs: ["soda shop"] });
  const R = { personal: personalWords(rich, 12, []), scramble: scrambleWords(rich, STAGE.early), era: eraWords(rich.born), fill: eraFillWords(rich, 12) };
  { const D = doc("early"); R.bingo = bingoPage(D, rich, STAGE.early, "brain") || []; }
  { const D = doc("early"); R.search = wordSearchPage(D, rich, STAGE.early, "brain", [[], eraWords(rich.born), tradeGridWords(rich), regionBits(rich, "words")]) || []; }
  { const D = doc("early"); R.second = eraSearchPage(D, rich, STAGE.early, "brain", []) || []; }
  { const D = doc("middle"); const m = Object.assign({}, rich, { stage: "middle" }); R.cross = crossPage(D, m, STAGE.middle, "brain") || []; }
  out.rich = {}; for (const k in R) out.rich[k] = { n: (R[k] || []).length, bad: bad(R[k]) };
  out.bingoCells = R.bingo;
  out.richPersonal = R.personal;

  /* no city: eraWords holds none, and a city stays only when it is their own town or state */
  out.eraCity = []; for (let b = 1920; b <= 1965; b += 5) { const w = eraWords(b); for (const c of cities) if (!/\s/.test(c) && w.includes(letters(c))) out.eraCity.push(b + ":" + c); }
  out.tiedNone = tiedPlaces({ town: "Velva", state: "North Dakota" }, ["Chicago", "Las Vegas", "New York City"]);
  out.tiedOwn = tiedPlaces({ town: "Chicago", state: "New York" }, ["Chicago", "Las Vegas", "New York City"]);
  out.slang = [...new Set([1920, 1930, 1940, 1950, 1960, 1970, 1980].flatMap(b => historicalBits(b, "slang")))];

  /* the defaults, the form and the maze rule */
  const CM = window.CognicopiaClinicalMatrix;
  out.defaults = DEFAULT_ON.slice();
  out.ticked = [...document.querySelectorAll(".act")].filter(c => c.checked).map(c => c.value);
  out.mazeAllows = ["early", "middle", "late"].map(st => packetAllows(CM, st, "maze"));
  out.builderMaze = ["early", "middle", "late"].map(st => !!CM.allowed(st, "maze-motor", "builder"));
  out.mazeKinds = {};
  for (const st of ["early", "middle", "late"]) {
    const r = who({ first: "June", born: 1940, stage: st, town: "Velva", job: "teacher", hobbies: ["gardening"] });
    r.acts = { maze: true, dots: true, talk: true }; r.size = "today";
    /* the resident pages up to the print preview, where the maker stops (nothing is saved); seeded as Generate seeds it */
    seedPacket(r.first);
    const g = packetSteps(r, "full", {}); let s = g.next(), guard = 0;
    while (!s.done && !(s.value && s.value.preview) && guard++ < 400) s = g.next();
    unseedPacket();
    out.mazeKinds[st] = s.value && s.value.pages ? s.value.pages.map(x => x.kind).concat(s.value.D.skipped.map(x => "skipped:" + x)) : null;
  }

  /* both proverb pages on one packet: no saying twice */
  { const r = who({ first: "June", born: 1940, stage: "early" }); const D = doc("early");
    const a = sayingsPage(D, r, STAGE.early, "brain") || [], b = provHintPage(D, r, STAGE.early, "brain") || [];
    out.provA = a.map(x => x[0]); out.provB = b.map(x => x[0]); }

  /* spirituals: hymns, by faith */
  const SPIRITUAL = /^(Swing low, sweet|When the saints go marching)/;
  const lyricLeads = faith => { const seen = new Set(); for (let i = 0; i < 40; i++) { const r = who({ first: "Ruth", born: 1935, stage: "early", faith }); const D = doc("early"); (lyricPage(D, r, STAGE.early, "brain") || []).forEach(x => seen.add(x[0])); } return [...seen]; };
  out.spiritual = {};
  for (const f of ["", "Catholic", "Jewish", "Baptist"]) out.spiritual[f || "blank"] = lyricLeads(f).filter(x => SPIRITUAL.test(x));
  out.hymnOff = { blank: hymnOff(who({ faith: "" }), "When the saints go marching in"), baptist: hymnOff(who({ faith: "Baptist" }), "When the saints go marching in") };
  out.kinds = LYRICS.filter(l => SPIRITUAL.test(l[0])).map(l => l[2]);

  /* Something to Do: the note is honest about where the jobs come from */
  const note = job => { const r = who({ first: "June", born: 1940, stage: "early", job }); const D = doc("early"); taskPage(D, r, STAGE.early, "brain"); return D.pages[D.pages.length - 1].note || ""; };
  out.notes = { none: note(""), farmer: note("farmer"), railroad: note("railroad conductor") };
  out.taskLabel = (ACTIVITIES.find(a => a.id === "task") || {}).note;
  return out;
}, { FILLERS });

ok(E.thinLex === true, "control: Al, with a first name and a year, is a thin profile");
ok(!E.thinPersonal.length && !E.thinFamily.length && !E.thinScramble.length, `a thin profile's own words hold no filler or squashed entry (${[...E.thinPersonal, ...E.thinFamily, ...E.thinScramble].join(", ")})`);
ok(E.thinFill.length >= 9 && !E.thinFillBad.length, `a thin grid fills from the era bank of their years: ${E.thinFill.length} single words (${E.thinFill.slice(0, 8).join(", ")}), none bad (${E.thinFillBad.join(", ")})`);
ok(E.thinBingo.length >= 8 && !E.thinBingoBad.length, `a thin profile's bingo card has no FAMILY, HOME or LOVE and nothing squashed (${E.thinBingoBad.join(", ")}): ${E.thinBingo.join(", ")}`);
ok(E.thinSearch.length >= Math.min(E.thinSearchWant, 6) && !E.thinSearchBad.length, `a thin profile's word search is filled (${E.thinSearch.length} of ${E.thinSearchWant}) with no filler or squashed word (${E.thinSearchBad.join(", ")})`);
ok(E.searchShort === 0 && E.searchUnseen === 0, `a word search places every word it is given that fits, and each one it lists is in its grid (200 grids of seven long words: ${E.searchShort} left one out, ${E.searchUnseen} listed one it did not hold)`);
for (const [k, v] of Object.entries(E.rich)) ok(!v.bad.length, `two-word answers are left out of the ${k} words, never squashed (${v.bad.join(", ")})`);
ok(E.rich.bingo.n > 0 && E.rich.search.n > 0 && E.rich.cross.n > 0, `control: the bingo card, the word search and fit-the-words were made (${E.rich.bingo.n}, ${E.rich.search.n}, ${E.rich.cross.n})`);
ok(E.richPersonal.includes("QUILTING") && E.richPersonal.includes("JOE"), `control: the single-word answers stay (${E.richPersonal.join(", ")})`);
ok(E.bingoCells.every(w => /^[A-Z]+$/.test(w)), `every bingo cell is one word (${E.bingoCells.filter(w => !/^[A-Z]+$/.test(w)).join(", ")})`);
ok(!E.eraCity.length, `eraWords holds no city (${E.eraCity.slice(0, 6).join(", ")})`);
ok(E.tiedNone.length === 0, `a resident from Velva, North Dakota is given no city (${E.tiedNone.join(", ")})`);
ok(E.tiedOwn.includes("Chicago") && E.tiedOwn.includes("New York City") && !E.tiedOwn.includes("Las Vegas"), `a city stays when it is their own town or state (${E.tiedOwn.join(", ")})`);
ok(!E.slang.some(x => /fuzz|split-level/i.test(x)), `the slang lists hold neither "the fuzz" nor "split-level" (${E.slang.filter(x => /fuzz|split/i.test(x)).join(", ")})`);
ok(E.defaults.includes("sayings") && !E.defaults.includes("provhint") && !E.defaults.includes("maze"), `one proverb page and no maze by default (${E.defaults.join(", ")})`);
ok(E.ticked.includes("sayings") && !E.ticked.includes("provhint") && !E.ticked.includes("maze"), `the form ticks one proverb page and no maze (${E.ticked.join(", ")})`);
ok(E.mazeAllows.join(",") === "true,false,false", `the packet maze is for the early stage only (${E.mazeAllows.join(", ")})`);
ok(E.builderMaze.every(Boolean), "the Packet Builder's own maze keeps its rules at every stage");
ok(E.mazeKinds.early && E.mazeKinds.early.includes("maze"), `control: an early-stage packet with the maze ticked makes it (${E.mazeKinds.early})`);
ok(E.mazeKinds.middle && !E.mazeKinds.middle.includes("maze") && E.mazeKinds.late && !E.mazeKinds.late.includes("maze"), `no maze in a middle or late packet, even ticked (${E.mazeKinds.middle} / ${E.mazeKinds.late})`);
ok(E.provA.length && E.provB.length && !E.provA.some(x => E.provB.includes(x)), `the two proverb pages never repeat a saying (${E.provA.filter(x => E.provB.includes(x)).join("; ")})`);
ok(E.kinds.length === 2 && E.kinds.every(k => k === "hymn"), `"Swing low" and "When the saints" are hymns (${E.kinds.join(", ")})`);
ok(!E.spiritual.blank.length && !E.spiritual.Catholic.length && !E.spiritual.Jewish.length, `no spiritual for a blank, Catholic or Jewish faith (${[...E.spiritual.blank, ...E.spiritual.Catholic, ...E.spiritual.Jewish].join(", ")})`);
ok(E.spiritual.Baptist.length >= 1, `control: a Baptist resident is offered a spiritual (${E.spiritual.Baptist.join(", ")})`);
ok(E.hymnOff.blank === true && E.hymnOff.baptist === false, "the era banks' spirituals are kept off a blank faith's Trace-and-Talk page, and allowed for a Protestant one");
ok(/everyday jobs many people find satisfying/.test(E.notes.none) && !/used to be/.test(E.notes.none), `no job given: the note says everyday jobs (${E.notes.none})`);
ok(/everyday jobs many people find satisfying/.test(E.notes.railroad) && !/used to be/.test(E.notes.railroad), `a trade with no job rows (railroad): the note says everyday jobs (${E.notes.railroad})`);
ok(/a job that used to be June's own/.test(E.notes.farmer), `a farmer gets jobs from the farm, and the note says so (${E.notes.farmer})`);
ok(E.taskLabel && !/honor their old work/.test(E.taskLabel), `the Something to Do label is true either way (${E.taskLabel})`);

/* ---------- real PDFs ---------- */
const tick = kinds => p.evaluate(k => document.querySelectorAll(".act").forEach(c => { if (!c.disabled) { c.checked = k.includes(c.value); c.dispatchEvent(new Event("change", { bubbles: true })); } }), kinds);
const stageTo = st => p.evaluate(s => { const r = document.querySelector(`input[name=stage][value=${s}]`); if (r) { r.checked = true; r.dispatchEvent(new Event("change", { bubbles: true })); } }, st);
await chooseResident(p, { id: "res-check-al", tier1_core: { preferredName: "Al" }, tier2_enrichment: { birthYear: 1932, hometown: { place: "" }, music: { genres: [], artists: [], favoriteSong: "" }, tvMoviesSports: {}, activityPreferences: [] }, tier3_deep: { people: [] } });
await p.fill("#first", "Al"); await p.fill("#born", "1932");
for (const id of ["town", "state", "job", "hobbies", "favs", "spouse", "kids", "pets"]) await p.fill("#" + id, "").catch(() => {});
await stageTo("middle");
await tick(["wordsearch", "erasearch", "crossword", "bingo", "scramble", "talk", "popculture"]);
const { download } = await makePacket(p, { size: "week" });
const f = path.join(tmp, "thin.pdf"); await download.saveAs(f);
const pages = readPdf(f);
if (!pages) { console.log("content hygiene check skipped: PyMuPDF is not installed for python3 (pip install pymupdf)"); process.exit(2); }
const res = pages.filter(x => x.resident);
const grids = res.filter(x => /Bingo|Words to Find|Words From Your Life|Words You May Recognize|Fit the Words In|Mixed-Up Words|Crossword/i.test(x.text));
ok(grids.length >= 3, `the thin packet has its grids and its bingo card (${grids.length})`);
const tokens = t => t.split(/[^A-Za-z]+/).filter(w => w.length >= 3).map(w => w.toUpperCase());
const fill = grids.flatMap(x => tokens(x.text).filter(w => FILLERS.includes(w)).map(w => x.n + ":" + w));
ok(!fill.length, `no grid page of a thin profile's packet holds FAMILY, HOME, LOVE, HEART or CHERISH (${fill.join(", ")})`);
const SQUASH = ["SODASHOP", "JOHNDEERE", "FORDF", "THEFUZZ", "SOCKHOP", "DRIVEIN", "TVDINNER", "CBRADIO", "BIGBAND"];
const sq = grids.flatMap(x => tokens(x.text).filter(w => SQUASH.includes(w)).map(w => x.n + ":" + w));
ok(!sq.length, `no squashed two-word entry on a grid page (${sq.join(", ")})`);
const under = res.filter(x => !/Your Personalized Activity Packet/.test(x.text) && x.util < 0.6);
ok(!under.length, `every resident page of the thin packet is at least 60% full (${under.map(x => x.n + " " + Math.round(x.util * 100) + "%").join(", ")})`);
const talk = res.filter(x => /Conversation Starters|The Songs and the Pictures/i.test(x.text)).map(x => x.text).join("\n");
ok(talk.length > 0, "control: the talk and song pages were made");
const named = E.cities.filter(c => talk.includes(c));
ok(!/visited or heard stories about/.test(talk) && !named.length, `the talk and song pages name no city or place Al has no tie to (${named.join(", ")})`);

ok(errs.length === 0, "no page script failed: " + errs.slice(0, 3));
await browser.close(); srv.close();
console.log(problems.length ? `content hygiene check FAILED: ${problems.length} problem(s), ${passed} passed\n  - ` + problems.join("\n  - ") : `content hygiene check passed: ${passed} checks (no filler or squashed grid word, no strange city, no "the fuzz", one proverb page, the maze early only, spirituals by faith, an honest Something to Do note, every word a word search is given placed in its grid)`);
process.exit(problems.length ? 1 : 0);
