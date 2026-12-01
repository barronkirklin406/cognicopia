/* =====================================================================
   One-tap engagement log: three buttons and an optional line, for the person who has just sat with a resident.

     Fully engaged      the resident took part with their whole attention
     Joined in          they took part
     Chose another time they chose not to, which is a fine answer

   A tap writes one entry into the resident's tracking record (assets/services/residentTracker.js: the same record the Roster, the
   Shift board and the staff pages already read), in the same words as the Shift board. It is written once, encrypted in the sealed
   store on this computer (cognicopia_track_ is one of SEALED_PREFIXES in src/services/secureStore.ts), under the resident's own key;
   nothing is sent anywhere. It is written only while that store is open: when the store is locked, or this browser cannot encrypt
   (no IndexedDB or Web Crypto, where the store would fall back to plain localStorage), nothing is written and the strip says why in
   plain words, the same rule as packet.html's recordPackets and builder.html's TrackerUI. The optional line may not name anyone (the record
   already belongs to one resident): a line that does is refused, and nothing is saved until it is changed.

   It is a staff control: on Daily engagement, in the Tablet Activities staff panel (hidden in Resident Mode), and in the Roster.

   csvRows / csv: the month's log as a spreadsheet, one row an entry (the Week Builder's "Spreadsheet of the month (CSV)"). The resident
   column is the alias unless the facility keeps names; with "remove" the room and the notes are left out too. A cell a spreadsheet
   would read as a formula (=, +, -, @, tab, return) starts with an apostrophe, and the whole file passes CogniPrivacy.scrubText, so a
   name typed into a note becomes the alias. Pure: it reads the records it is handed and runs in Node for its check.
   Checked by scripts/check-engagement-ui.mjs and scripts/check-engagement-csv.mjs.
   @global CogniEngage
   ===================================================================== */
(function (root) {
  "use strict";
  if (root.CogniEngage) return;
  var OUTCOMES = [["engaged", "Fully engaged"], ["joined", "Joined in"], ["declined", "Chose another time"]];

  /* ---------- the month as a spreadsheet ---------- */
  var CSV_HEADER = ["Date", "Part of day", "Wing", "Room", "Resident", "Activity", "Pillar", "How they took part", "Mood", "Recorded on", "Note"];
  var SLOT_WORD = { morning: "Morning", afternoon: "Afternoon", evening: "Evening" }, SLOT_ORDER = { morning: 0, afternoon: 1, evening: 2 };
  var HOW_WORD = { declined: "Chose another time", watched: "Watched or listened", joined: "Joined in", engaged: "Fully engaged" };
  var cleanCell = function (s, n) { return String(s == null ? "" : s).replace(/[\u0000-\u0008\u000B-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim().slice(0, n || 200); };
  function label(fn, v, fallback) { var T = root.CogniTracker; return T && T[fn] ? T[fn](v) : fallback; }
  function aliasOf(p) {
    if (root.CogniPrivacy) return root.CogniPrivacy.aliasOf(p);
    var t1 = (p && p.tier1_core) || {}, own = cleanCell(t1.alias, 32), unit = cleanCell(t1.unitNumber, 16).toUpperCase();
    return own || (unit ? "Resident " + unit : "Resident");
  }
  /* profiles: saved residents; o: { tracks: { id: record }, month: YYYY-MM (or from / to days), level: keep|alias|remove } -> rows, the header first */
  function csvRows(profiles, o) {
    o = o || {};
    var level = o.level === "keep" ? "keep" : o.level === "remove" ? "remove" : "alias";
    var from = o.from || (o.month ? o.month + "-01" : ""), to = o.to || (o.month ? o.month + "-31" : "9999-12-31"), out = [];
    (profiles || []).forEach(function (p) {
      if (!p || !p.id) return;
      var t1 = p.tier1_core || {}, track = (o.tracks || {})[p.id] || { log: [] }, name = cleanCell(t1.preferredName, 40);
      var who = level === "keep" && name ? name : aliasOf(p), wing = cleanCell(t1.wing, 40), room = level === "remove" ? "" : cleanCell(t1.unitNumber, 16);
      (Array.isArray(track.log) ? track.log : []).forEach(function (e) {
        if (!e || !e.day || e.day < from || e.day > to) return;
        out.push({ k: e.day + (SLOT_ORDER[e.slot] == null ? 9 : SLOT_ORDER[e.slot]) + String(e.at || ""), row: [e.day, SLOT_WORD[e.slot] || "", wing, room, who, cleanCell(e.activity, 60),
          e.pillar ? label("pillarLabel", e.pillar, e.pillar) : "", HOW_WORD[e.participation] || label("participationLabel", e.participation, ""), e.mood ? label("moodLabel", e.mood, e.mood) : "",
          e.source === "shift" ? "Shift board" : "One-tap log", level === "remove" ? "" : cleanCell(e.note, 160)] });
      });
    });
    out.sort(function (a, b) { return a.k < b.k ? -1 : a.k > b.k ? 1 : 0; });
    return [CSV_HEADER.slice()].concat(out.map(function (x) { return x.row; }));
  }
  /* RFC 4180 with CRLF and the formula guard, then the names pass (the same three choices as every file) */
  function csvText(rows) {
    var cell = function (v) { var s = String(v == null ? "" : v); if (/^[=+\-@\t\r]/.test(s)) s = "'" + s; return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
    return rows.map(function (r) { return r.map(cell).join(","); }).join("\r\n") + "\r\n";
  }
  function csv(profiles, o) {
    var text = csvText(csvRows(profiles, o)), level = (o && o.level) || "alias";
    return root.CogniPrivacy ? root.CogniPrivacy.scrubText(text, profiles || [], root.CogniPrivacy.levelOf(level)).text : text;
  }

  var doc = root.document;
  if (!doc) { root.CogniEngage = Object.freeze({ OUTCOMES: OUTCOMES, CSV_HEADER: CSV_HEADER, csvRows: csvRows, csvText: csvText, csv: csv }); return; }
  var SELF = (doc.currentScript && doc.currentScript.src) || "", BASE = SELF.replace(/js\/engagementLog\.js(\?.*)?$/, "");
  var loading = {};
  function script(src) {
    if (loading[src]) return loading[src];
    return (loading[src] = new Promise(function (res) { var s = doc.createElement("script"); s.src = BASE + src; s.onload = function () { res(true); }; s.onerror = function () { res(false); }; doc.head.appendChild(s); }));
  }
  function ready() {
    var p = Promise.resolve(true);
    if (!root.CogniSecureStore) p = p.then(function () { return script("assets/services/secureStore.js"); });
    if (!root.CogniTracker) p = p.then(function () { return script("assets/services/residentTracker.js"); });
    /* the record is a sealed name: wait for the store to open (and fill its copy in memory) before reading it, or an early read
       would find nothing and the next write would replace the resident's whole record */
    return p.then(function () {
      var S = root.CogniSecureStore; if (!(S && S.storage && root.CogniTracker)) return false;
      return Promise.resolve(S.ready ? S.ready() : null).then(function () { return true; }, function () { return true; });
    });
  }
  var today = function () { var d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };
  /* write one entry: -> Promise of { ok, message } */
  function record(residentId, input, names) {
    return ready().then(function (ok) {
      if (!ok) return { ok: false, message: "The record could not be opened on this computer." };
      if (!residentId) return { ok: false, message: "Choose a resident first." };
      /* the record is sealed: written only while the sealed store is open, never into plain localStorage (the store's fallback in a
         browser that cannot encrypt), the same rule as packet.html's recordPackets and builder.html's TrackerUI */
      var st = "unavailable"; try { if (root.CogniSecureStore.status) st = root.CogniSecureStore.status().state; } catch (e) { st = "unavailable"; }
      if (st === "locked") return { ok: false, message: "The saved details on this computer are locked. Unlock them, then try again. Nothing was saved." };
      if (st !== "open") return { ok: false, message: "Saved details need a browser that can encrypt them (a current Chrome, Edge, Firefox or Safari). Nothing was saved." };
      var T = root.CogniTracker, S = root.CogniSecureStore.storage, key = T.STORE_PREFIX + residentId, raw = null;
      try { raw = JSON.parse(S.getItem(key) || "null"); } catch (e) { raw = null; }
      var res = T.addEntry(T.normalize(raw, residentId, today()), input, new Date(), names || []);
      if (!res.entry) return { ok: false, message: res.problems[0] || "That could not be saved." };
      try { S.setItem(key, JSON.stringify(res.track)); if (root.CogniSecureStore.flush) root.CogniSecureStore.flush(); } catch (e) { return { ok: false, message: "The record could not be saved: " + e.message }; }
      return { ok: true, entry: res.entry, message: "Saved: " + T.participationLabel(res.entry.participation) + "." };
    });
  }
  /* the entries a visit sheet can draw on: what went well lately, newest first, as short lines (the note when there is one, else the activity) */
  function wentWell(residentId, days, max) {
    return ready().then(function (ok) {
      if (!ok || !residentId) return [];
      var T = root.CogniTracker, S = root.CogniSecureStore.storage, raw = null;
      try { raw = JSON.parse(S.getItem(T.STORE_PREFIX + residentId) || "null"); } catch (e) { raw = null; }
      var t = T.normalize(raw, residentId, today()), cut = new Date(); cut.setDate(cut.getDate() - (days || 21));
      var from = cut.toISOString().slice(0, 10), seen = {}, out = [];
      t.log.slice().reverse().forEach(function (e) {
        if ((e.participation !== "engaged" && e.participation !== "joined") || e.day < from) return;
        var line = (e.note || e.activity || "").trim(); if (!line || seen[line.toLowerCase()] || out.length >= (max || 3)) return;
        seen[line.toLowerCase()] = 1; out.push(line);
      });
      return out;
    }).catch(function () { return []; });
  }
  var n = 0;
  /* put the strip into host. opts: { residentId: fn -> id, names: fn -> [names to refuse], activity: fn -> a few words, onSaved } */
  function mount(host, opts) {
    if (!host) return null;
    opts = opts || {};
    var id = "cgEng" + (++n);
    host.classList.add("cg-eng"); host.setAttribute("role", "group"); host.setAttribute("aria-labelledby", id + "H");
    host.innerHTML = '<b class="cg-eng-h" id="' + id + 'H">How did it go?</b><div class="cg-eng-btns">' + OUTCOMES.map(function (o) { return '<button type="button" data-p="' + o[0] + '">' + o[1] + "</button>"; }).join("") +
      '</div><label class="cg-eng-lab" for="' + id + 'N">One line, if you like <small>(no names)</small></label><input class="cg-eng-note" id="' + id + 'N" type="text" maxlength="160" autocomplete="off">' +
      '<p class="cg-eng-msg" role="status" aria-live="polite"></p>';
    var note = host.querySelector("input"), msg = host.querySelector(".cg-eng-msg");
    host.addEventListener("click", function (e) {
      var b = e.target.closest && e.target.closest("button[data-p]"); if (!b) return;
      var rid = opts.residentId ? opts.residentId() : "";
      msg.textContent = "Saving…";
      record(rid, { participation: b.getAttribute("data-p"), note: note.value, activity: (opts.activity && opts.activity()) || "Activity with staff", source: "record" }, opts.names ? opts.names() : []).then(function (r) {
        msg.textContent = r.message;
        if (r.ok) { note.value = ""; if (opts.onSaved) opts.onSaved(r.entry); }
      });
    });
    return { el: host };
  }
  root.CogniEngage = Object.freeze({ OUTCOMES: OUTCOMES, mount: mount, record: record, wentWell: wentWell, ready: ready, CSV_HEADER: CSV_HEADER, csvRows: csvRows, csvText: csvText, csv: csv });
})(typeof window !== "undefined" ? window : this);
