# @adminiumjs/skin-kit

A shop's own skin, as data. MIT.

An Adminium app's customer side (an online shop, say) can wear a **skin package**: the shop's colours and
faces, its own header, home sections, product card and footer, CSS for each of those parts, fonts and pictures.
A skin carries no script and no input field; this kit holds it to that.

What is in it:

| Import | Runs in | What |
|---|---|---|
| `@adminiumjs/skin-kit` | Node and browsers | the `skin.json` envelope and block vocabulary, `validateSkin(skinJson, contract)`, the token set and its value grammars, the AA contrast checks, contract helpers (`parseContract`, `fits`, `diffContracts`), the page vocabulary (`validatePage`) |
| `@adminiumjs/skin-kit/loader` | browsers | `loadSkin` (2.5 s budget, integrity-checked fetches, the CSS filter through the browser's own parser), `applySkin`, `?skin=off` |
| `@adminiumjs/skin-kit/react` | browsers | `SkinProvider` and `SkinSlot`: each slot drawn from its block tree in its own error boundary, the app's own controls placed but never changed; `PageView`, `SkinPage` and `skinPages` for pages (kit 1.1) |
| `@adminiumjs/skin-kit/testing` | Node | `checkSkin`, `checkSkinCss` (Playwright), `assertAdditive` for an app's released contracts, and the hostile cases every app should refuse |
| `@adminiumjs/skin-kit/page.css` | browsers | the look of a page drawn by `PageView`, on the shared tokens |

## Checking a skin before you upload it

```js
import { readFileSync } from 'node:fs';
import { checkSkin, checkSkinCss } from '@adminiumjs/skin-kit/testing';

const contract = JSON.parse(readFileSync('skin-contract.json', 'utf8')); // beside the app's customer index.html
const skin = JSON.parse(readFileSync('skin.json', 'utf8'));
const files = ['css/header.css', 'fonts/display.woff2', 'img/hero.webp'];

console.log(checkSkin(contract, skin, files).problems);
console.log((await checkSkinCss(contract, skin, (path) => readFileSync(path, 'utf8'))).dropped);
```

Every problem names its place: `skin.json › home.featured › c.1: unknown prop \`badge\``.

## The rules, briefly

- Tokens only from the shared list (`--bg`, `--fg`, `--accent`…, radii, shadows, faces), each in its grammar,
  and every colour pair at WCAG AA in light and dark.
- Blocks: `stack`, `row`, `grid`, `heading`, `text`, `image`, `link`, `icon`, `host`. A `{hole}` names a prop the
  slot is given and is drawn as text; pictures only through `src`, links only to the app's routes.
- CSS: the skin's own classes only, joined by a space or `>`; logical properties; colours only as tokens; no
  `url()`, no fixed position, no custom properties. Anything else is dropped and reported.
- The app's controls (search, basket, sign-in, menu…) are placed by area and kept whole; prices and totals use
  the app's own faces; the legal links under the footer are the app's.

## Pages (kit 1.1)

An app whose contract says `"pages": { "prefix": "/p/" }` shows pages: a Landing page the owner made on the
dashboard (read from the app's `_pages/` folder) and a skin's own pages (`pages` in `skin.json`, a skin written
for kit 1.1). Both are the Landing pages' blocks without the form, checked by `validatePage` and drawn by
`PageView`: text as text, links only through the app's router, pictures only from the addresses the app gives.
A skin written for kit 1.0 keeps fitting an app at 1.1.

Adminium's guide: https://adminium.dev/guides/shop-skins/
