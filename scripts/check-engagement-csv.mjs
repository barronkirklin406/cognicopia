#!/usr/bin/env node
/* =====================================================================
   The engagement log as a spreadsheet (js/engagementLog.js, CogniEngage.csvRows / csv), on made-up residents and records:

     columns     Date, Part of day, Wing, Room, Resident, Activity, Pillar, How they took part, Mood, Recorded on, Note, in that order, in words
                 ("Chose another time", "Shift board"), one row an entry, sorted by date and part of the day
     the month   only the month asked for
     names       the alias by default and whenever aliases are chosen, never the name; the preferred name only when names are kept; with
                 "remove" no room and no note; a name typed into a note becomes the alias in the file
     formulas    a cell a spreadsheet would read as a formula (=, +, -, @) starts with an apostrophe; quotes and commas are quoted; CRLF lines
     words       the column headings never say "export"
   Run: node scripts/check-engagement-csv.mjs     Node built-ins only.
   ===================================================================== */
import fs from "fs";
import vm from "vm";

const ctx = { console }; ctx.globalThis = ctx; ctx.window = ctx; vm.createContext(ctx);
for (const f of ["assets/services/residentTracker.js", "assets/services/privacyExport.js", "js/engagementLog.js"]) vm.runInContext(fs.readFileSync(f, "utf8"), ctx, { filename: f });
const E = ctx.CogniEngage, T = ctx.CogniTracker;
const problems = []; let passed = 0;
const ok = (c, m) => { if (c) passed++; else problems.push(m); };
const eq = (a, b, m) => ok(JSON.stringify(a) === JSON.stringify(b), `${m}: expected ${JSON.stringify(b)}, got ${JSON.stringify(a)}`);

const person = (id, name, unit, wing, alias) => ({ schema: "cognicopia.residentProfile", version: 2, id, tier1_core: { preferredName: name, alias: alias || "", unitNumber: unit, wing, cognitiveTier: 2 } });
const DOT = person("res-dot", "Dorothy Alvarez", "302-B", "Memory Care West"), SAM = person("res-sam", "Samuel", "110", "Memory Care West", "Sam R.");
const e = (day, slot, participation, o = {}) => Object.assign({ id: "e" + day + slot, day, slot, activity: "Singing together", pillar: "music", participation, mood: "", note: "", source: "record", ref: "", at: day + "T10:00:00Z" }, o);
const tracks = {
  "res-dot": { log: [e("2026-11-03", "afternoon", "joined", { mood: "calm", note: "Dorothy hummed along", activity: "=HYPERLINK(\"x\")" }), e("2026-11-03", "morning", "engaged", { mood: "happy", source: "shift" }), e("2026-10-30", "morning", "declined")] },
  "res-sam": { log: [e("2026-11-02", "evening", "declined", { pillar: "", mood: "tired", note: "+1 said \"later, please\"" }), e("2026-11-05", "morning", "watched", { pillar: "words", activity: "@Word search" })] }
};

eq(E.CSV_HEADER, ["Date", "Part of day", "Wing", "Room", "Resident", "Activity", "Pillar", "How they took part", "Mood", "Recorded on", "Note"], "the columns, in order");
ok(!E.CSV_HEADER.some(h => /export/i.test(h)), "no heading says export");
const rows = E.csvRows([DOT, SAM], { tracks, month: "2026-11" });
eq(rows.length, 5, "a header and the four November entries (the October one is left out)");
eq(rows.slice(1).map(r => r[0] + " " + r[1]), ["2026-11-02 Evening", "2026-11-03 Morning", "2026-11-03 Afternoon", "2026-11-05 Morning"], "sorted by date, then the part of the day");
const dotMorning = rows[2];
eq(dotMorning, ["2026-11-03", "Morning", "Memory Care West", "302-B", "Resident 302-B", "Singing together", "Music", "Fully engaged", "Happy", "Shift board", ""], "one row in words");
eq(rows[1].slice(4, 10), ["Sam R.", "Singing together", "", "Chose another time", "Tired", "One-tap log"], "Chose another time, the resident's own alias, an empty pillar");
ok(rows.slice(1).every(r => !/Dorothy|Samuel/.test(r[4])), "with no choice made the alias is used, never the name");
const keep = E.csvRows([DOT, SAM], { tracks, month: "2026-11", level: "keep" });
eq(keep.slice(1).map(r => r[4]), ["Samuel", "Dorothy Alvarez", "Dorothy Alvarez", "Samuel"], "with names kept the preferred name is used");
const rem = E.csvRows([DOT, SAM], { tracks, month: "2026-11", level: "remove" });
ok(rem.slice(1).every(r => r[3] === "" && r[10] === "" && !/Dorothy|Samuel/.test(r[4])), "with remove: the alias, no room and no note");

/* the file itself */
const text = E.csv([DOT, SAM], { tracks, month: "2026-11", level: "alias" });
ok(text.split("\r\n").length === 6 && text.endsWith("\r\n"), "CRLF lines, one a row, ending with a line break");
ok(!/Dorothy|Alvarez|Samuel/.test(text), `a name typed into a note becomes the alias in the file (${(text.match(/[^,\r\n]*hummed[^,\r\n]*/) || [""])[0]})`);
ok(/Resident 302-B hummed along/.test(text), "the note keeps its words, with the alias in place of the name");
ok(text.includes(`"'=HYPERLINK(""x"")"`), "a formula starts with an apostrophe and its quotes are doubled");
ok(text.includes(`"'+1 said ""later, please"""`), "a cell starting with + is guarded and a comma is quoted");
ok(text.includes(",'@Word search,"), "a cell starting with @ is guarded");
ok(!/(^|,)[=+\-@]/m.test(text), "no cell in the file starts with =, +, - or @");
const kept = E.csv([DOT, SAM], { tracks, month: "2026-11", level: "keep" });
ok(/Dorothy Alvarez/.test(kept) && /Dorothy hummed along/.test(kept), "with names kept the file keeps them");
ok(E.csvRows([DOT], { tracks: {}, month: "2026-11" }).length === 1, "a resident with no record gives the header only");
ok(typeof T.participationLabel === "function" && E.csvRows([SAM], { tracks, month: "2026-11" }).slice(1).every(r => T.PARTICIPATION.some(p => p.label === r[7])), "how they took part uses the tracker's own words");

console.log(problems.length ? `engagement csv check FAILED: ${problems.length} problem(s), ${passed} passed\n  - ` + problems.join("\n  - ") : `engagement csv check passed: ${passed} checks (the columns, the month, aliases by default, remove, the formula guard, names in notes)`);
process.exit(problems.length ? 1 : 0);
