---
'@adminium/server': patch
'@adminium/dashboard': patch
'@adminium/i18n': patch
'@adminium/meta': patch
---

**The Designer makes skins.** A skin is a shop's own look for an app it runs here: its colours, faces, words and the layout of its header, home sections, cards and footer. Until now a skin was made by hand or with `adminium skin new`; now the Designer makes one with you.

- **Make a skin** from the Designer's home, for any installed app whose shop takes a skin. Start from a blank on the app's own look, from a copy of a skin installed on this server (its AUTHORS.txt keeps whose it was), or from the next version of your shop's own skin.
- **A skin session is its own kind of session.** It is told only what a skin is and the app's skin contract, so it sends about 3,000 tokens with each request where an app session sends about 15,700. It writes only the skin's folder (`skins/<name>/`), never the app.
- **Its tools:** colours with a contrast check on every change, OFL fonts brought in from Google's catalogue with their licence and source lines, each part of the shop drawn and checked against the contract before it is written, each part's CSS, and the skin's own words per language.
- **The preview** shows your shop wearing the skin as it is after each step, for you alone, "Preview, not live yet". A shop on its own domain opens in a tab.
- **The panel** shows the colours, faces, languages and which parts the skin draws, and the check: each finding with **Fix it**. Then **Use on this shop**, **Download package**, or **Submit to the catalog** once the catalog's check passes.
- **Skins that already fit are offered first.** Before a new look is made, the Designer shows the skins installed here and the catalog's that fit the shop, so a skin that already exists costs none of your AI. A "Start with an app" copy is offered the skins of the app it was copied from.
- **Using a skin on a shop makes it that shop's choice.** Before, a shop that already had a skin kept wearing the first one attached, and a second "Use on…" changed nothing visible. Now the skin last used on a shop is what its pages set to "Same as the install" wear; a page with a skin of its own keeps it, and the every-install switch still comes first. The surfaces page names that skin: "Same as the install (Harbour)".
- **Studio › Add-ons › Skins:** Install asks which shops to use the skin on, and an update says what changed and which shops it changes.
