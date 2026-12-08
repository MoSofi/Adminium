---
'@adminium/server': patch
'@adminium/skin-kit': patch
---

**The kit's contract diff sees kit 1.2's fit rules, a label may name the page title, and the served skin carries its name.**

- **`diffContracts` / `assertAdditive`** now compare a title's `heading`, a slot's `together` groups, the app's `derived` shares and `contractRadius`. Adding a heading or a group, or mixing a derived token differently, refuses skins that fitted, so it is breaking, except in the one release that moves a contract onto kit 1.2 (no skin could have been checked against them before). Taking one away is additive; the contract button's corner never changes a skin's fit.
- **A title's heading** holds only a block's `text`: a section's `label` or a picture's `alt` may name the title too (an accessible name, not a second title on the page).
- **The served config's skin entry has `name`** (skin.json's own), so an app's Skin pane can say what is worn without fetching skin.json. The kit's `readSkinConfig` keeps it.
