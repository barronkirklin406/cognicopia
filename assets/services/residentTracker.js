/* CogniTracker: hand-written source. Its TypeScript is no longer in the repository, so this file is the source: edit it
   directly. scripts/build-services.mjs does not build or overwrite it (it is listed in HAND_WRITTEN there). */
(function(root){
"use strict";
/* =====================================================================
   COGNICOPIA RESIDENT TRACKING RECORD
   One small record for each saved resident, kept in this browser only,
   that the Roster, the staff pages and the Shift board all read:

     - the care team's stage for them (GDS 1 to 7), with the date it was set;
     - today's schedule: morning, afternoon and evening, each still to do,
       packet made, done, or "chose another time";
     - what they took part in and how they were (the same four ways of
       taking part and the same moods as the Shift board), the last 90 days;
     - the packets made for them, by day and part of the day.

   From the record it can SUGGEST a support tier. A suggestion is for the
   care team to read and accept or ignore; nothing here assesses anyone,
   and nothing changes a resident's tier by itself. A mood is what staff
   saw, never a finding.

   Notes keep names out: the record already belongs to one resident, so a
   note that names them (or anyone) is refused and says why.

   This service holds and checks the record; it stores nothing itself.
   The Packet Builder and the one-tap log (js/engagementLog.js) write it
   into the encrypted store (secureStore.ts) under STORE_PREFIX, which is
   one of that store's SEALED_PREFIXES, next to the resident's profile; a
   plain copy left in localStorage from before is sealed on the next open.

   Built into assets/services/residentTracker.js (globalThis.CogniTracker)
   by scripts/build-services.mjs.
   @global CogniTracker
   ===================================================================== */

const VERSION = "1.0.0";
const SCHEMA = "cognicopia.residentTrack";
const STORE_PREFIX = "cognicopia_track_";
const LIMITS = { LOG_MAX: 400, PACKETS_MAX: 200, KEEP_DAYS: 90, ACTIVITY_CHARS: 60, NOTE_CHARS: 160, SLOT_TEXT_CHARS: 60 }         ;

                             
                                                                 
/* The mapping the clinical matrix already uses: GDS 3 to 4 is Tier 1, 5 is Tier 2, 6 to 7 is Tier 3 (1 and 2 read as Tier 1). */
const STAGES                                                                     = [
  { code: "1", label: "GDS 1", tier: 1 }, { code: "2", label: "GDS 2", tier: 1 }, { code: "3", label: "GDS 3", tier: 1 }, { code: "4", label: "GDS 4", tier: 1 },
  { code: "5", label: "GDS 5", tier: 2 }, { code: "6", label: "GDS 6", tier: 3 }, { code: "7", label: "GDS 7", tier: 3 }
];
const isStage = (v         )                          => STAGES.some(s => s.code === v);
const tierOfStage = (s         )           => { const f = STAGES.filter(x => x.code === s)[0]; return f ? f.tier : 0; };
const stageLabel = (s         )         => { const f = STAGES.filter(x => x.code === s)[0]; return f ? f.label : "Not recorded"; };

                                                         
const SLOTS                                           = [{ id: "morning", label: "Morning" }, { id: "afternoon", label: "Afternoon" }, { id: "evening", label: "Evening" }];
                                                              
const SLOT_STATES                                              = [
  { id: "open", label: "Still to do" }, { id: "ready", label: "Packet made" }, { id: "done", label: "Done" }, { id: "skipped", label: "Chose another time" }
];
const isSlot = (v         )              => v === "morning" || v === "afternoon" || v === "evening";
const isSlotState = (v         )                 => SLOT_STATES.some(s => s.id === v);

/* The same words as the Shift board (dailyOps.ts). */
                                                                          
const PARTICIPATION                                                                 = [
  { id: "declined", label: "Chose another time", level: 0 }, { id: "watched", label: "Watched or listened", level: 1 },
  { id: "joined", label: "Joined in", level: 2 }, { id: "engaged", label: "Fully engaged", level: 3 }
];
                                                                                                                             
const MOODS                                                        = [
  { id: "happy", label: "Happy", flag: false }, { id: "content", label: "Content", flag: false }, { id: "calm", label: "Calm", flag: false },
  { id: "tired", label: "Tired", flag: false }, { id: "restless", label: "Restless", flag: true }, { id: "anxious", label: "Anxious or upset", flag: true },
  { id: "sad", label: "Sad or tearful", flag: true }, { id: "distracted", label: "Distracted", flag: true }, { id: "overstimulated", label: "Overstimulated", flag: true }
];
const isParticipation = (v         )                     => PARTICIPATION.some(p => p.id === v);
const isMood = (v         )            => MOODS.some(m => m.id === v);
const participationLabel = (v        )         => (PARTICIPATION.filter(p => p.id === v)[0] || PARTICIPATION[2]).label;
const moodLabel = (v        )         => (MOODS.filter(m => m.id === v)[0] || { label: "" }).label;

                                                                                         
const PILLARS                                           = [
  { id: "coloring", label: "Coloring" }, { id: "numbers", label: "Numbers" }, { id: "words", label: "Words" },
  { id: "letters", label: "Letters" }, { id: "movement", label: "Movement" }, { id: "music", label: "Music" }
];
const isPillar = (v         )              => PILLARS.some(p => p.id === v);
const pillarLabel = (v        )         => (PILLARS.filter(p => p.id === v)[0] || { label: "" }).label;

                                        
                                                                                                                                                                                                              
                                                             
                                                                                       
                                                                                                                           
                                                                                                                                                                                                      

/* ---------- small helpers ---------- */
const clean = (v         , max        )         => String(v == null ? "" : v).replace(/[\u0000-\u001F\u007F<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
const isDay = (s         )              => typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s + "T12:00:00Z"));
const dayOf = (d      )         => d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
const shiftDay = (day        , by        )         => { const d = new Date(day + "T12:00:00"); d.setDate(d.getDate() + by); return dayOf(d); };
const newId = (now      )         => "t" + now.getTime().toString(36) + Math.random().toString(36).slice(2, 7);
/* "08:30" is morning, "13:00" afternoon, "18:00" evening. */
function slotOfTime(time         )         {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(time || "")); const h = m ? +m[1] : 12;
  return h < 12 ? "morning" : h < 17 ? "afternoon" : "evening";
}
const blankDay = ()          => ({ morning: { state: "open", text: "" }, afternoon: { state: "open", text: "" }, evening: { state: "open", text: "" } });
function blank(residentId        )        {
  return { schema: SCHEMA, version: 1, residentId: clean(residentId, 80), stage: "", stageDay: "", days: {}, log: [], packets: [], updatedAt: "" };
}

/* ---------- reading what is stored (a damaged or foreign record becomes a clean one, never an error) ---------- */
function normalize(raw         , residentId        , today         = dayOf(new Date()))        {
  const t = blank(residentId), r = (raw && typeof raw === "object" ? raw : {})                           ;
  if (r.schema !== SCHEMA) return t;
  if (isStage(r.stage)) { t.stage = r.stage; t.stageDay = isDay(r.stageDay) ? r.stageDay : ""; }
  const days = (r.days && typeof r.days === "object" ? r.days : {})                                                           ;
  Object.keys(days).forEach(day => {
    if (!isDay(day)) return;
    const p = blankDay();
    SLOTS.forEach(s => { const x = days[day] && days[day][s.id]; if (x) p[s.id] = { state: isSlotState(x.state) ? x.state : "open", text: clean(x.text, LIMITS.SLOT_TEXT_CHARS) }; });
    t.days[day] = p;
  });
  (Array.isArray(r.log) ? r.log : []).forEach((e                         ) => {
    if (!e || !isDay(e.day) || !isSlot(e.slot) || !isParticipation(e.participation)) return;
    t.log.push({ id: clean(e.id, 40) || newId(new Date()), day: e.day, slot: e.slot, activity: clean(e.activity, LIMITS.ACTIVITY_CHARS), pillar: isPillar(e.pillar) ? e.pillar : "",
      participation: e.participation, mood: isMood(e.mood) ? e.mood : "", note: clean(e.note, LIMITS.NOTE_CHARS), source: e.source === "shift" ? "shift" : "record", ref: clean(e.ref, 60), at: clean(e.at, 30) });
  });
  (Array.isArray(r.packets) ? r.packets : []).forEach((p                         ) => {
    if (!p || !isDay(p.day) || !isSlot(p.slot)) return;
    t.packets.push({ day: p.day, slot: p.slot, pillars: (Array.isArray(p.pillars) ? p.pillars : []).filter(isPillar).slice(0, 6)            ,
      names: (Array.isArray(p.names) ? p.names : []).map(n => clean(n, LIMITS.ACTIVITY_CHARS)).filter(Boolean).slice(0, 12), minutes: Math.max(0, Math.min(600, Math.round(Number(p.minutes) || 0))), at: clean(p.at, 30) });
  });
  t.updatedAt = clean(r.updatedAt, 30);
  return prune(t, today);
}

/* Older than 90 days goes, and the log and packet list are capped, newest kept. */
function prune(t       , today        )        {
  const keep = shiftDay(today, -LIMITS.KEEP_DAYS);
  Object.keys(t.days).forEach(d => { if (d < keep) delete t.days[d]; });
  t.log = t.log.filter(e => e.day >= keep).sort((a, b) => (a.day + a.at < b.day + b.at ? -1 : 1)).slice(-LIMITS.LOG_MAX);
  t.packets = t.packets.filter(p => p.day >= keep).slice(-LIMITS.PACKETS_MAX);
  return t;
}

/* ---------- changing the record (each returns the record, never a half-changed one) ---------- */
const touch = (t       , now      )        => { t.updatedAt = now.toISOString(); return t; };
function setStage(t       , stage         , now       = new Date())        {
  if (stage === "" || stage == null) { t.stage = ""; t.stageDay = ""; } else if (isStage(stage)) { t.stage = stage; t.stageDay = dayOf(now); }
  return touch(t, now);
}
function plan(t       , day        )          { return t.days[day] || (t.days[day] = blankDay()); }
function setSlot(t       , day        , slot        , state        , text        , now       = new Date())        {
  if (!isDay(day) || !isSlot(slot) || !isSlotState(state)) return t;
  plan(t, day)[slot] = { state, text: clean(text, LIMITS.SLOT_TEXT_CHARS) };
  return touch(t, now);
}

/* A note must not name anyone: the record belongs to one resident already. `names` are the words to refuse (the resident's names, for one). */
function noteProblem(text        , names                   )         {
  const low = " " + String(text || "").toLowerCase().replace(/['’]s\b/g, "").replace(/[^\p{L}\p{N}' -]+/gu, " ") + " ";
  for (const n of names || []) {
    const k = String(n || "").trim().toLowerCase();
    if (k.length >= 2 && low.indexOf(" " + k + " ") >= 0) return "That note has a name in it. Leave names out and say “they”: this record already belongs to one resident.";
  }
  return "";
}

                                                                                                                                                                                                    
function makeEntry(input            , now       = new Date(), names                    = [])                                              {
  const problems           = [], day = isDay(input.day) ? input.day : dayOf(now);
  const slot         = isSlot(input.slot) ? input.slot : slotOfTime(input.time || now.toTimeString().slice(0, 5));
  const activity = clean(input.activity, LIMITS.ACTIVITY_CHARS), note = clean(input.note, LIMITS.NOTE_CHARS);
  if (!activity) problems.push("Say what the activity was, in a few words.");
  if (!isParticipation(input.participation)) problems.push("Choose how they took part.");
  const np = noteProblem(note + " " + activity, names); if (np) problems.push(np);
  if (problems.length) return { entry: null, problems };
  return { entry: { id: newId(now), day, slot, activity, pillar: isPillar(input.pillar) ? input.pillar : "", participation: input.participation                 ,
    mood: isMood(input.mood) ? input.mood : "", note, source: input.source === "shift" ? "shift" : "record", ref: clean(input.ref, 60), at: now.toISOString() }, problems };
}
/* Adding an entry also settles that part of the day: taking part is "done", choosing another time is "chose another time". */
function addEntry(t       , input            , now       = new Date(), names                    = [])                                                            {
  const made = makeEntry(input, now, names);
  if (!made.entry) return { track: t, entry: null, problems: made.problems };
  const e = made.entry;
  if (e.ref && t.log.some(x => x.ref === e.ref)) return { track: t, entry: null, problems: [] };   // the same Shift board entry twice
  t.log.push(e);
  plan(t, e.day)[e.slot] = { state: e.participation === "declined" ? "skipped" : "done", text: e.activity };
  prune(t, dayOf(now));
  return { track: touch(t, now), entry: e, problems: [] };
}
function removeEntry(t       , id        , now       = new Date())        {
  t.log = t.log.filter(e => e.id !== id);
  return touch(t, now);
}
/* A Shift board entry about this resident, kept once (by its id) in the record. */
function fromShift(t       , eng                                                                                                                       , now       = new Date(), names                    = [])        {
  const r = addEntry(t, { day: eng.day, time: eng.time, activity: eng.activity, participation: eng.participation, mood: eng.mood, note: eng.note, source: "shift", ref: "shift:" + clean(eng.id, 40) }, now, names);
  return r.track;
}
/* A packet made for this resident: noted by day and part of the day, and that part of the day reads "Packet made" unless it is already settled. */
function notePacket(t       , info                                                                              , now       = new Date())        {
  const day = dayOf(now), slot = slotOfTime(now.toTimeString().slice(0, 5));
  const pillars = Array.from(new Set((info.pillars || []).filter(isPillar)))            , names = (info.names || []).map(n => clean(n, LIMITS.ACTIVITY_CHARS)).filter(Boolean);
  t.packets.push({ day, slot, pillars, names: names.slice(0, 12), minutes: Math.max(0, Math.min(600, Math.round(Number(info.minutes) || 0))), at: now.toISOString() });
  const p = plan(t, day), cur = p[slot];
  if (cur.state === "open") p[slot] = { state: "ready", text: names.slice(0, 2).join(", ").slice(0, LIMITS.SLOT_TEXT_CHARS) };
  prune(t, day);
  return touch(t, now);
}

/* ---------- reading the record ---------- */
function daySummary(t       , day        )                                                                                        {
  const p = t.days[day] || blankDay();
  return SLOTS.map(s => ({ slot: s.id, label: s.label, state: p[s.id].state, stateLabel: (SLOT_STATES.filter(x => x.id === p[s.id].state)[0] || SLOT_STATES[0]).label, text: p[s.id].text }));
}
function daySentence(t       , day        )         {
  const parts = daySummary(t, day).map(s => s.label + ": " + (s.state === "open" ? "still to do" : s.stateLabel.toLowerCase() + (s.text ? " (" + s.text + ")" : "")));
  return parts.join("; ") + ".";
}
function recentEntries(t       , today        , days        )          {
  const from = shiftDay(today, -Math.max(1, days) + 1);
  return t.log.filter(e => e.day >= from && e.day <= today);
}
function pillarsDone(t       , today        , days = 7)                                                 {
  const seen                         = {};
  recentEntries(t, today, days).forEach(e => { if (e.pillar && e.participation !== "declined") seen[e.pillar] = (seen[e.pillar] || 0) + 1; });
  return PILLARS.map(p => ({ id: p.id, label: p.label, count: seen[p.id] || 0 }));
}

/* ---------- a suggested support tier ----------
   From the stage when one is set (otherwise the tier on the profile), moved by at most one step by how the last two weeks have gone:
     more support:  half or more of at least four recent sessions were restless, anxious, distracted or overstimulated, or most were
                    watched or declined rather than joined;
     more detail:   most of at least five recent sessions were fully engaged and none was unsettled.
   Always a suggestion, with its reasons in plain words. */
                                                                                                                                                         
const SUGGESTION_NOTE = "A suggestion for the care team to read. It never changes anything by itself, and your own judgment decides.";
const many = (n        )         => (n === 1 ? "one session" : n + " sessions");
function suggestTier(t       , profileTier         , today         = dayOf(new Date()))             {
  const current = (Math.min(3, Math.max(1, Math.round(Number(profileTier)) || 2))        );
  const staged = tierOfStage(t.stage), base = (staged || current)        ;
  const recent = recentEntries(t, today, 14).slice(-12), n = recent.length;
  const flagged = recent.filter(e => e.mood && (MOODS.filter(m => m.id === e.mood)[0] || { flag: false }).flag).length;
  const low = recent.filter(e => e.participation === "declined" || e.participation === "watched").length;
  const strong = recent.filter(e => e.participation === "engaged" && !(e.mood && (MOODS.filter(m => m.id === e.mood)[0] || { flag: false }).flag)).length;
  const reasons           = [];
  if (staged) reasons.push(stageLabel(t.stage) + " is recorded for them, which reads as Tier " + staged + ".");
  else reasons.push("No stage is recorded, so this starts from the tier on their profile (Tier " + current + ").");
  let tier       = base;
  if (n >= 4 && (flagged / n >= 0.5 || low / n >= 0.6)) {
    if (base < 3) tier = (base + 1)        ;
    if (flagged / n >= 0.5) reasons.push("In " + many(flagged) + " of the last " + n + ", staff noted restlessness, worry, distraction or too much going on: simpler pages and a calmer pace may suit them better right now.");
    if (low / n >= 0.6) reasons.push("In " + many(low) + " of the last " + n + ", they watched or chose another time rather than joining in: one thing at a time may help.");
    if (base === 3) reasons.push("They are already at the most supported tier, so the pages stay as they are; the calming steps on the staff page are the next thing to try.");
  } else if (n >= 5 && strong / n >= 0.7 && flagged === 0 && base > 1) {
    tier = (base - 1)        ;
    reasons.push("In " + many(strong) + " of the last " + n + ", they were fully engaged and none was unsettled: a little more detail may be welcome.");
  } else if (n >= 4) {
    reasons.push("The last " + n + " sessions give no reason to change the tier.");
  } else {
    reasons.push(n ? "Only " + many(n) + " recorded in the last two weeks: too few to suggest a change." : "Nothing has been recorded in the last two weeks.");
  }
  return { tier, current, base, stage: t.stage, changed: tier !== current, reasons, sessions: n, note: SUGGESTION_NOTE };
}
root.CogniTracker = Object.freeze({ VERSION, SCHEMA, STORE_PREFIX, LIMITS, STAGES, isStage, tierOfStage, stageLabel, SLOTS, SLOT_STATES, isSlot, isSlotState, PARTICIPATION, MOODS, isParticipation, isMood, participationLabel, moodLabel, PILLARS, isPillar, pillarLabel, isDay, dayOf, slotOfTime, blankDay, blank, normalize, prune, setStage, setSlot, noteProblem, makeEntry, addEntry, removeEntry, fromShift, notePacket, daySummary, daySentence, recentEntries, pillarsDone, SUGGESTION_NOTE, suggestTier });
})(typeof globalThis !== "undefined" ? globalThis : this);
