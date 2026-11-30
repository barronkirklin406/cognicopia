#!/usr/bin/env node
/* =====================================================================
   The care-plan line (js/activityDocs.js careLine): one short paragraph a director copies from a resident's profile into a
   care plan or the EHR's notes.

     full       a full profile says what they enjoy, their music, former work, the support level the care team set, the comforts
                that help, and what to steer around; a typed person or place to avoid is counted, never named
     thin       fewer than three of the FACTS: "Few personal details are recorded for {Name} yet.", the stage sentence and THIN word for word,
                and nothing that reads as a description of the person ("enjoys")
     name       the name, never a pronoun, even when what staff typed holds one
     faith      with religion avoided, a hymn, a prayer, church and gospel are dropped
     passed     a person who has passed away is never named, nor anything that names them
     military   never their military service, as work or as a pastime
     dignity    every line passes the clinical matrix's dignity filter
     claims     no claim: never "ensures", "proves", "therapy", "compliant", an F-tag, minutes or a percentage
     same       the same profile gives the same line, at most 600 characters, with no "undefined", "null" or "Not filled in"
     stage      the support level in CogniStage.phrase wording, or a plain request to set one
     page       profile.html loads the reader and the line, and carries the label, the hint, the Copy button and its status line
   Made-up people only. Node built-ins only. Run: node scripts/check-care-line.mjs
   ===================================================================== */
import fs from "fs";
import path from "path";
import vm from "vm";
import { fileURLToPath } from "url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = f => fs.readFileSync(path.join(ROOT, f), "utf8");
const ctx = vm.createContext({ console }); ctx.globalThis = ctx; ctx.window = ctx;
for (const f of ["src/engine/ClinicalMatrix.js", "js/residentContext.js", "js/stageLabels.js", "js/activityDocs.js"]) vm.runInContext(read(f), ctx, { filename: f });
const R = ctx.CogniResident, D = ctx.CogniActivityDocs, CM = ctx.CognicopiaClinicalMatrix, ST = ctx.CogniStage;
let passed = 0; const problems = [];
const ok = (c, m) => { if (c) passed++; else problems.push(m); };
const clone = x => JSON.parse(JSON.stringify(x));
const line = (prof, o) => { const p = R.person(prof); return D.careLine(p, Object.assign({ match: R.avoidMatcher(p.avoid.words) }, o || {})); };

ok(D && typeof D.careLine === "function" && Array.isArray(D.FACTS) && typeof D.THIN === "string" && typeof D.knownFacts === "function", "careLine is on CogniActivityDocs beside FACTS, THIN and knownFacts");

/* ----- a full, made-up profile ----- */
const EDNA = {
  schema: R.SCHEMA, version: 2, id: "res-care-edna",
  tier1_core: { preferredName: "Edna Example", nickname: "Eddie", cognitiveTier: 2, occupation: { code: "teacher", label: "Teacher" },
    topHobbies: [{ code: "gardening", label: "Gardening" }, { code: "cards", label: "Card games" }, { code: "fishing", label: "Fishing" }, { code: "baking", label: "Baking" }],
    topicsToAvoid: { topics: [{ code: "religion", label: "Religion" }], eras: [], people: "Tom Sample", places: "the old farm", other: "" } },
  tier2_enrichment: { birthYear: 1941, hometown: { place: "Fairview, Kansas" },
    music: { genres: [{ code: "country", label: "Country and western" }], artists: ["Patsy Cline"], favoriteSong: "Tennessee Waltz" } },
  tier3_deep: { notes: "", people: [{ name: "Harold Example", relationship: { code: "spouse", label: "Husband or wife" }, passedAway: true }, { name: "Sarah Example", relationship: { code: "daughter", label: "Daughter" } }],
    comforts: [{ code: "warm-tea", label: "Warm tea" }, { code: "blanket", label: "A soft blanket" }, { code: "hymn", label: "A prayer or a hymn" }] }
};
const full = line(EDNA);
ok(!full.thin && full.known >= 3 && full.total === D.FACTS.length, `a full profile is not thin (${full.known} of ${full.total})`);
ok(full.text.includes("Edna Example, who prefers to be called Eddie, enjoys gardening, card games and fishing."), `what they enjoy, three at most, in plain lower case: ${full.text}`);
ok(/Music: country and western, such as Patsy Cline; a favorite song is “Tennessee Waltz”\./.test(full.text), "their music, a singer and a favorite song");
ok(full.text.includes("Former work: Teacher."), "their former work");
ok(full.text.includes("Cognicopia pages are made for the middle stage, as set by the care team."), "the support level the care team set");
ok(full.text.includes("Comforts that help: warm tea and a soft blanket."), "the comforts that help");
ok(full.text.includes("Steer around: religion and 2 other things listed on the profile."), "what to steer around, with the typed person and place counted");
ok(!/Tom|old farm/i.test(full.text), "a typed person or place to avoid is never named");
ok(full.parts.map(p => p.id).join() === "enjoy,music,work,stage,comforts,steer", `the pieces, in order (${full.parts.map(p => p.id).join()})`);

/* ----- religion avoided: hymns, prayers, church and gospel drop out ----- */
const faith = clone(EDNA);
faith.tier1_core.topHobbies.unshift({ code: "faith", label: "Church and faith life" });
faith.tier2_enrichment.music.genres = [{ code: "gospel", label: "Gospel and hymns" }, { code: "country", label: "Country and western" }];
const f = line(faith);
ok(!/hymn|prayer|church|gospel|faith|bible/i.test(f.text), `with religion avoided, no hymn, prayer, church or gospel: ${f.text}`);
ok(/country and western/.test(f.text) && /gardening/.test(f.text), "and what is left of their music and pastimes stays");
const noAvoid = clone(EDNA); noAvoid.tier1_core.topicsToAvoid = { topics: [], eras: [], people: "", places: "", other: "" };
ok(/a prayer or a hymn/.test(line(noAvoid).text) && !/Steer around/.test(line(noAvoid).text), "with nothing avoided, the hymn the staff ticked is a comfort, and nothing is steered around");

/* ----- a person who has passed away is never named ----- */
const gone = clone(EDNA);
gone.tier3_deep.comforts.unshift({ code: "other", label: "Harold's old chair" });
gone.tier1_core.topHobbies.unshift({ code: "other", label: "Dancing with Harold" });
const pa = line(gone);
ok(!/Harold/.test(pa.text), `no one who has passed away is named: ${pa.text}`);
ok(!/Sarah/.test(pa.text), "and no family member is named at all");

/* ----- never military ----- */
const mil = clone(EDNA);
mil.tier1_core.occupation = { code: "military", label: "Military career" };
mil.tier1_core.topHobbies = [{ code: "other", label: "Army reunions" }, { code: "fishing", label: "Fishing" }, { code: "other", label: "Navy films" }];
mil.tier2_enrichment.military = { branch: { code: "army", label: "Army" }, era: { code: "korea", label: "Korea" }, talkingAboutIt: { code: "enjoys", label: "Enjoys talking about it" } };
const m = line(mil);
ok(!/military|army|navy|veteran|served|soldier/i.test(m.text) && !/Former work/.test(m.text), `never their military service: ${m.text}`);
ok(/enjoys fishing\./.test(m.text), "the other pastimes stay");

/* ----- never a pronoun ----- */
const pro = clone(EDNA);
pro.tier3_deep.comforts.unshift({ code: "other", label: "her blue quilt" }); pro.tier1_core.topHobbies.unshift({ code: "other", label: "Reading to his grandson" });
const pr = line(pro);
const PRONOUN = /\b(he|she|his|her|hers|him|himself|herself|they|them|their|theirs)\b/i;
ok(!PRONOUN.test(pr.text), `the name only, never a pronoun, even when what was typed holds one: ${pr.text}`);
ok(!/quilt|grandson/.test(pr.text), "the items that hold a pronoun are left out");

/* ----- thin ----- */
const THINP = { schema: R.SCHEMA, id: "res-care-ivy", tier1_core: { preferredName: "Ivy Sample", cognitiveTier: 3, topHobbies: [{ code: "gardening", label: "Gardening" }], topicsToAvoid: { topics: [{ code: "water", label: "Water, boats and the sea" }], eras: [], people: "", places: "", other: "" } }, tier2_enrichment: {}, tier3_deep: {} };
const t = line(THINP);
ok(t.thin && t.known < 3, `a profile with fewer than three facts is thin (${t.known})`);
ok(t.text.startsWith("Few personal details are recorded for Ivy Sample yet. Cognicopia pages are made for the late stage, as set by the care team."), `it says so, with the stage: ${t.text}`);
ok(t.text.includes(D.THIN) && t.text.endsWith(D.THIN), "and THIN, word for word, last");
ok(!/enjoys|Music|Former work|Comforts/.test(t.text), "and nothing that reads as a description of the person");
ok(t.text.includes("Steer around: water and boats."), "what to steer around is still said");
const empty = D.careLine(R.person({}), {});
ok(empty.thin && empty.text.startsWith("Few personal details are recorded for This resident yet.") && empty.text.includes("Ask the care team to set a support level on the profile."), `an empty profile asks for the support level: ${empty.text}`);

/* ----- the stage wording ----- */
ok(line(EDNA, { stagePhrase: () => "GDS 5" }).text.includes("Cognicopia pages are made for GDS 5, as set by the care team."), "a facility's own scale (CogniStage.phrase) is used as it is");
ok(line(EDNA, { stagePhrase: ST.phrase }).text.includes("made for the middle stage"), "CogniStage.phrase by default says the middle stage");
const early = clone(EDNA); early.tier1_core.cognitiveTier = 1;
ok(line(early).text.includes("made for the early stage"), "early stage");

/* ----- names stay names ----- */
const cap = clone(EDNA); cap.tier1_core.topHobbies = [{ code: "other", label: "Elvis records" }, { code: "sports", label: "Watching sports" }];
ok(/enjoys Elvis records and watching sports\./.test(line(cap).text), `a name keeps its capital, a plain word is lower case: ${line(cap).text}`);

/* ----- dignity, claims, no stray words, the same each time, at most 600 characters ----- */
const claim = clone(EDNA); claim.tier1_core.topHobbies.push({ code: "other", label: "Music therapy" }); claim.tier3_deep.comforts.push({ code: "other", label: "Ten minutes of quiet" });
const big = clone(EDNA);
big.tier1_core.preferredName = "Margaret Elizabeth Example-Sample";
big.tier1_core.topHobbies = Array.from({ length: 5 }, (_, i) => ({ code: "other", label: "Collecting antique glass bottles number " + (i + 1) + " ok" }));
big.tier2_enrichment.music = { genres: [{ code: "x", label: "Crooners and standards from long ago" }, { code: "y", label: "Big band and swing from the dance halls" }], artists: ["A Very Long Singer Name Number One", "A Very Long Singer Name Number Two", "A Very Long Singer Name Number Three"], favoriteSong: "A Very Long Favorite Song Title Indeed Here" };
big.tier1_core.occupation = { code: "other", label: "Head bookkeeper at the county grain cooperative" };
big.tier3_deep.comforts = Array.from({ length: 6 }, (_, i) => ({ code: "other", label: "A long and particular comfort number " + (i + 1) }));
big.tier1_core.topicsToAvoid = { topics: ["war", "death", "medical", "money", "politics", "storms"].map(c => ({ code: c, label: c })), eras: [{ code: "era-korea", label: "Korean War (1950–1953)" }], people: "Al Sample, Bea Sample", places: "Elm Street, the river", other: "sirens, fireworks" };
const all = [full, f, pa, m, pr, t, empty, line(claim), line(big), line(cap), line(mil)];
const CLAIM = /\b(ensures?|guarantees?|proves?|proven|therapy|therapeutic|compliant|compliance|HIPAA|CMS|F-?\d{3}|survey|will improve|minutes?)\b|%|\bpercent/i;
ok(all.every(r => CM.dignity.lint(r.text).length === 0), "every line passes the dignity filter: " + all.filter(r => CM.dignity.lint(r.text).length).map(r => CM.dignity.lint(r.text).join("/")).join("; "));
ok(all.every(r => !CLAIM.test(r.text)), "no line makes a claim: " + all.filter(r => CLAIM.test(r.text)).map(r => r.text.match(CLAIM)[0]).join(", "));
ok(!/therapy|minutes/i.test(line(claim).text), "a typed pastime or comfort that would read as a claim is left out");
ok(all.every(r => !/undefined|null|NaN|Not filled in|\[object/.test(r.text)), "no line says undefined, null or Not filled in");
ok(all.every(r => !PRONOUN.test(r.text)), "no line holds a pronoun");
ok(all.every(r => r.text.length <= 600), `every line is at most 600 characters (the longest ${Math.max(...all.map(r => r.text.length))})`);
ok(line(big).parts.some(p => p.id === "stage") && line(big).parts.some(p => p.id === "steer") && /Steer around: war, death and loss, illness and hospitals, money, politics, storms and fire, Korean War and 6 other things listed on the profile\./.test(line(big).text), `a long profile keeps the stage and what to steer around: ${line(big).text}`);
ok(!/Al Sample|Bea Sample|Elm Street|river|sirens|fireworks/.test(line(big).text), "the typed people, places and other things stay counted, not named");
ok(JSON.stringify(line(EDNA)) === JSON.stringify(line(clone(EDNA))) && line(big).text === line(big).text, "the same profile gives the same line");

/* ----- the page carries it ----- */
const html = read("profile.html");
ok(["src/engine/ClinicalMatrix.js", "js/residentContext.js", "js/activityDocs.js", "js/stageLabels.js"].every(s => html.includes('<script src="' + s + '"></script>')), "profile.html loads the stage rules, the reader, the line and the stage wording");
ok(/<label for="rapCareLine"[^>]*>Care-plan line<\/label>/.test(html) && /<textarea id="rapCareLine"[^>]*readonly/.test(html), "the At a glance step has a read-only Care-plan line");
ok(html.includes("For your care plan or EHR notes. Read it before you paste it; the care team's assessment comes first. Nothing is sent anywhere."), "with the hint word for word");
ok(/<button type="button" class="rap-btn rap-btn-primary" id="rapCareCopy">Copy the care-plan line<\/button>/.test(html) && /id="rapCareStatus" role="status"/.test(html), "a Copy the care-plan line button and a status line");
ok(/navigator\.clipboard\.writeText\(text\)/.test(html) && /execCommand\("copy"\)/.test(html) && !/\balert\(|\bconfirm\(|\bprompt\(/.test(html.slice(html.indexOf("rapCareCopy\").addEventListener"), html.indexOf("rapCareCopy\").addEventListener") + 1200)), "Copy uses the clipboard, then select-and-copy, and no pop-up");

/* ----- private ----- */
const src = read("js/activityDocs.js");
ok(!/\bfetch\s*\(|XMLHttpRequest|sendBeacon|WebSocket|localStorage|sessionStorage|indexedDB|https?:\/\//i.test(src.slice(src.indexOf("function careLine"))), "careLine opens no storage and reaches no network");
ok(!/document\.|querySelector/.test(src.slice(src.indexOf("var CARE_MAX"), src.indexOf("root.CogniActivityDocs"))), "careLine touches no page (no DOM)");

console.log(problems.length ? `care-plan line check FAILED: ${problems.length} problem(s), ${passed} passed\n  - ` + problems.join("\n  - ")
  : `care-plan line check passed: ${passed} checks (full and thin profiles, the name and never a pronoun, faith, passed away and military left out, dignity and claims clean, the same line each time and at most 600 characters, and the page's label, hint and Copy button)`);
process.exit(problems.length ? 1 : 0);
