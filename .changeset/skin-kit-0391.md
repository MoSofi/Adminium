---
'@adminium/skin-kit': patch
'@adminium/docs': patch
---

**A box's own corner token, a page head hook, hosts read when drawn, and which theme's accent the owner moved.** `--radius-block` is the corner of a box that is no control: a skin may set it, and where it doesn't the kit writes `min(var(--radius-control), 14px)`, so pill controls never round a box into an ellipse; `SHAPE_RADII` sets it per shape. `usePageHead(page, siteName)` sets the tab's title and description while a page is drawn and puts them back after. `createSkinBoot` takes `hosts` as a function too, read when a screen is drawn, so an app whose nav host names the skin's pages has no import cycle. `holdOwnerTheme` says per theme whether the accent in `accentPair` is the owner's (`moved`). The skins guide now says when to hand a host as `HOST_OFF` and that `--shadow-color` is held to 60% even where every shadow is `none`.
