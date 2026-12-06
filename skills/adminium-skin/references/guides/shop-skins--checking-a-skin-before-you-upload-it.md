<!-- produced from apps/docs/src/content/docs/guides/shop-skins.md § Checking a skin before you upload it; do not edit -->

# A shop's own skin: Checking a skin before you upload it

The checks are the MIT package `@adminiumjs/skin-kit`. Its `checkSkin(contract, skinJson, files)` says what
the server will say, and `checkSkinCss` runs the CSS filter in a real browser (Playwright) and lists every rule
it leaves out. The app's contract is the `skin-contract.json` beside its customer side's `index.html`.
