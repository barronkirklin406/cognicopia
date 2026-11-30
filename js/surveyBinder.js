/* =====================================================================
   Survey binder in one click: one printed document a director can put in a binder before a survey, gathered from what is recorded on
   this computer. In order:

     cover            the facility, the month, the wings, and what the binder is: "This binder gathers what is recorded on this computer. It
                      supports a facility's survey readiness; it is not an assessment, a finding or proof of compliance."
     contents         every section with the page it starts on and its pages (the numbers are counted from the pages themselves)
     1 to 4           a tab page for each section, then its pages: the activity calendar (the portal's month pages), the monthly participation
                      summary (js/activityDocs.js, one page a resident), sample packets (a tab only: the site's own sample is marketing, so the
                      tab says to file printed packets behind it and where to make them), and the Academy's staff training records

   A section with nothing recorded keeps its tab, which says so, so the contents never point at a missing page. Staff text: every line 16 pt
   or larger, pure black on white (the .ads-sheet look of the documentation summary). Nothing is stored and nothing is sent anywhere.
   The Facility Portal prints it through BookUI.print(..., { staff: true }) behind the license (whole-building printing).
   Checked by scripts/check-survey-binder-ui.mjs.
   @global CogniBinder
   ===================================================================== */
(function (root) {
  "use strict";
  if (root.CogniBinder) return;
  var esc = function (s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); };
  var TITLE = "Survey binder";
  var PURPOSE = "This binder gathers what is recorded on this computer. It supports a facility’s survey readiness; it is not an assessment, a finding or proof of compliance.";
  var SAMPLE_NOTE = "File printed sample packets behind this tab.";
  var SAMPLE_HOW = "Make them in the packet tool (the Packets door) or the Packet Builder: choose a resident, print a packet, and file a copy or two here. The examples on the Cognicopia website are made-up samples, not records of this facility.";

  function foot(meta, n, total) { return '<footer class="ads-foot"><span>' + esc(meta.facility || "Cognicopia") + " · " + TITLE + "</span><b>Page " + n + " of " + total + "</b></footer>"; }
  function cover(meta, n, total) {
    return '<div class="sheet ads-sheet sb-sheet sb-cover"><header class="ads-head"><div><p class="ads-kick">' + TITLE + '</p><h1 class="ads-who">' + esc(meta.facility || "Your community") + "</h1></div>" +
      '<div class="ads-when">' + esc(meta.monthLabel || "") + "</div></header>" +
      '<div class="ads-body"><h2>To support survey readiness</h2><p>' + esc(PURPOSE) + "</p>" +
      (meta.wings && meta.wings.length ? "<p><b>Wings:</b> " + esc(meta.wings.join(", ")) + ".</p>" : "") +
      "<p><b>Made on:</b> " + esc(meta.madeOn || "") + ". After the contents come four sections, each behind a tab page: the activity calendar, how residents took part, sample packets, and staff training.</p>" +
      '<p class="ads-note">Keep this binder with the facility’s own records. A surveyor looks at assessments, care plans, observation and interviews. Nursing homes follow the federal activities rule; assisted living follows each state’s rules.</p></div>' +
      foot(meta, n, total) + "</div>";
  }
  function contents(meta, toc, n, total) {
    return '<div class="sheet ads-sheet sb-sheet sb-toc"><header class="ads-head"><div><p class="ads-kick">' + TITLE + '</p><h1 class="ads-who">Contents</h1></div><div class="ads-when">' + esc(meta.monthLabel || "") + "</div></header>" +
      '<div class="ads-body"><table class="sb-table sb-toc-table"><thead><tr><th scope="col">Section</th><th scope="col">Starts on</th><th scope="col">Pages</th></tr></thead><tbody>' +
      toc.map(function (t) { return '<tr><td>' + esc(t.n ? t.n + ". " + t.title : t.title) + '</td><td>Page ' + t.page + "</td><td>" + (t.last > t.page ? t.page + " to " + t.last : String(t.page)) + "</td></tr>"; }).join("") +
      "</tbody></table><p>Each section begins with a tab page. Pages are numbered in print order, from this binder’s cover.</p></div>" + foot(meta, n, total) + "</div>";
  }
  function divider(meta, s, n, total) {
    return '<div class="sheet ads-sheet sb-sheet sb-tab" data-sb-section="' + esc(s.id) + '"><header class="ads-head"><div><p class="ads-kick">Section ' + s.n + '</p><h1 class="ads-who">' + esc(s.title) + "</h1></div>" +
      '<div class="ads-when">' + esc(meta.monthLabel || "") + "</div></header>" +
      '<div class="ads-body">' + (s.lines || []).map(function (l) { return "<p>" + esc(l) + "</p>"; }).join("") +
      (s.pages.length ? "<p>" + s.pages.length + (s.pages.length === 1 ? " page follows" : " pages follow") + " this tab.</p>" : (s.empty ? "<p><b>" + esc(s.empty) + "</b></p>" : "")) +
      "</div>" + foot(meta, n, total) + "</div>";
  }
  /* sections: [{ id, title, lines: [text], pages: [html], empty: text when there are no pages }]; meta: { facility, monthLabel, wings, madeOn }
     -> { pages: [html], toc: [{ n, id, title, page, last }], total } */
  function assemble(sections, meta) {
    meta = meta || {};
    var list = (sections || []).map(function (s, i) { return { id: s.id, n: i + 1, title: s.title, lines: s.lines || [], pages: (s.pages || []).filter(Boolean), empty: s.empty || "" }; });
    var page = 3, toc = [{ n: 0, id: "cover", title: "Cover: what this binder is", page: 1, last: 1 }, { n: 0, id: "contents", title: "Contents", page: 2, last: 2 }];
    list.forEach(function (s) { toc.push({ n: s.n, id: s.id, title: s.title, page: page, last: page + s.pages.length }); page += 1 + s.pages.length; });
    var total = page - 1, pages = [cover(meta, 1, total), contents(meta, toc, 2, total)], at = 3;
    list.forEach(function (s) { pages.push(divider(meta, s, at, total)); at++; s.pages.forEach(function (h) { pages.push(renumber(h, at, total)); at++; }); });
    return { pages: pages, toc: toc, total: total };
  }
  /* a page made elsewhere keeps its own look, but its page number becomes the binder's, so the contents and the feet agree */
  function renumber(html, n, total) {
    var label = "Page " + n + " of " + total;
    if (/<b>Page \d+ of \d+<\/b>\s*<\/footer>/.test(html)) return html.replace(/<b>Page \d+ of \d+<\/b>(\s*<\/footer>)/, "<b>" + label + "</b>$1");
    var i = html.lastIndexOf("</footer>");
    return i < 0 ? html : html.slice(0, i) + '<span class="sb-pno">' + label + "</span>" + html.slice(i);
  }
  root.CogniBinder = Object.freeze({ TITLE: TITLE, PURPOSE: PURPOSE, SAMPLE_NOTE: SAMPLE_NOTE, SAMPLE_HOW: SAMPLE_HOW, assemble: assemble });
})(typeof window !== "undefined" ? window : this);
