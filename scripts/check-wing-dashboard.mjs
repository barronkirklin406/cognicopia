#!/usr/bin/env node
/* =====================================================================
   The wing dashboard's logic (js/wingDashboard.js, CogniWingDash), on made-up residents and made-up tracking records:

     profile       "X of 8" is counted by the one fact list (CogniActivityDocs.knownFacts in js/activityDocs.js): a full profile is 8 of 8,
                   an empty one 0 of 8, three things 3 of 8; the count never reads the answers
     the flag      "Needs attention" when the last three sessions were all "Chose another time": a declined log entry or a part of the day
                   marked "Chose another time" by hand counts; two in a row, or three with a "Joined in" after them, does not; a session
                   after today is not counted
     this month    sessions, took part, watched and another time are this calendar month's only, and the wing totals add them up
     last packet   the newest packet day and how many days ago; none recorded is "None recorded" and counts as no packet in 7 days
     wings         grouped by the wing on the profile ("memory care west" and "Memory Care West" are one wing), rooms in order, "No wing" last
     names         the alias unless names are kept; with names kept the preferred name; with "remove" no room either; never the name with aliases
     the paper     the printed sheets carry every resident shown, the flag, a page number on each, and no name when aliases are chosen
   Run: node scripts/check-wing-dashboard.mjs     Node built-ins only.
   ===================================================================== */
import fs from "fs";
import vm from "vm";

const ctx = { console }; ctx.globalThis = ctx; ctx.window = ctx; vm.createContext(ctx);
for (const f of ["assets/services/residentTracker.js", "assets/services/censusImport.js", "assets/services/privacyExport.js", "js/residentContext.js", "js/activityDocs.js", "js/wingDashboard.js"])
  vm.runInContext(fs.readFileSync(f, "utf8"), ctx, { filename: f });
const W = ctx.CogniWingDash, D = ctx.CogniActivityDocs, R = ctx.CogniResident, T = ctx.CogniTracker;
const problems = []; let passed = 0;
const ok = (c, m) => { if (c) passed++; else problems.push(m); };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`);

const person = (id, name, o = {}) => ({ schema: "cognicopia.residentProfile", version: 2, id, tier1_core: { preferredName: name, alias: o.alias || "", cognitiveTier: 2, unitNumber: o.unit || "", wing: o.wing || "",
  occupation: o.full || o.three ? { code: "teacher", label: "Teacher" } : undefined, topHobbies: o.full || o.three ? [{ code: "gardening", label: "Gardening" }] : [], topicsToAvoid: { topics: [], eras: [], people: "", places: "", other: "" } },
  tier2_enrichment: o.full ? { birthYear: 1938, hometown: { place: "Scobey, Montana" }, music: { genres: [], artists: ["Patsy Cline"], favoriteSong: "Tennessee Waltz" } } : o.three ? { hometown: { place: "Fargo" } } : {},
  tier3_deep: o.full ? { notes: "", comforts: ["a warm blanket"], signatureDish: { name: "Apple pie", ingredients: ["apples"], steps: ["bake"] }, people: [{ name: "Sarah Lee", relationship: { code: "daughter", label: "Daughter" } }] } : { notes: "" } });
const TODAY = "2026-11-20";
const entry = (day, slot, participation, extra = {}) => Object.assign({ id: "e" + day + slot + participation, day, slot, activity: "Singing together", pillar: "music", participation, mood: "", note: "", source: "record", ref: "", at: day + "T10:00:00Z" }, extra);
const track = (id, log = [], packets = [], days = {}) => ({ schema: T.SCHEMA, version: 1, residentId: id, stage: "", stageDay: "", days, log, packets, updatedAt: "" });

/* ---------- the one fact list ---------- */
const DOT = person("res-dot", "Dorothy", { full: true, unit: "302-B", wing: "Memory Care West" });
const SAM = person("res-sam", "Samuel", { unit: "110", wing: "memory care west" });
const RUTH = person("res-ruth", "Ruth", { three: true, unit: "204", wing: "Assisted Living East", alias: "Rose" });
const WALT = person("res-walt", "Walt", { unit: "12" });
eq(D.knownFacts(R.person(DOT)).known, 8, "a full profile is 8 of 8");
eq(D.knownFacts(R.person(SAM)).known, 0, "an empty profile is 0 of 8");
eq(D.knownFacts(R.person(RUTH)).known, 3, "work, hometown and one joy are 3 of 8");
eq(D.knownFacts(R.person(DOT)).total, D.FACTS.length, "the total is the length of the one list");
ok(D.model({ person: R.person(RUTH), today: TODAY }).known === D.knownFacts(R.person(RUTH)).known, "the documentation summary counts with the same list");
ok(!JSON.stringify(D.knownFacts(R.person(DOT))).match(/Scobey|Patsy|Sarah|Apple pie|Teacher/), "the count names the things, never the answers");

/* ---------- the flag: three "Chose another time" in a row ---------- */
const run3 = track("res-dot", [entry("2026-11-17", "morning", "joined"), entry("2026-11-18", "morning", "declined"), entry("2026-11-18", "afternoon", "declined"), entry("2026-11-19", "morning", "declined")]);
ok(W.declinedRun(W.sessions(run3), TODAY), "three declined in a row raise the flag");
const run2 = track("res-dot", [entry("2026-11-18", "morning", "declined"), entry("2026-11-19", "morning", "declined")]);
ok(!W.declinedRun(W.sessions(run2), TODAY), "two in a row do not");
const broken = track("res-dot", [entry("2026-11-16", "morning", "declined"), entry("2026-11-17", "morning", "declined"), entry("2026-11-18", "morning", "declined"), entry("2026-11-19", "evening", "joined")]);
ok(!W.declinedRun(W.sessions(broken), TODAY), "three declined and then a Joined in do not: only the last three count");
const byHand = track("res-sam", [entry("2026-11-18", "morning", "declined")], [], { "2026-11-18": { morning: { state: "skipped", text: "" }, afternoon: { state: "skipped", text: "Walk" }, evening: { state: "open", text: "" } }, "2026-11-19": { morning: { state: "skipped", text: "" }, afternoon: { state: "open", text: "" }, evening: { state: "open", text: "" } } });
eq(W.sessions(byHand).length, 3, "a part of the day marked Chose another time by hand is a session, and a logged one is not counted twice");
ok(W.declinedRun(W.sessions(byHand), TODAY), "parts of the day marked Chose another time count toward the flag");
const future = track("res-dot", [entry("2026-11-18", "morning", "joined"), entry("2026-11-21", "morning", "declined"), entry("2026-11-22", "morning", "declined"), entry("2026-11-23", "morning", "declined")]);
ok(!W.declinedRun(W.sessions(future), TODAY), "sessions after today do not count");
const watched = track("res-dot", [entry("2026-11-17", "morning", "declined"), entry("2026-11-18", "morning", "watched"), entry("2026-11-19", "morning", "declined")]);
ok(!W.declinedRun(W.sessions(watched), TODAY), "watching or listening breaks the run");
const viaTracker = T.normalize(null, "res-x", TODAY);
["morning", "afternoon", "evening"].forEach((slot, i) => T.addEntry(viaTracker, { day: "2026-11-1" + (5 + i), slot, activity: "Walk", participation: "declined" }, new Date("2026-11-19T12:00:00Z"), []));
ok(W.declinedRun(W.sessions(viaTracker), TODAY), "entries written by the tracker itself raise the flag the same way");

/* ---------- the model: wings, rooms, totals, names ---------- */
const tracks = {
  "res-dot": track("res-dot", [entry("2026-10-30", "morning", "engaged"), entry("2026-11-02", "morning", "engaged"), entry("2026-11-03", "morning", "joined"), entry("2026-11-04", "morning", "watched"), entry("2026-11-05", "morning", "declined")],
    [{ day: "2026-11-12", slot: "morning", pillars: [], names: ["Memory Lane"], minutes: 20, at: "" }, { day: "2026-11-18", slot: "morning", pillars: [], names: ["Finish the Saying"], minutes: 20, at: "" }]),
  "res-sam": run3 && track("res-sam", [entry("2026-11-17", "morning", "declined"), entry("2026-11-18", "morning", "declined"), entry("2026-11-19", "morning", "declined")]),
  "res-ruth": track("res-ruth", [], [{ day: "2026-11-01", slot: "morning", pillars: [], names: ["Word search"], minutes: 20, at: "" }])
};
const m = W.model({ profiles: [SAM, WALT, RUTH, DOT], tracks, today: TODAY, level: "alias" });
eq(m.wings.map(w => w.name), ["Assisted Living East", "Memory Care West", "No wing"], "wings by name, one wing whatever its case, No wing last");
const west = m.wings[1], east = m.wings[0], none = m.wings[2];
eq(west.residents.map(r => r.room), ["110", "302-B"], "rooms in order within a wing");
const dot = west.residents.find(r => r.id === "res-dot"), sam = west.residents.find(r => r.id === "res-sam"), ruth = east.residents[0], walt = none.residents[0];
eq([dot.sessions, dot.took, dot.watched, dot.declined], [4, 2, 1, 1], "this month only: four sessions (the October one is left out), two took part, one watched, one another time");
eq([dot.facts, dot.factsTotal, ruth.facts, sam.facts], [8, 8, 3, 0], "profile completeness from the one list");
ok(sam.attention && !dot.attention && !ruth.attention && /last 3 sessions/.test(sam.reason), "only Samuel needs attention, and the reason says why");
eq([dot.lastPacket, dot.daysSince, dot.noPacket], ["2026-11-18", 2, false], "Dorothy's last packet is the newest, two days ago");
eq([ruth.lastPacket, ruth.daysSince, ruth.noPacket], ["2026-11-01", 19, true], "Ruth's packet was 19 days ago: no packet in 7 days");
eq([walt.lastPacket, walt.noPacket, W.packetText(walt)], ["", true, "None recorded"], "no packet recorded says so and counts as none in 7 days");
eq(W.packetText(dot), "Nov 18 (2 days ago)", "the last packet in words");
eq(W.monthText(dot), "2 of 4 took part, 1 another time", "the month in words");
eq(west.totals, { residents: 2, attention: 1, noPacket: 1, thin: 1, sessions: 7, took: 2, declined: 4 }, "the wing totals add up its residents");
eq(m.totals.residents, 4, "every resident is counted once");
eq(m.totals.sessions, m.wings.reduce((n, w) => n + w.totals.sessions, 0), "the totals are the sum of the wings");
/* names */
ok(m.wings.every(w => w.residents.every(r => !/Dorothy|Samuel|Ruth|Walt/.test(r.shown))), "with aliases chosen no name is shown");
eq([dot.shown, ruth.shown, walt.shown], ["Resident 302-B", "Rose", "Resident 12"], "the alias: the one chosen, else Resident and the room");
const keep = W.model({ profiles: [DOT, RUTH], tracks, today: TODAY, level: "keep" });
eq(keep.wings.flatMap(w => w.residents.map(r => r.shown)).sort(), ["Dorothy", "Ruth"], "with names kept the preferred name is shown");
const rem = W.model({ profiles: [DOT], tracks, today: TODAY, level: "remove" });
ok(rem.wings[0].residents[0].room === "" && !/Dorothy/.test(rem.wings[0].residents[0].shown), "with remove: the alias and no room");
ok(W.model({ profiles: [DOT], tracks, today: TODAY }).level === "alias", "the alias is the default");

/* ---------- the paper ---------- */
const sheets = W.sheetsHtml(m, { facility: "Maple Court", monthLabel: "November 2026" }), all = sheets.join(" ");
eq(sheets.length, 3, "one sheet for each wing");
ok(sheets.every((s, i) => s.includes(`Page ${i + 1} of 3`)), "each sheet carries its page number");
ok(["Resident 302-B", "Resident 110", "Rose", "Resident 12"].every(n => all.includes(n)) && !/Dorothy|Samuel|Walt|>Ruth</.test(all), "every resident is on the paper, by alias, with no name");
ok(/Needs attention/.test(sheets[1]) && !/<b>Needs attention<\/b>/.test(sheets[0]), "the flag is printed for the resident who needs it only");
ok(/not a finding/.test(all) && !/\b(ensures?|proves?|guarantees?|compliant)\b/i.test(all), "it says it is not a finding and claims nothing");
const many = W.model({ profiles: Array.from({ length: 25 }, (_, i) => person("res-" + i, "Person" + i, { unit: String(100 + i), wing: "North" })), tracks: {}, today: TODAY });
eq(W.sheetsHtml(many).length, 5, "25 residents of one wing are five sheets of up to 6 (16 pt rows of two or three lines)");

console.log(problems.length ? `wing dashboard check FAILED: ${problems.length} problem(s), ${passed} passed\n  - ` + problems.join("\n  - ") : `wing dashboard check passed: ${passed} checks (the one fact list, three "Chose another time" in a row, this month, the last packet, wings and rooms, aliases, the paper)`);
process.exit(problems.length ? 1 : 0);
