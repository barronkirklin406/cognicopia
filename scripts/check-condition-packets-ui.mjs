#!/usr/bin/env node
/* =====================================================================
   The condition prints of the packet tool (packet.html, the adapted set #cgAdapt: Vascular, Lewy body, frontotemporal, late-stage
   sensory, Korsakoff and errorless learning), made in a real browser through their own forms and read back with PyMuPDF
   (.claude/skills/cognicopia-print-engine; made-up residents only):

     resident sheets  every sheet for the resident (each output of each condition, and the single sheet of every activity) carries no
                      clinical label (the suite's name, "CST", the gutter or WCAG tag, the cohort and target line, "Neuropathological",
                      "Rationale", "Snoezelen", "Anti-Hallucination", "Signature / Initial", "Caregiver Verification", "Logbook", "Staff",
                      a diagnosis, a framework), no date and no page number; only black text, no grey or coloured line or fill; type at
                      the stage's floor and up in the body (18 pt; 24 pt for the late-stage sensory set); lines at the stage's floor and up
                      (3 pt; 4.5 pt late); nothing inside the 0.5 in margin; at least 60% of the printable band used; never "(continued)"
     the guide        the clinical text that left the sheet is on the staff page at the front of the same print (the rationale, the
                      sign-off or verification line), and the Facilitation Guide on its own is staff pages only, with its clinical text;
                      a guide that runs over one page has no page of it under 60% full (never a sign-off alone on a second sheet)
     packets          a print with a resident's sheet in it spends exactly one free packet (and the chip follows); the guide alone spends
                      none; with the free packets used up, a resident's print opens the license window and saves nothing, and the guide
                      still prints

   Needs Playwright and PyMuPDF for python3 (exit 2 when either is missing). Run: node scripts/check-condition-packets-ui.mjs
   ===================================================================== */
import fs from "fs";
import os from "os";
import path from "path";
import { spawnSync } from "child_process";
import { loadPlaywright, serve, agreed } from "./lib/browser.mjs";

const probe = spawnSync("python3", ["-I", "-c", "import fitz"], { encoding: "utf8" });
if (probe.status !== 0) { console.log("condition packets check skipped: PyMuPDF is not installed for python3 (pip install pymupdf)"); process.exit(2); }
const { chromium } = loadPlaywright();
const { srv, base } = await serve();
const browser = await chromium.launch();
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "cg-cond-"));
const problems = [], errors = [], outside = []; let passed = 0;
const ok = (c, m) => { if (c) passed++; else problems.push(m); };

/* every page: its text, whether it is a staff page (the shell puts "Page X of Y" in a staff page's foot, never on a resident's), the
   smallest type, any colour, the thinnest line and the lowest content in the body band, and anything inside the 0.5 in margin */
const TOP = 64, BOTTOM = 706;
const PY = `
import sys, json
try:
    import pymupdf as fitz
except Exception:
    import fitz
doc = fitz.open(sys.argv[1]); out = []
def black(c):
    return c is None or all(abs(v) < 0.004 for v in c)
def white(c):
    return c is not None and all(abs(v - 1) < 0.004 for v in c)
for i, pg in enumerate(doc):
    text = pg.get_text()
    sizes, colours, low, last = [], [], ${TOP}, None
    for b in pg.get_text("dict")["blocks"]:
        for l in b.get("lines", []):
            for s in l["spans"]:
                if not s["text"].strip(): continue
                y0, y1 = s["bbox"][1], s["bbox"][3]
                if s["color"] != 0: colours.append("text %06x '%s'" % (s["color"], s["text"][:24]))
                if y0 >= ${TOP} - 2 and y1 <= ${BOTTOM} + 8:
                    sizes.append(round(s["size"], 2)); low = max(low, y1)
                    if last is None or y1 >= last[0]: last = (y1, s["size"], s["text"][:40])
    thin, ink, margin = [], [], []
    for d in pg.get_drawings():
        r = d["rect"]
        c, f = d.get("color"), d.get("fill")
        if c is not None and not (black(c) or white(c)): ink.append("line %s" % (tuple(round(v, 2) for v in c),))
        if f is not None and not white(f): ink.append("fill %s" % (tuple(round(v, 2) for v in f),))
        if r.y0 >= ${TOP} - 1 and r.y1 <= ${BOTTOM} + 8:
            if c is not None and d.get("width") is not None and d["width"] < 50: thin.append(round(d["width"], 2))
            if r.width > 0.5 or r.height > 0.5: low = max(low, r.y1)
        if r.x0 < 35.5 or r.x1 > 612 - 35.5 or r.y0 < 0 or r.y1 > 792 - 35.5: margin.append([round(r.x0), round(r.y0), round(r.x1), round(r.y1)])
    for b in pg.get_text("blocks"):
        if b[0] < 35.5 or b[2] > 612 - 35.5 or b[3] > 792 - 35.5: margin.append(["text", round(b[0]), round(b[1]), round(b[2]), round(b[3])])
    out.append({"n": i + 1, "text": text, "staff": ("Page %d of %d" % (i + 1, len(doc))) in text, "min": min(sizes) if sizes else 0,
                "colours": colours[:4] + ink[:4], "thin": min(thin) if thin else 99, "util": round((low - ${TOP}) / (${BOTTOM} - ${TOP}), 3), "margin": margin[:3],
                "endsOnHead": last[2] if last and abs(last[1] - 14) < 0.2 else ""})
print(json.dumps(out))
`;
const readPdf = f => { const r = spawnSync("python3", ["-I", "-c", PY, f], { encoding: "utf8", timeout: 60000, maxBuffer: 1 << 26 }); try { return JSON.parse(r.stdout); } catch (e) { console.error(r.stderr); return null; } };

/* what never sits on a resident's sheet: the labels, tags and staff lines the condition prints used to carry. A word of the activity's own
   content stays ("Tap along with the caregiver", the PPA card "Caregiver Support", the sanding step "Tactile Verification"); its labels do not. */
const CLINICAL = /SUITE|\bCST\b|Gutter|WCAG|Historical Anchor|Cohort|Frontostriatal|Neuropatholog|Neurolog|Rationale|Snoezelen|Anti-Hallucination|Signature|Initial:|Verification:|Caregiver (Verification|Tip|Direction|Instruction)|Caregiver \/|Facilitator|Facilitation|Logbook|\bStaff\b|Clinical|Protocol|Therapy|Dementia|\bDLB\b|\bFTD\b|bvFTD|\bPPA\b|Korsakoff|Amnes|Errorless|Prompt(ing)? Level|Era Anchor|Tier\b|GDS|Visuospatial|Somatic Care|Hand-Under-Hand|continued/i;
const DATED = /Page \d+ of \d+|Sheet \d+ of|\b20[2-3]\d\b|\b(January|February|March|April|May|June|July|August|September|October|November|December) \d{1,2}\b|Date:/;
const LATE_FLOOR = 24, FLOOR = 18, LATE_LINE = 4.5, LINE = 3;

/* made-up residents, one for each condition (CLAUDE.md: never a real name) */
const person = (id, name, code) => ({ schema: "cognicopia.residentProfile", schemaVersion: 2, id, updatedAt: "2026-11-30T00:00:00Z",
  tier1_core: { preferredName: name, cognitiveTier: code === "late_stage" ? 3 : 2, adaptation: { code, label: code } }, tier2_enrichment: { birthYear: 1941 }, tier3_deep: {} });
const SETS = [
  { code: "vascular", name: "Winifred", open: "#vadOpenModalBtn", modal: "vadModal", form: "vadModalForm", radio: "vadOutputMode", outputs: ["single", "mini_packet", "guide"],
    gen: "generateVascularSpecializedPDF", list: "VASCULAR_ACTIVITIES", moved: ["Neuropathological focus", "Signature / Initial", "Frontostriatal executive target"] },
  { code: "lewy_body", name: "Ruthanne", open: "#dlbOpenModalBtn", modal: "dlbModal", form: "dlbModalForm", radio: "dlbOutputMode", outputs: ["single", "mini_packet", "guide"],
    gen: "generateLewySpecializedPDF", list: "LEWY_ACTIVITIES", moved: ["Clinical rationale", "Caregiver Verification", "Anti-hallucination layout"] },
  { code: "ftd", name: "Osgood", open: "#ftdOpenModalBtn", modal: "ftdModal", form: "ftdModalForm", radio: "ftdOutputMode", outputs: ["single", "mini_packet", "guide", "ppa_board"],
    gen: "generateFtdSpecializedPDF", list: "FTD_ACTIVITIES", moved: ["Caregiver / OT Facilitator", "CST suite"] },
  { code: "late_stage", name: "Lorraine", open: "#lssOpenModalBtn", modal: "lssModal", form: "lssModalForm", radio: "lssOutputMode", outputs: ["single", "mini_packet", "guide", "soothe_sheet"], late: true,
    gen: "generateLateStageSpecializedPDF", list: "LATE_STAGE_ACTIVITIES", moved: ["Clinical Snoezelen rationale", "Caregiver / Sensory Specialist", "Caregiver Direction"] },
  { code: "korsakoff", name: "Thaddeus", open: "#korsakoffOpenModalBtn", modal: "korsakoffModal", form: "korsakoffModalForm", radio: "korsakoffOutputMode", outputs: ["single", "mini_packet", "guide"],
    gen: "generateKorsakoffSpecializedPDF", list: "KORSAKOFF_ACTIVITIES", moved: ["Anchor Logbook", "Clinical Rule", "Staff Facilitation Instruction"] },
  { code: "errorless", name: "Maribel", open: "#korsakoffOpenModalBtn", modal: "korsakoffModal", form: "korsakoffModalForm", radio: "korsakoffOutputMode", outputs: ["single"],
    gen: "generateKorsakoffSpecializedPDF", list: "KORSAKOFF_ACTIVITIES", moved: ["Anchor Logbook"], noEach: true }
];
const seed = SETS.map((s, i) => person("res-cond-" + i, s.name, s.code));

async function context(used){
  const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 }, acceptDownloads: true, serviceWorkers: "block" });
  await agreed(ctx);
  if (used != null) await ctx.addInitScript(n => { try { localStorage.setItem("cognicopia_gen_count", String(n)); } catch (e) { /* ignore */ } }, used);
  const p = await ctx.newPage();
  p.on("pageerror", e => errors.push(e.message));
  p.on("request", r => { const u = r.url(); if (!u.startsWith(base) && !/^(data|blob|about):/.test(u)) outside.push(u); });
  await p.goto(base + "packet.html"); await p.waitForTimeout(800);
  /* the activity lists are the page's own constants: one look-up by name, for the checks below */
  await p.evaluate(() => { window.activities = n => ({ VASCULAR_ACTIVITIES, LEWY_ACTIVITIES, FTD_ACTIVITIES, LATE_STAGE_ACTIVITIES, KORSAKOFF_ACTIVITIES })[n] || []; });
  await p.evaluate(async list => { await CG_STORE_READY; list.forEach(x => CG_LS.setItem("cognicopia_resident_" + x.id, JSON.stringify(x))); window.loadSavedProfilesList(); }, seed);
  return { ctx, p };
}
async function pick(p, i){
  if (await p.evaluate(() => { const b = document.getElementById("pfChange"); return !!(b && b.offsetParent !== null); })) await p.click("#pfChange");
  await p.click(`#pfList button[data-resident="res-cond-${i}"]`); await p.waitForTimeout(500);
}
const used = p => p.evaluate(() => genCount());
const chip = p => p.evaluate(() => { const b = document.getElementById("licBadge"); return b ? b.textContent.trim() : ""; });
/* the condition's own form: open it, choose the output, press its print button; resolves with the saved file, or null when none came */
async function viaForm(p, s, output, wait = 20000){
  await p.click(s.open); await p.waitForTimeout(300);
  await p.evaluate(([radio, out]) => { const r = document.querySelector(`input[name="${radio}"][value="${out}"]`); r.checked = true; r.dispatchEvent(new Event("change", { bubbles: true })); }, [s.radio, output]);
  const dl = p.waitForEvent("download", { timeout: wait }).catch(() => null);
  await p.evaluate(id => document.getElementById(id).requestSubmit(), s.form);
  const d = await dl;
  if (!d) return null;
  const f = path.join(tmp, `${s.code}-${output}-${Date.now()}.pdf`); await d.saveAs(f); return f;
}
async function direct(p, s, args){
  const dl = p.waitForEvent("download", { timeout: 20000 }).catch(() => null);
  await p.evaluate(([fn, a]) => window[fn](a), [s.gen, args]);
  const d = await dl; if (!d) return null;
  const f = path.join(tmp, `${s.code}-${args.activityId}-${Date.now()}.pdf`); await d.saveAs(f); return f;
}

const tally = { files: 0, resident: 0, staff: 0 };
/* tag: what was printed; pages from readPdf; staffOnly: the guide alone */
function judge(tag, pages, s, { staffOnly = false, activity = null } = {}){
  if (!pages) { ok(false, `${tag}: the PDF could not be read`); return; }
  tally.files++;
  const res = pages.filter(x => !x.staff), staff = pages.filter(x => x.staff), floor = s.late ? LATE_FLOOR : FLOOR, line = s.late ? LATE_LINE : LINE;
  tally.resident += res.length; tally.staff += staff.length;
  if (staffOnly) { ok(res.length === 0 && staff.length >= 1, `${tag}: the Facilitation Guide is staff pages only (${res.length} resident page(s))`); }
  else {
    ok(res.length >= 1, `${tag}: there is a sheet for the resident`);
    ok(pages[0].staff && /Facilitator Guide \(Staff Only\)/.test(pages[0].text), `${tag}: page 1 is the Facilitator Guide (Staff Only)`);
    const lead = pages.findIndex(x => !x.staff);
    ok(lead > 0 && pages.slice(lead).every(x => !x.staff), `${tag}: the staff guide is at the front and every page after it is the resident's`);
  }
  for (const x of res) {
    const at = `${tag} page ${x.n}`, body = x.text.split("\n").slice(1).join(" ");      // the first line is the shell's name header
    const bad = body.match(CLINICAL);
    ok(!bad, `${at}: no clinical label on the resident's sheet (found "${bad && body.slice(Math.max(0, bad.index - 40), bad.index + 30).replace(/\s+/g, " ")}")`);
    const dated = x.text.match(DATED);
    ok(!dated, `${at}: no date or page number on the resident's sheet (found "${dated && dated[0]}")`);
    ok(x.colours.length === 0, `${at}: pure black on white (${x.colours.join("; ")})`);
    ok(x.min >= floor - 0.05, `${at}: type at the stage's floor of ${floor} pt and up (smallest ${x.min} pt)`);
    ok(x.thin >= line - 0.01, `${at}: lines at the stage's floor of ${line} pt and up (thinnest ${x.thin} pt)`);
    ok(x.margin.length === 0, `${at}: nothing inside the 0.5 in margin (${JSON.stringify(x.margin)})`);
    ok(x.util >= 0.6, `${at}: at least 60% of the printable band is used (${Math.round(x.util * 100)}%: ${x.text.split("\n").slice(1, 3).join(" / ")})`);
  }
  ok(!pages.some(x => /\(continued\)|continued/i.test(x.text)), `${tag}: no page says "continued"`);
  /* a guide that runs over one page leaves no page of it near empty (a sign-off alone on a second sheet): set tighter or shared out evenly */
  if (staff.length > 1) for (const x of staff) ok(x.util >= 0.6, `${tag} staff page ${x.n}: a guide over one page has no page under 60% full (${Math.round(x.util * 100)}%)`);
  /* and no guide page ends on a heading (the guide's 14 pt headings) whose text is on the next page */
  for (const x of staff) ok(!x.endsOnHead, `${tag} staff page ${x.n}: no heading left alone at the foot of the page ("${x.endsOnHead}")`);
  const staffText = staff.map(x => x.text).join(" ").replace(/\s+/g, " ");
  if (!staffOnly) for (const m of s.moved) ok(staffText.includes(m), `${tag}: the staff guide holds "${m}"`);
  if (activity && activity.rationale) ok(staffText.includes(activity.rationale.slice(0, 40).replace(/\s+/g, " ")), `${tag}: the activity's rationale is on the staff guide`);
}

try {
  /* ---------- every output of every condition, through its own form ---------- */
  const { ctx, p } = await context();
  for (const [i, s] of SETS.entries()) {
    await pick(p, i);
    ok(await p.evaluate(() => !document.getElementById("cgAdapt").hidden), `${s.code}: the adapted set shows for ${s.name}`);
    for (const out of s.outputs) {
      const before = await used(p);
      const f = await viaForm(p, s, out);
      ok(!!f, `${s.code} ${out}: the form saves a PDF`);
      if (!f) continue;
      const after = await used(p), spent = after - before;
      if (out === "guide") ok(spent === 0, `${s.code} guide: the Facilitation Guide on its own spends no free packet (spent ${spent})`);
      else ok(spent === 1, `${s.code} ${out}: a print with the resident's sheet spends exactly one free packet (spent ${spent})`);
      if (out !== "guide") ok((await chip(p)).includes(String(50 - after)), `${s.code} ${out}: the free-packet count on the page follows (${await chip(p)})`);
      const pages = readPdf(f);
      const act = await p.evaluate(([list, modalSel]) => { const sel = document.querySelector("#" + modalSel + " select[id$='ActivitySelect']"); const id = sel && sel.value; const a = activities(list).find(x => x.id === id); return a ? { rationale: a.rationale } : null; }, [s.list, s.modal]);
      judge(`${s.code} ${out}`, pages, s, { staffOnly: out === "guide", activity: out === "single" ? act : null });
      if (pages && out !== "guide") ok(pages.some(x => !x.staff && x.text.includes(s.name)), `${s.code} ${out}: the resident's sheet carries ${s.name}'s name`);
    }
    await p.keyboard.press("Escape");
  }

  /* ---------- the single sheet of every activity of every condition, at two eras ---------- */
  /* fifty prints and more: as on a licensed computer for this part only (what is spent is proved above and below) */
  await p.evaluate(() => { window.__unlocked = window.unlocked; window.unlocked = () => true; });
  for (const [i, s] of SETS.entries()) {
    if (s.noEach) continue;
    await pick(p, i);
    const ids = await p.evaluate(list => activities(list).map(a => ({ id: a.id, rationale: a.rationale })), s.list);
    for (const [k, a] of ids.entries()) {
      const era = k % 2 ? "1940s" : "1960s";
      const args = { residentName: s.name, era, activityId: a.id, outputMode: s.code === "late_stage" && k % 3 === 0 ? "soothe_sheet" : "single" };
      const f = await direct(p, s, args);
      ok(!!f, `${s.code} ${a.id}: the single sheet saves`);
      if (f) judge(`${s.code} ${a.id} (${era}, ${args.outputMode})`, readPdf(f), s, { activity: a });
    }
  }

  await p.evaluate(() => { window.unlocked = window.__unlocked; });
  /* ---------- the errorless task builder ---------- */
  await pick(p, 4);
  {
    const before = await used(p);
    await p.click("#korsakoffTaskBuilderBtn"); await p.waitForTimeout(300);
    const dl = p.waitForEvent("download", { timeout: 20000 }).catch(() => null);
    await p.evaluate(() => document.getElementById("ktbModalForm").requestSubmit());
    const d = await dl; ok(!!d, "task builder: the form saves a PDF");
    if (d) {
      const f = path.join(tmp, "task-builder.pdf"); await d.saveAs(f);
      ok(await used(p) - before === 1, "task builder: the task sheet spends exactly one free packet");
      judge("task builder", readPdf(f), Object.assign({}, SETS[4], { moved: ["Prescribed prompt level", "Staff Assist Level", "Anchor Logbook"] }));
    }
    /* many steps are shared out over pages of the same title, none of them near empty */
    const many = Array.from({ length: 9 }, (_, k) => "Step number " + (k + 1) + " of the morning tea routine, done slowly");
    const dl2 = p.waitForEvent("download", { timeout: 20000 }).catch(() => null);
    await p.evaluate(st => generateKorsakoffTaskBuilderPDF({ taskName: "Morning Tea", residentName: "Thaddeus", era: "1950s", steps: st }), many);
    const d2 = await dl2;
    if (d2) { const f = path.join(tmp, "task-builder-9.pdf"); await d2.saveAs(f); const pg = readPdf(f); judge("task builder (9 steps)", pg, Object.assign({}, SETS[4], { moved: ["Anchor Logbook"] }));
      ok(pg && pg.filter(x => !x.staff).length >= 2 && many.every(t => pg.some(x => !x.staff && x.text.replace(/\s+/g, " ").includes(t.slice(0, 24)))), "task builder (9 steps): every step is printed, over two pages or more"); }
  }
  await ctx.close();

  /* ---------- the free packets used up: a resident's print opens the license window and saves nothing; the guide still prints ---------- */
  {
    const { ctx, p } = await context(50);
    for (const [i, s] of [[0, SETS[0]], [3, SETS[3]], [4, SETS[4]]]) {
      await pick(p, i);
      ok(await used(p) >= 50, `used up: ${s.code}: the computer has used its 50 free packets`);
      const f = await viaForm(p, s, "single", 4000);
      ok(!f, `used up: ${s.code}: a resident's print saves nothing`);
      ok(await p.evaluate(() => getComputedStyle(document.getElementById("gate")).display !== "none"), `used up: ${s.code}: the license window opens`);
      ok(await used(p) === 50, `used up: ${s.code}: nothing is spent`);
      await p.evaluate(() => closeGate());
      const g = await viaForm(p, s, "guide");
      ok(!!g, `used up: ${s.code}: the Facilitation Guide (a staff print) still prints`);
      ok(await p.evaluate(() => getComputedStyle(document.getElementById("gate")).display === "none"), `used up: ${s.code}: the guide does not open the license window`);
      await p.evaluate(() => closeGate());
      await p.keyboard.press("Escape");
    }
    /* the quick buttons and the print preview's Print go through the same gate */
    await pick(p, 3);
    const quick = p.waitForEvent("download", { timeout: 4000 }).catch(() => null);
    await p.evaluate(() => { const b = document.querySelector(".lss-card-print-shortcut"); if (b) b.click(); });
    ok(!(await quick), "used up: the late-stage Soothe Sheet button saves nothing");
    await p.evaluate(() => closeGate());
    const prev = p.waitForEvent("download", { timeout: 4000 }).catch(() => null);
    await p.evaluate(() => { window.openAilmentPrintPreview({ ailment: "vascular", residentName: "Winifred", era: "1950s", activityId: "budgeting" }); document.getElementById("appmPrintBtn").click(); });
    ok(!(await prev), "used up: the print preview's Print saves nothing");
    ok(await p.evaluate(() => getComputedStyle(document.getElementById("gate")).display !== "none"), "used up: the print preview's Print opens the license window");
    await ctx.close();
  }
  ok(errors.length === 0, "no script errors" + (errors.length ? ": " + errors.slice(0, 3).join("; ") : ""));
  ok(outside.length === 0, "nothing is requested from outside the page" + (outside.length ? ": " + outside.slice(0, 2).join(", ") : ""));
} finally { await browser.close(); srv.close(); }

console.log(problems.length ? `condition packets check FAILED: ${problems.length} problem(s), ${passed} passed\n  - ` + problems.slice(0, 80).join("\n  - ")
  : `condition packets check passed: ${passed} checks on ${tally.files} PDFs (${tally.resident} resident sheets, ${tally.staff} staff pages): no clinical label, date or page number on a resident's sheet, pure black, type and lines at the stage's floor, 60% full, no "continued"; the clinical text on the staff guide, no page of a longer guide under 60% or ending on a heading; one free packet a resident print, none for the guide; at 0 free packets the license window and no file`);
process.exit(problems.length ? 1 : 0);
