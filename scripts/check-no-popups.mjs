#!/usr/bin/env node
/* =====================================================================
   No browser pop-ups anywhere a person works (.claude/skills/cognicopia-visual-style: "no native alert, confirm or prompt"):
   every question and every notice is an in-page window (js/dialogs.js, CogniDialog). The browser's own windows are blocked in some embedded
   browsers (they answer "no" without showing anything), look like nothing else on the site and cannot be read at the size the site is set to.

   Scans the pages (root and resources/) and the scripts the pages load (js/, src/, assets/ except vendored libraries) for a call to
   alert(, confirm( or prompt( that is not a method of something else (CogniDialog.confirm is the replacement) and not inside a comment.
   Node built-ins only. Run: node scripts/check-no-popups.mjs
   ===================================================================== */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const SKIP = new Set(["node_modules", ".git", "platform", "docs", ".claude", "vendor", "fonts", "tools", "license-service", "outreach", "scripts", "out"]);
const files = [];
function walk(dir, exts){
  for (const e of fs.readdirSync(dir, { withFileTypes: true })){
    if (SKIP.has(e.name) || e.name.startsWith(".next")) continue;
    const f = path.join(dir, e.name);
    if (e.isDirectory()) walk(f, exts); else if (exts.includes(path.extname(e.name))) files.push(f);
  }
}
walk(ROOT, [".html", ".js", ".ts"]);
const CALL = /(?<![\w$.])(?:window\.|globalThis\.|self\.)?(alert|confirm|prompt)\s*\(|\b(?:window|globalThis|self)\.(alert|confirm|prompt)\s*\(/g;
const bad = []; let scanned = 0;
for (const f of files){
  const rel = path.relative(ROOT, f).split(path.sep).join("/");
  if (/jspdf|\.min\.|jsqr|bundle|vendor/.test(rel)) continue;
  let text = fs.readFileSync(f, "utf8"); scanned++;
  if (rel === "js/dialogs.js") continue;
  text = text.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, " ")).replace(/(^|[^:"'`\\])\/\/[^\n]*/g, (m, a) => a + " ".repeat(m.length - a.length));
  CALL.lastIndex = 0; let m;
  while ((m = CALL.exec(text))){
    const line = text.slice(0, m.index).split("\n").length, src = text.split("\n")[line - 1].trim().slice(0, 100);
    const full = text.split("\n")[line - 1];
    if (full.length > 1500 || /\bfunction\s+(alert|confirm|prompt)\s*\(/.test(full)) continue;   // a minified library, or a function that is merely named so
    if (/["'`][^"'`]*$/.test(text.slice(text.lastIndexOf("\n", m.index) + 1, m.index)) && !/\)\s*$/.test(text.slice(text.lastIndexOf("\n", m.index) + 1, m.index))) continue;   // inside a string on that line
    bad.push(`${rel}:${line}: ${src}`);
  }
}
/* the check can tell: a made-up line is caught, and the replacement is not */
const probe = t => { CALL.lastIndex = 0; return CALL.test(t); };
const proofs = [probe("if (confirm('Sure?')) go();"), probe("window.alert('hi')"), !probe("await CogniDialog.confirm({})"), !probe("const confirmed = true")];
if (!proofs.every(Boolean)) bad.push("the check's own self-test failed");
/* no emoji on a control, its label or a heading on any published page (.claude/skills/cognicopia-visual-style: "no emoji"; a picture a
   person must interpret is not a label). Every page at the root and under resources/ (tools/ and platform/ are not published), and the
   buttons and labels the scripts build (js/ and src/engine/): <a>, <button>, <label>, <option>, <summary> and the headings, written as the
   character, an HTML entity or a \u escape. The tick (U+2713) and the cross (U+2715) are plain marks, not pictures, and stay allowed. */
const EMO = /[\u{1F000}-\u{1FAFF}\u2600-\u2612\u2614-\u2712\u2714\u2716-\u27BF\u2B50\u2B1B\u2B1C\u2300-\u23FF\uFE0F]/u;
const decode = s => s
  .replace(/&#x([0-9a-f]+);/gi, (m, h) => { try { return String.fromCodePoint(parseInt(h, 16)); } catch (e) { return m; } })
  .replace(/&#(\d+);/g, (m, d) => { try { return String.fromCodePoint(+d); } catch (e) { return m; } })
  .replace(/\\u\{([0-9a-f]{1,6})\}/gi, (m, h) => { try { return String.fromCodePoint(parseInt(h, 16)); } catch (e) { return m; } })
  .replace(/\\u(d[89ab][0-9a-f]{2})\\u(d[c-f][0-9a-f]{2})/gi, (m, a, b) => String.fromCharCode(parseInt(a, 16), parseInt(b, 16)))
  .replace(/\\u([0-9a-f]{4})/gi, (m, h) => String.fromCharCode(parseInt(h, 16)));
const TAG = /<(a|button|label|option|summary|h[1-6])\b[^>]*>([\s\S]{0,600}?)<\/\1\s*>/gi;
const BUILT = /\b(?:textContent|innerText|innerHTML)\s*[+]?=|\b(?:label|confirm|badge|buttonText|btnText)\s*:\s*["'`]|setAttribute\(\s*["']aria-label["']/;
const tagHits = (text, rel) => { for (const m of decode(text).matchAll(TAG)) if (EMO.test(m[2])) bad.push(`${rel}: an emoji on <${m[1].toLowerCase()}>: ${m[2].replace(/\s+/g, " ").slice(0, 70)}`); };
const pages = [], scripts = [];
for (const e of fs.readdirSync(ROOT)) if (e.endsWith(".html")) pages.push(e);
(function walkRes(dir){ for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })){ const r = dir + "/" + e.name; if (e.isDirectory()) walkRes(r); else if (e.name.endsWith(".html")) pages.push(r); } })("resources");
(function walkJs(dir){ for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })){ const r = dir + "/" + e.name; if (e.isDirectory()) walkJs(r); else if (e.name.endsWith(".js") && !/\.min\.|vendor|bundle|jspdf/.test(r)) scripts.push(r); } })("js");
for (const e of fs.readdirSync(path.join(ROOT, "src/engine"))) if (e.endsWith(".js")) scripts.push("src/engine/" + e);
const builtHits = (text, rel) => text.split("\n").forEach((ln, i) => { const d = decode(ln.replace(/(^|[^:"'`\\])\/\/[^\n]*$/, "$1")); if (BUILT.test(d) && EMO.test(d) && !/\/\[[^\]]*\\u/.test(ln)) bad.push(`${rel}:${i + 1}: an emoji in a label built in script: ${ln.trim().slice(0, 90)}`); });
const noBlockComments = s => s.replace(/\/\*[\s\S]*?\*\//g, m => m.replace(/[^\n]/g, " "));
for (const rel of pages){
  const text = fs.readFileSync(path.join(ROOT, rel), "utf8").replace(/<!--[\s\S]*?-->/g, m => m.replace(/[^\n]/g, " "));
  tagHits(text, rel);
  builtHits(text.replace(/<script\b[^>]*>([\s\S]*?)<\/script>|[^\n]/g, (m, js) => js != null ? "\n".repeat((m.match(/\n/g) || []).length - (js.match(/\n/g) || []).length) + noBlockComments(js) : " "), rel);   // the page's own scripts, on their own lines
}
for (const rel of scripts){
  const text = noBlockComments(fs.readFileSync(path.join(ROOT, rel), "utf8"));
  tagHits(text, rel);
  builtHits(text, rel);
}
/* the rule can tell: a made-up emoji label is caught in each form, and a plain one, the tick and the cross are not */
const emoProbe = t => decode(t).match(TAG) && EMO.test(decode(t));
if (!(emoProbe('<button>\u{1F319} Night</button>') && emoProbe('<a href="#">&#9993; Mail</a>') && emoProbe('<label>\\u{1F0CF} Cards</label>') && emoProbe('<option>\\uD83C\\uDFB2 Random</option>') && emoProbe('<h2>\u270F\uFE0F Puzzles</h2>')
  && !emoProbe('<button>Night Shift: Off</button>') && !emoProbe('<button>Finish \u2713</button>') && !emoProbe('<button>\u2715 Close</button>'))) bad.push("the emoji rule's own self-test failed");console.log(bad.length ? `no-popups check FAILED: ${bad.length} problem(s) (the browser's own windows, or an emoji on a control)\n  - ` + bad.slice(0, 40).join("\n  - ") : `no-popups check passed: ${scanned} files, no alert, confirm or prompt, and no emoji on a link, button, label, option, summary or heading on ${pages.length} published pages or in ${scripts.length} scripts that build them`);
process.exit(bad.length ? 1 : 0);
