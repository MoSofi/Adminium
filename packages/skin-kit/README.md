# @adminiumjs/skin-kit

A shop's own skin, as data. MIT.

An Adminium app's customer side (an online shop, say) can wear a **skin package**: the shop's colours and
faces, its own header, home sections, product card and footer, CSS for each of those parts, fonts and pictures.
A skin carries no script and no input field; this kit holds it to that.

What is in it:

| Import | Runs in | What |
|---|---|---|
| `@adminiumjs/skin-kit` | Node and browsers | the `skin.json` envelope and block vocabulary, `validateSkin(skinJson, contract)`, the token set and its value grammars, the AA contrast checks, contract helpers (`parseContract`, `fits`, `diffContracts`), the page vocabulary (`validatePage`); for apps: `holdOwnerTheme`, `SHAPE_RADII`, `allowedFace`, `sectionOrder`, the shared prop types and `richOf`, `checkTarget`, `screenKindOf`, the locked faces and the contract button's names |
| `@adminiumjs/skin-kit/loader` | browsers | `loadSkin` (2.5 s budget, integrity-checked fetches, the CSS filter through the browser's own parser), `applySkin`, `?skin=off` |
| `@adminiumjs/skin-kit/react` | browsers | `SkinProvider` and `SkinSlot`: each slot drawn from its block tree in its own error boundary, the app's own controls placed but never changed; `PageView`, `SkinPage` and `skinPages` for pages (kit 1.1); `makeSlot`, `ContractButton`, `useHostShown`, `usePageHead` |
| `@adminiumjs/skin-kit/testing` | Node | `checkSkin`, `checkSkinCss` (Playwright), `assertAdditive` for an app's released contracts, the hostile cases every app should refuse, `contractConformance` with three checks of a drawn page, and `sameFace` |
| `@adminiumjs/skin-kit/testing/dom` | browsers | the three checks of a drawn page and `sameFace`, with no Node module; `testing/dom.iife.js` is the same as one file a Playwright page adds (`AdminiumSkinKitDom`) |
| `@adminiumjs/skin-kit/boot` | browsers | `createSkinBoot`: an app's skin start-up (load, apply, drop, re-read, the provider, the default link), screens failing closed |
| `@adminiumjs/skin-kit/preview` | browsers | the Look preview handshake between an app's staff side and a customer tab it opened |
| `@adminiumjs/skin-kit/visits` | browsers | `VisitBanner` and `VisitCountingLink`: the visit banner, its Choose sheet and the "Visit counting" panel, in the app's tokens, through the app's public client (Adminium 0.3.97) |
| `@adminiumjs/skin-kit/page.css` | browsers | the look of a page drawn by `PageView`, on the shared tokens |
| `@adminiumjs/skin-kit/contract.css` | browsers | the contract button's look with no skin on |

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

## Visit counting on an app's customer side

Where the owner counts visits, the server says what to ask each visitor; the kit draws it, in the app's tokens, with
the server's own words. One line in the app's layout, outside every skin slot, and one in its footer:

```tsx
import { VisitBanner, VisitCountingLink } from '@adminiumjs/skin-kit/visits';

<VisitBanner client={client} />                // the band, when something asks this visitor first
<VisitCountingLink client={client} />          // "Visit counting", beside the legal links
```

`client` is the app's `@adminiumjs/public-client` client (null draws nothing). The language is the page's
`<html lang>` unless `language` is given. Without a `VisitCountingLink`, the banner draws "Visit counting" under
the page itself. Nothing is drawn off a customer surface, on a server before 0.3.97, or while the server holds its
words back. A yes given here is what `client.pageSeen()` reads next, and what links a signed-in customer's looks to
their account. The parts that draw load as their own chunk, with their look; nothing to import but the line above.

## For an app: the shared theme layer and start-up

Each app keeps its own data (its looks, faces, slots, hosts, routes and drawings); the kit holds the code that reads
it the same way everywhere.

```js
import { holdOwnerTheme, sectionsShown, checkTarget } from '@adminiumjs/skin-kit';
import { createSkinBoot } from '@adminiumjs/skin-kit/boot';
import { makeSlot, ContractButton } from '@adminiumjs/skin-kit/react';

// The owner's colours over a look, each held to AA in both themes; `held` is the Look screen's "Shown as".
const { vars, common, held } = holdOwnerTheme(LOOKS[look], ownerRow, { faces: FACES, skin: wornSkinGrounds });

// An owner's link: one of the pages the app allows, an https: address or a mailto: one (tel: when asked).
const link = checkTarget(typed, { routes: ['shop', 'about', 'care'] });

// The skin start-up: every view not listed free, and not in the contract, is a rules screen.
export const skin = createSkinBoot(CONTRACT, { hosts, icon, free: ['home', 'shop', 'product'], href, follow });
```

- **Screens fail closed.** `createSkinBoot` takes the views a skin may dress (`free`); a view the contract doesn't list
  and the app doesn't call free is a rules screen. `contractConformance(contract, { views, free, … })` in the app's
  tests fails for a view in none, or two, of rules, bare and free.
- **The faces on rules screens.** The app declares `--app-font-text`, `--app-font-mono` (and `--app-font-heading`) in a
  stylesheet with `appFacesCss()`: literal family lists, never `var()`, never in a `style` attribute
  (`inlineTokenProblems` finds one). An app that draws with inline styles uses `lockedFace('mono')` for its figures,
  totals and buttons on rules screens. No skin token reaches these names. With a skin on, the kit sets the app's text
  face on a rules screen's main content itself, so text there that names no face is not drawn in the skin's.
- **Hosts stay readable.** A host a skin places is measured as it is drawn, its words at 4.5:1 on the ground the skin
  chose. A required one that fails puts the app's own part back; an app's own legal band draws whenever
  `useHostShown('legal')` is false.
- **The contract button.** Every press that creates a payment duty is `<ContractButton>Order and pay</ContractButton>`:
  the app's text face and its `--app-contract-bg`, `-fg`, `-edge`, `-ring` and `-radius` colours, no small capitals, no
  skin outline, and never the amount (show the total above it). Draw it outside every slot; import
  `@adminiumjs/skin-kit/contract.css` once. `contractButtonProblems` checks a drawn page. An app with a built-in
  look of its own pins it there too: `contractButtonCss(true, ':root[data-skin]')`. It is never natively
  disabled: `busy` keeps focus while a press runs, `unavailable` keeps it in the tab order with `aria-disabled` and
  the app's reason (`reasonId`) as its description, and swallows the press; `icon` is a decorative picture before the
  words, hidden from screen readers. Style the unavailable button with `.kit-contract[aria-disabled="true"]`: a
  `.kit-contract:disabled` rule matches nothing.
- **The container.** The container the contract names (`container`) must be declared by an element of the app that
  holds the slots, or a skin's `@container` rules never match; and that element must not hold the app's fixed layers
  (toasts, sheets), which a container would place inside itself. Keep those beside it.
- **Built-in looks.** An app that draws looks of its own lists them in its contract, in the order it offers them:
  `"looks": [{ "id": "workshop", "name": "Workshop", "author": "Adminium" }]`. The id is what the app's look setting
  stores. A data skin can start as a copy of one: `adminium skin new <app> --from workshop`. Listing looks needs no
  new contract version.
- **The Look preview.** `createPreviewHost` on the staff side and `startPreview` on the customer side, with the app's
  columns and a checker for each (the same checks as the saved row). The trusted origins come from the served config,
  never from the address.

Adminium's guide: https://adminium.dev/guides/shop-skins/
