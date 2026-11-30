/* =====================================================================
   Wing dashboard: every resident of a wing on one screen, for the Activity Director on the Facility Portal's Overview.

     last packet         the newest packet in the resident's tracking record (assets/services/residentTracker.js, "packets")
     profile             how many of the eight things are on their profile: the one list, CogniActivityDocs.knownFacts (js/activityDocs.js)
     this month          the sessions logged this calendar month (the one-tap log, the Shift board, or a part of the day settled by hand),
                         how many they took part in, watched, or chose another time for
     needs attention     their last three sessions were all "Chose another time": a prompt to look at what is being offered, never a finding

   A session is one logged outcome, or a part of the day staff marked "Chose another time" or "Done" without logging one.
   Names follow the facility's choice: the preferred name only when names are kept, otherwise the alias (CogniPrivacy.aliasOf),
   never the name. Pure: no storage, no clock (today is handed in), nothing sent anywhere; runs in Node for its check.
   Printing it is whole-building printing (the portal asks for a license or a pilot key) and a staff print (no free packet).
   Checked by scripts/check-wing-dashboard.mjs (the logic) and scripts/check-wing-dashboard-ui.mjs (the screen and the paper).
   @global CogniWingDash
   ===================================================================== */
(function (root) {
  "use strict";
  if (root.CogniWingDash) return;
  var RUN = 3;                                   // three "Chose another time" in a row raise the flag
  var SLOT_ORDER = { morning: 0, afternoon: 1, evening: 2 };
  var NO_WING = "No wing";
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var clean = function (s, n) { return String(s == null ? "" : s).replace(/[\u0000-\u001F\u007F<>]/g, " ").replace(/\s+/g, " ").trim().slice(0, n || 60); };
  var isDay = function (s) { return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s); };
  function dayNum(d) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d); return m ? Date.UTC(+m[1], +m[2] - 1, +m[3]) / 86400000 : NaN; }
  function wingKey(w) { var C = root.CogniCensus; return C ? C.wingKey(w) : clean(w, 40).toLowerCase(); }
  function wingName(w) { var C = root.CogniCensus; return C ? C.cleanWing(w) : clean(w, 40); }
  function aliasOf(p) {
    if (root.CogniPrivacy) return root.CogniPrivacy.aliasOf(p);
    var t1 = (p && p.tier1_core) || {}, own = clean(t1.alias, 32), unit = clean(t1.unitNumber, 16).toUpperCase();
    return own || (unit ? "Resident " + unit : "Resident");
  }
  /* the name shown: the preferred name only when the facility keeps names, otherwise the alias */
  function shownName(p, level) {
    var name = clean(p && p.tier1_core && p.tier1_core.preferredName, 40);
    return level === "keep" && name ? name : aliasOf(p);
  }
  function factsOf(p) {
    var D = root.CogniActivityDocs, R = root.CogniResident;
    if (!D || !D.knownFacts) return { known: 0, total: 8 };
    var k = D.knownFacts(R && R.person ? R.person(p) : {});
    return { known: k.known, total: k.total };
  }

  /* every session in a tracking record, oldest first: { day, slot, outcome: engaged|joined|watched|declined, by: "log"|"day" } */
  function sessions(track) {
    var t = track || {}, out = [], logged = {};
    (Array.isArray(t.log) ? t.log : []).forEach(function (e) {
      if (!e || !isDay(e.day) || SLOT_ORDER[e.slot] == null) return;
      logged[e.day + "|" + e.slot] = 1;
      out.push({ day: e.day, slot: e.slot, outcome: e.participation, at: String(e.at || ""), by: "log" });
    });
    var days = t.days && typeof t.days === "object" ? t.days : {};
    Object.keys(days).forEach(function (day) {
      if (!isDay(day)) return;
      Object.keys(SLOT_ORDER).forEach(function (slot) {
        var s = days[day] && days[day][slot]; if (!s || logged[day + "|" + slot]) return;
        if (s.state === "skipped") out.push({ day: day, slot: slot, outcome: "declined", at: "", by: "day" });
        else if (s.state === "done") out.push({ day: day, slot: slot, outcome: "joined", at: "", by: "day" });
      });
    });
    return out.sort(function (a, b) { return a.day !== b.day ? (a.day < b.day ? -1 : 1) : a.slot !== b.slot ? SLOT_ORDER[a.slot] - SLOT_ORDER[b.slot] : a.at < b.at ? -1 : a.at > b.at ? 1 : 0; });
  }
  /* the flag: their last three sessions (up to today) were all "Chose another time" */
  function declinedRun(list, today) {
    var past = list.filter(function (s) { return !today || s.day <= today; }), last = past.slice(-RUN);
    return last.length === RUN && last.every(function (s) { return s.outcome === "declined"; });
  }
  function lastPacket(track) {
    var best = "";
    ((track && track.packets) || []).forEach(function (p) { if (p && isDay(p.day) && p.day > best) best = p.day; });
    return best;
  }
  function roomKey(r) { var m = /^(\d+)/.exec(r); return m ? [0, +m[1], r] : [1, 0, r]; }
  function byRoom(a, b) {
    var x = roomKey(a.room), y = roomKey(b.room);
    if (!a.room !== !b.room) return a.room ? -1 : 1;
    return x[0] - y[0] || x[1] - y[1] || (x[2] < y[2] ? -1 : x[2] > y[2] ? 1 : 0) || (a.shown < b.shown ? -1 : a.shown > b.shown ? 1 : 0);
  }

  /* input: { profiles, tracks: { id: tracking record }, today: YYYY-MM-DD, level: keep|alias|remove, staleDays (7) }
     -> { today, month, wings: [{ key, name, residents: [...], totals }], totals } */
  function model(o) {
    o = o || {};
    var today = o.today, month = String(today || "").slice(0, 7), level = o.level === "keep" ? "keep" : o.level === "remove" ? "remove" : "alias", stale = o.staleDays || 7;
    var by = {}, order = [];
    (o.profiles || []).forEach(function (p) {
      if (!p || !p.id) return;
      var t1 = p.tier1_core || {}, track = (o.tracks || {})[p.id] || null, list = sessions(track), mine = list.filter(function (s) { return s.day.slice(0, 7) === month && s.day <= today; });
      var count = function (k) { return mine.filter(function (s) { return k.indexOf(s.outcome) >= 0; }).length; };
      var lp = lastPacket(track), since = lp ? Math.round(dayNum(today) - dayNum(lp)) : null, f = factsOf(p);
      var flag = declinedRun(list, today);
      var row = { id: p.id, shown: shownName(p, level), room: level === "remove" ? "" : clean(t1.unitNumber, 16), facts: f.known, factsTotal: f.total,
        lastPacket: lp, daysSince: since, sessions: mine.length, took: count(["engaged", "joined"]), watched: count(["watched"]), declined: count(["declined"]),
        attention: flag, reason: flag ? "Chose another time at the last " + RUN + " sessions" : "", noPacket: lp ? since >= stale : true, thin: f.known < 3 };
      var key = wingKey(t1.wing);
      if (!by[key]) { by[key] = { key: key, name: key ? wingName(t1.wing) : NO_WING, residents: [] }; order.push(key); }
      else if (key && by[key].name === by[key].name.toLowerCase()) by[key].name = wingName(t1.wing);      // "Memory Care West" rather than "memory care west"
      by[key].residents.push(row);
    });
    var sum = function (rs) {
      return { residents: rs.length, attention: rs.filter(function (r) { return r.attention; }).length, noPacket: rs.filter(function (r) { return r.noPacket; }).length,
        thin: rs.filter(function (r) { return r.thin; }).length, sessions: rs.reduce(function (n, r) { return n + r.sessions; }, 0), took: rs.reduce(function (n, r) { return n + r.took; }, 0),
        declined: rs.reduce(function (n, r) { return n + r.declined; }, 0) };
    };
    var wings = order.map(function (k) { var w = by[k]; w.residents.sort(byRoom); w.totals = sum(w.residents); return w; })
      .sort(function (a, b) { return !a.key !== !b.key ? (a.key ? -1 : 1) : a.name.localeCompare(b.name); });
    return { today: today, month: month, level: level, staleDays: stale, wings: wings, totals: sum(wings.reduce(function (l, w) { return l.concat(w.residents); }, [])) };
  }

  /* words for a cell */
  var MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  function shortDay(d) { var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(d || "")); return m ? MON[Number(m[2]) - 1] + " " + Number(m[3]) : ""; }
  function packetText(r) { return r.lastPacket ? shortDay(r.lastPacket) + (r.daysSince === 0 ? " (today)" : " (" + r.daysSince + (r.daysSince === 1 ? " day ago)" : " days ago)")) : "None recorded"; }
  function monthText(r) { return r.sessions ? r.took + " of " + r.sessions + " took part" + (r.declined ? ", " + r.declined + " another time" : "") : "Nothing logged"; }

  /* the printed dashboard: staff text (16 pt or larger, pure black on white), one wing after another, a fresh sheet for each wing */
  function sheetsHtml(m, o) {
    o = o || {};
    var per = 6, out = [], facility = o.facility || "", label = o.monthLabel || m.month;
    m.wings.forEach(function (w) {
      var chunks = []; for (var i = 0; i < Math.max(1, w.residents.length); i += per) chunks.push(w.residents.slice(i, i + per));
      chunks.forEach(function (ch, k) {
        out.push({ wing: w, k: k, n: chunks.length, rows: ch });
      });
    });
    return out.map(function (s, idx) {
      var w = s.wing, t = w.totals;
      return '<div class="sheet ads-sheet wd-sheet"><header class="ads-head"><div><p class="ads-kick">Wing dashboard</p><h1 class="ads-who">' + esc(w.name) + "</h1></div>" +
        '<div class="ads-when">' + esc(facility) + (facility ? "<br>" : "") + esc(label) + (s.n > 1 ? "<br>Sheet " + (s.k + 1) + " of " + s.n : "") + "</div></header>" +
        '<div class="ads-body">' + (s.k === 0 ? "<p>" + t.residents + (t.residents === 1 ? " resident" : " residents") + " · " + t.attention + " to look in on · " + t.noPacket + " with no packet in " + m.staleDays + " days or more · " + t.thin + " with fewer than 3 of 8 facts.</p>" : "") +
        '<table class="sb-table wd-table"><thead><tr><th scope="col">Room</th><th scope="col">Resident</th><th scope="col">Last packet</th><th scope="col">Profile</th><th scope="col">This month</th><th scope="col">Look in</th></tr></thead><tbody>' +
        s.rows.map(function (r) {
          return "<tr><td>" + esc(r.room) + "</td><td>" + esc(r.shown) + "</td><td>" + esc(packetText(r)) + "</td><td>" + r.facts + " of " + r.factsTotal + "</td><td>" + esc(monthText(r)) + "</td><td>" + (r.attention ? "<b>Needs attention</b>" : "") + "</td></tr>";
        }).join("") + "</tbody></table>" +
        '<p class="ads-note">A staff sheet: keep it, do not hand it out. “Needs attention” means the last three sessions were “Chose another time”: a prompt to look at what is offered and when, not a finding. It lists what is recorded on this computer.</p></div>' +
        '<footer class="ads-foot"><span>' + esc(facility || "Cognicopia") + " · Wing dashboard</span><b>Page " + (idx + 1) + " of " + out.length + "</b></footer></div>";
    });
  }
  root.CogniWingDash = Object.freeze({ RUN: RUN, NO_WING: NO_WING, sessions: sessions, declinedRun: declinedRun, lastPacket: lastPacket, shownName: shownName, model: model, packetText: packetText, monthText: monthText, sheetsHtml: sheetsHtml });
})(typeof window !== "undefined" ? window : this);
