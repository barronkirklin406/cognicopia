/* "How to get this file from your EHR": one short guide for each system the EHR import wizard names (js/facility-tools-ui.js, step 1).

   The owner's rule (November 2026): a guide gives a vendor's steps only when they come from that vendor's own PUBLIC help pages, read at the
   time; it names the page it read and the month it was checked, and it never invents a menu or a button. Every guide also says that the
   reader's screen may differ, and ends with the plain step that works with any system: a CSV with the columns the importer reads.

   What was found when these were checked (November 2026): none of the four vendors keeps its step-by-step help where it can be read without
   a client sign-in. PointClickCare's help page for its Resident Listing Report opened a sign-in page; MatrixCare keeps its user guides in its
   Client Community; Yardi keeps its documentation in Client Central, reached through YardiOne; ALIS's public FAQ has nothing on exporting a
   report. So each guide says that plainly and gives only the plain step. When a vendor publishes its steps, add them to `steps` with the
   page's title in `source` and the month in `checked`.

   Text only: nothing here is fetched, linked or sent anywhere. Checked by scripts/check-ehr-import.mjs (every system has a guide with a
   source, a checked month and the may-differ sentence, and the plain step's columns are the ones the importer matches) and, in a real
   browser, by scripts/check-facility-tools-ui.mjs. */

export const MAY_DIFFER = "Your screen may differ; your EHR administrator can run this report for you.";

/* The columns of the plain step. Each one is a heading the wizard matches on its own (scripts/check-ehr-import.mjs proves it). */
export const PLAIN_COLUMNS = Object.freeze(["First name", "Room", "Wing", "Care level", "Year of birth", "Interests", "Hometown", "Former occupation"]);
export const PLAIN_STEP = "The step that works with any system: ask for, or save, a list of current residents as a CSV file (a spreadsheet saved as plain text), one resident on each row, under a heading row with these columns: " + PLAIN_COLUMNS.join(", ") + ". Only First name or Room is needed; the others are optional. Care level can be Tier 1, 2 or 3, a care-level word, or a GDS or FAST stage. Leave out last names, full birth dates, record and insurance numbers, diagnoses, medications and family contacts: Cognicopia never keeps them, and ignores them if the file has them.";

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
export const monthName = (ym) => { const m = /^(\d{4})-(\d{2})$/.exec(String(ym || "")); return m && +m[2] >= 1 && +m[2] <= 12 ? MONTHS[+m[2] - 1] + " " + m[1] : ""; };

/* found: what the public help gave. steps: the vendor's own steps, from `source` (empty when none could be read). */
export const GUIDES = Object.freeze({
  pointclickcare: Object.freeze({ system: "PointClickCare", checked: "2026-11",
    source: "PointClickCare's help page “Resident Listing Report” (traycard.pointclickcare.com)",
    found: "That page opened a PointClickCare sign-in page, so its steps could not be read from outside PointClickCare, and no other public PointClickCare page gave them. Cognicopia does not guess at PointClickCare's menus.",
    steps: Object.freeze([]), ask: "Ask whoever runs PointClickCare at your facility for a census or resident list saved as a CSV file (in Excel: File, Save As, then choose CSV)." }),
  matrixcare: Object.freeze({ system: "MatrixCare", checked: "2026-11",
    source: "MatrixCare's customer support page (matrixcare.com/support)",
    found: "It says MatrixCare's user guides are kept in its Client Community, which needs a MatrixCare client sign-in, so the steps could not be read from outside. Cognicopia does not guess at MatrixCare's menus.",
    steps: Object.freeze([]), ask: "Ask whoever runs MatrixCare at your facility for a census or resident list saved as a CSV file (in Excel: File, Save As, then choose CSV)." }),
  yardi: Object.freeze({ system: "Yardi EHR", checked: "2026-11",
    source: "Yardi's page “Welcome to Yardi Client Central” (clientcentral.yardi.com)",
    found: "It says Yardi's documentation is for Yardi clients and is reached by signing in through YardiOne, so the steps could not be read from outside. Cognicopia does not guess at Yardi's menus.",
    steps: Object.freeze([]), ask: "Ask whoever runs Yardi at your facility for a census or resident list saved as a CSV file (in Excel: File, Save As, then choose CSV)." }),
  alis: Object.freeze({ system: "ALIS", checked: "2026-11",
    source: "ALIS's public “Frequently Asked Questions” page (go-alis.com)",
    found: "It has nothing on exporting a report or a resident list, and ALIS's own guides are reached through its client login, so the steps could not be read from outside. Cognicopia does not guess at ALIS's menus.",
    steps: Object.freeze([]), ask: "Ask whoever runs ALIS at your facility for a census or resident list saved as a CSV file (in Excel: File, Save As, then choose CSV)." }),
  other: Object.freeze({ system: "another system or a spreadsheet", checked: "2026-11",
    source: "Cognicopia's own resident list importer (the columns it reads)",
    found: "Any system or spreadsheet that can save a list as a CSV file will do.",
    steps: Object.freeze([]), ask: "If the list lives in another system, whoever runs it can save it as a CSV file (in Excel: File, Save As, then choose CSV)." })
});

/* -> { title, body } for CogniDialog.notice: plain text, one paragraph a line. Unknown ids get the plain guide. */
export function guideText(id) {
  const plain = id === "other" || !GUIDES[id], g = plain ? GUIDES.other : GUIDES[id], lines = [];
  lines.push("Source: " + g.source + ", checked " + monthName(g.checked) + ".");
  if (g.steps.length) g.steps.forEach((s, i) => lines.push((i + 1) + ". " + s)); else lines.push(g.found);
  lines.push(MAY_DIFFER);
  lines.push(g.ask);
  lines.push(PLAIN_STEP);
  return { title: plain ? "How to get this file" : "How to get this file from " + g.system, body: lines.join("\n\n") };
}

if (typeof globalThis !== "undefined") globalThis.CogniEhrGuides = Object.freeze({ MAY_DIFFER, PLAIN_COLUMNS, PLAIN_STEP, GUIDES, guideText, monthName });
