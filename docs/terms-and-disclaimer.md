# Terms of Service and the non-medical disclaimer

Cognicopia is an educational and cognitive enrichment activity tool. It is not a medical device, and it gives no diagnosis, treatment or medical advice. The owner's wording is in one place, `js/legal.js`, and is repeated word for word on `terms.html`. `scripts/check-terms.mjs` compares them letter for letter.

## What a person sees

- **The first visit.** On the packet tool, the Packet Builder and Resident Profiles a bar at the foot of the window shows the disclaimer and an "I agree" button. Choosing it saves `cognicopia_eula_accepted` = `true` in this browser only, and the bar does not come back on this computer. It never prints, and it is not shown on `terms.html`.
- **The tablet activities do not show it.** They are for residents; staff agree on the packet tool or the Packet Builder, and the agreement is kept for the whole site on that computer.
- **The footer.** "Terms of Service & Disclaimer" is in the shared footer of every page that has one, in the packet tool's footer and at the foot of the Packet Builder's menu.
- **`terms.html`.** The full text, a short plain-words list and a button that clears the saved agreement so the bar shows again.

## The line on the staff sheet, the cover and the answer key

"Cognicopia Enrichment Activity — For Cognitive Engagement Only. Not Medical Advice." is printed small, in black, centered in the top margin about 0.35 in below the paper's edge.

The owner's decision (November 24, 2026): the line is printed on the pages for staff (the Staff Companion Sheet and the other staff guides, the facility index of a whole-building bundle), on the cover and on the answer key. It is never printed on a resident's own page. A resident's page also carries no date and no "Page X of Y": only the resident's name, and the wing or the week, in its header. Staff pages keep the date and "Page X of Y" (counted over the whole file).

- **PDF files.** `assets/vendor/jspdf-atkinson.js` (the one place every PDF is made; `packet.html` carries a copy, and the build proves the two match) stamps the line when the file is saved or output. A maker whose file holds resident pages sets `doc.__legalPages = function (pageNumber) { ... }` and the line goes only on the pages it says yes to: the packet tool's shell does this for the packet, the whole-building bundle and the condition packets. Without it every page carries the line. A maker that is not an activity, such as an invoice, sets `doc.__noLegal = true`.
- **Printed sheets.** The Packet Builder's print style carries the same line on its staff sheets (`#printRoot .sheet-staff`), not on a resident's sheet.

The line is 8 pt, smaller than the staff floor used inside the page, because there is no room for a second large line inside the 0.5 in margin; it sits where printers still reach and clear of the page's own header. `scripts/check-terms.mjs` proves the per-page choice, and `scripts/check-generate-ui.mjs` reads a real packet back: the line, the date and the page number on the Staff Companion Sheet, none of them on a resident page.

## What this is not

This is a plain statement of purpose, not legal advice. Have your attorney read `terms.html` before the first facility signs anything.
