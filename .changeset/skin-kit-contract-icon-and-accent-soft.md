---
'@adminium/skin-kit': patch
'@adminium/docs': patch
---

**The contract button's corners no longer clip its icon, and a wrong soft-fill share is refused.** What is inside the contract button (its lock icon, its words) takes no corners and no fill of its own, with or without a skin, so the button's rounded corners never cut into the icon. `holdOwnerTheme`'s `accentSoft` is a fraction per theme (0.1 is 10%); a value outside 0–1, such as a percent, now throws a `RangeError` instead of quietly pushing the accent to black or white. The docs say to give a look's own `--accent-2` among its tokens.
