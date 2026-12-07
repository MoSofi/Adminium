---
'@adminium/server': patch
'@adminium/dashboard': patch
'@adminium/skin-kit': patch
---

**The Designer's skin mode can start a skin as a copy of one of the app's built-in looks.**

- **"A copy of <look> (built in)"** is offered in "Make a skin" for each look the app's skin contract lists, and says first what a copy can't take: the look's drawings stay in the app.
- **Read in your own preview:** while the skin is still the blank it started as, only your framed preview is served the shop wearing the look (no skin over it, allowed in production because no other visitor or page sees it). The preview reads its colours and faces with the kit's `readBuiltInSkin` and hands them to the Designer.
- **Checked before it is written:** the server takes only a copy of that look for that contract, no slot drawn, fonts as `use_font` takes them (OFL in the file's name table, an OFL text beside each family, never a face the app owns), every file within the kit's caps. It writes `skin.json`, the faces, `AUTHORS.txt` ("Based on …") and `SOURCES.txt`, audits it, and refuses while a turn runs. The preview then wears the skin again.
- **What the copy could not take** is named in the skin's panel, and told to the model.
- **Kit:** `readBuiltInSkin` runs in the page itself too (it is in `@adminium/skin-kit/testing/dom`), and leaves out a file over the kit's caps, saying so.
