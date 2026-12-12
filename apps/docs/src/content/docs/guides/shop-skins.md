---
title: A shop's own skin
description: How a shop wears a look of its own — a skin package of data, uploaded and attached to one shop — what it may change, what it never touches, and what Adminium checks before a shopper sees it.
---

An app's customer side has a look of its own. A **skin package** gives one shop a different one: its colours
and faces, its own header, home page sections, product cards and footer, and its own pictures. Everything it
doesn't change stays the app's, and moves on with the app's updates. Skins need Adminium 0.3.82 or later and
an app whose customer side takes them (it says so in its manifest, `frontends[].skin.contract`).

## A skin is data

A skin package is an add-on with a `skin` block. It carries:

- `skin.json`: the colours and faces for light and dark, and for each part of the shop the app opens to skins
  a layout built from a fixed set of blocks (stack, row, grid, heading, text, image, link, icon, and the
  app's own controls: search, basket, sign-in, menu…);
- CSS for each part, which the shopper's browser keeps inside that part;
- fonts (`.woff2`, with their licence text) and pictures (`.png`, `.jpg`, `.webp`, `.avif`).

Every colour is `#rrggbb` in both themes, but `--shadow-color`: an `rgba()` at most 60% opaque, checked even
when every shadow token is `none` and no shadow ever draws it. A look whose shadows are flat (one that would
write `--shadow-color: var(--accent)`) writes a quiet one instead, such as `rgba(0, 0, 0, 0.2)`.

It carries **no script and no input field**, and no SVG. It can't reach checkout, the basket or a shopper's
session: on the screens where money or personal data is handled only its header, announcement and footer
draw, and prices, totals and the order button always use the app's own faces and colours. The legal links
under the footer are the app's and can't be moved or hidden. A whole package is at most 20 MB.

## Each shop its own

A skin is attached to one install of an app. An app installed on several databases (one shop per partner)
has one install per database, and each can wear its own skin package, under its own key:

```jsonc
"key": "local-riverside-skin",
"publisher": { "id": "local", "name": "Riverside" },
"categories": ["skin"],
"addOn": {
  "attaches": [{ "app": "ecommerce-shop" }],
  "connect": { "kind": "none" },
  "skin": {
    "of": { "app": "ecommerce-shop", "contract": "1.0" },
    "data": "skin.json",
    "assets": ["css/header.css", "fonts/display.woff2", "img/hero.webp"]
  }
}
```

An add-on you upload carries the publisher `local` and a key that starts `local-`. One version of a key runs
on a server, so each partner's skin has a key of its own. Upload it in **Studio → Add-ons**, install it on the
shop's database and attach it to the app there. One skin package per shop: detach the old one first.

## What Adminium checks, and when

Every time a shop's page asks for its configuration, the server works out whether the attached skin may be
worn: it is switched on, the contract it was written for fits the app build being served (the same major
version, a minor no newer), every file is of an allowed type and size, and `skin.json` passes the skin kit's
checks against that app's contract. The answer is never stored. When it is no, the shop shows its own look,
and the package's row in Studio says which shop wears it and, for one that doesn't, where in the package the
problem is and why ("skin.json › home.featured: unknown prop `badge`").

The shopper's browser checks again before it draws a block, filters the CSS through its own parser, and falls
back to the app's look for any part that fails, within 2.5 seconds or not at all. Add `?skin=off` to a shop's
address to see it without its skin.

When an app update changes its skin contract's major version, a skin written for the old one stops showing
and the shop shows its own look until a fitting skin is uploaded.

### What no skin reaches

From skin kit 0.3.86, the browser also holds a skin away from what a shopper must always be able to
read and press. A skin that keeps the app's controls readable is drawn as before.

- **A screen nobody listed is a rules screen.** An app names the screens a skin may dress. Any other
  screen (one the contract forgot) keeps the app's own faces and draws only the rules slots: header,
  announcement and footer.
- **The app's faces hold on rules screens.** On pay, sign, accept and legal screens the main content
  keeps the app's own faces, also in an app that styles inline. With the kit's start-up its headings
  keep them too.
- **The app's controls stay readable.** Each control a skin places (search, basket, the legal links)
  is measured as it is drawn: shown, at least 24 px each way, inside its slot, on top, and its words at
  4.5:1 on the ground the skin chose under it. A slot falls back to the app's own drawing when a
  required control fails, and when its frame is drawn as `display: contents`. An app's own legal
  links band draws whenever the skin's legal links would not read.
- **The contract button is the app's.** "Order and pay", "Book and pay" and every other press that
  creates a payment duty is drawn in the app's own text face and colours, never in small capitals,
  never with a skin's outline, and never with the amount on it. No skin rule changes it.

## Pages in the shop

An app whose skin contract says where it shows pages (Maker Shop shows them at `/p/<address>`) draws two kinds
of page inside its own header and footer, in the skin's colours and faces. Both need Adminium 0.3.83 or later
and an app built on skin kit 1.1.

**Landing pages you make on the dashboard.** With the Landing pages add-on attached to the shop's install and
switched on there (in **Studio → Add-ons**, as for any add-on), every live page of that add-on can be
shown in the shop at its own address: the page's address there is the one you gave it in the editor. A draft or a
page switched off is never shown, and a shop on another database shows only the pages attached to it. The shop's
nav and footer can link to any of them (the app's own settings say which, and in what order). Two things are
left out inside the shop:

- **a form**: a Form block, and a button that goes to it, aren't drawn in the shop. A page whose point is its
  form stays at its own address under `/x/pages/`, where the form works;
- **the page's own footer and cookie banner**: the shop's are shown instead.

A privacy notice must be set before any page is shown: this server's (**Server settings → Privacy &
public pages**), or, from Adminium 0.3.86, the install's own, published in
[Legal texts](/guides/legal-texts/) with its business named.

**A skin's own pages.** A skin package written for kit 1.1 may carry pages of its own under `pages` in
`skin.json`, each written in the same blocks the Landing pages editor uses (hero, heading, text, picture,
button, columns, features, quote, questions, spacer), with no form:

```jsonc
"kit": "1.1",
"of": { "app": "maker", "contract": "1.1" },
"pages": {
  "our-story": {
    "v": 1,
    "title": "Our story",
    "description": "How the studio began.",
    "blocks": [
      { "id": "hero", "kind": "hero", "heading": "Our story", "text": "A laser and a kiln.",
        "picture": { "file": "img/nook.webp", "alt": "A book nook from the studio" } },
      { "id": "more", "kind": "button", "label": "Shop the pieces", "link": { "kind": "route", "to": "shop" } }
    ]
  }
}
```

A page's pictures are the package's own picture files (listed in `skin.assets`); a button goes to an `https:`
address, another page of the skin (`{ "kind": "page", "key": "visiting" }`) or one of the app's routes
(`{ "kind": "route", "to": "shop" }`). Every text is plain text, drawn as text. An address is lower-case letters,
digits and dashes, and is never one of the app's routes or screens, a legal page's word (`terms`, `privacy`,
`legal-notice`, `imprint`, `withdrawal`…) or a sign-in's. When a Landing page and a skin's page share an address,
the Landing page is shown: switch it off to show the skin's. A skin with pages needs an app that shows them: one
written for kit 1.0, or a contract without pages, can't wear it, and Studio says why.

## Checking a skin before you upload it

The checks are the MIT package `@adminiumjs/skin-kit`. Its `checkSkin(contract, skinJson, files)` says what
the server will say, and `checkSkinCss` runs the CSS filter in a real browser (Playwright) and lists every rule
it leaves out. The app's contract is the `skin-contract.json` beside its customer side's `index.html`.

## For an app: the kit's shared parts

From skin kit 0.3.86 the kit also holds the theme and skin start-up code each shop app wrote for
itself. Everything is added beside what was there: the kit's vocabulary stays 1.1 and no export is
removed. Each app keeps its own data (its looks, faces, slots, controls, routes and drawings); the kit
reads it the same way everywhere.

| Import | What |
|---|---|
| `@adminiumjs/skin-kit` | `holdOwnerTheme`, `SHAPE_RADII`, `allowedFace`, `sectionOrder` and `sectionsShown`, the shared prop types (`Picture`, `Image`, `Figure`, `Link`, `Rich`) and `richOf`, `checkTarget`, `screenKindOf`, `lockedFace` and `appFacesCss` |
| `@adminiumjs/skin-kit/boot` | `createSkinBoot`: the skin start-up |
| `@adminiumjs/skin-kit/react` | `makeSlot`, `ContractButton`, `useHostShown`, `usePageHead` (0.3.91), beside `SkinProvider` and `SkinSlot` |
| `@adminiumjs/skin-kit/preview` | the Look preview between the staff side and a shop tab it opened |
| `@adminiumjs/skin-kit/testing` | `contractConformance`, `rulesScreenProblems`, `contractButtonProblems`, `inlineTokenProblems` |
| `@adminiumjs/skin-kit/contract.css` | the contract button's look with no skin on |

```js
import { holdOwnerTheme, checkTarget } from '@adminiumjs/skin-kit';
import { createSkinBoot } from '@adminiumjs/skin-kit/boot';
import { makeSlot, ContractButton } from '@adminiumjs/skin-kit/react';
import '@adminiumjs/skin-kit/contract.css';

const { vars, common, held } = holdOwnerTheme(LOOKS[look], ownerRow, { faces: FACES });
const link = checkTarget(typed, { routes: ['shop', 'about', 'care'] });
export const skin = createSkinBoot(CONTRACT, { hosts, icon, free: ['home', 'shop', 'product'], href, follow });
```

### The owner's theme

`holdOwnerTheme(look, owner, options)` takes the owner's accent, second accent, page background and
surface (each a light value and an optional dark one), a heading face and a text face from the look's
own list, and the corners (`square`, `soft` or `round`, as `SHAPE_RADII`). It holds each colour so every
text colour reads at 4.5:1 and every control edge at 3:1 on every ground, in light and dark, and
returns the values to write per theme (`vars`), whatever the theme (`common`), and each colour as typed
and as shown (`held`: the Look screen's "Shown as"). A colour that is no hex, or a face off the look's
list (`allowedFace`), is ignored. Pass a worn skin package's grounds as `skin`. `accentSoft` is the
accent's share in its soft fill, a fraction per theme (`{ light: 0.1, dark: 0.2 }` is 10% and 20%,
the default); from 0.3.89 a value outside 0–1, a percent such as `10`, throws a `RangeError` instead of
driving the accent to black. Give the look's own `--accent-2` among its tokens, even where it is its
words' colour, so the held tokens carry the skin's own second accent.

From 0.3.91 the result also says, per theme, whether the accent in `accentPair` is the owner's (`moved`:
typed in that theme, or the look's own moved by their grounds). The pair carries both themes as soon as one
moves, so an app writes a theme's accent, and the names it works out from it (a darker `--accent-ink`), only
where `moved[theme]` is true; elsewhere it keeps the look's own. `SHAPE_RADII` also sets `--radius-block`
from 0.3.91 (below).

`applyTokens` stays as it was, for apps that call it, and is marked deprecated: it moves an owner's text
colours only and never holds a ground.

### The skin start-up

`createSkinBoot(contract, options)` loads the shop's skin within its budget or not at all, applies it,
drops it, asks again when the tab is shown again (at most every five minutes: a skin taken away drops at
once, a new one waits for the next screen), gives every slot the loaded skin through its `Provider`, and
draws a skin's links (`renderLink`). It needs React only. `options.free` lists the views a skin may
dress; `screenOf(view)` and `isRulesScreen(view)` read every other view the contract doesn't list as a
rules screen.

`hosts` names the app's own controls a skin may place, each a function that draws it. Where the app draws
nothing (the nav on a phone, the account button with accounts switched off), the function returns `HOST_OFF`,
never an empty element: the kit measures an empty element as a box that is hidden, and the slot falls back to
the app's own drawing. Only a host the contract marks `mayBeOff` may be handed as `HOST_OFF`; an off host then
counts for its slot's required group. From 0.3.91 `hosts` may also be a function that returns them
(`hosts: () => HOSTS`), read when a screen is drawn rather than when the module loads: an app whose nav host
names the skin's pages through this very `skin` object has no import cycle that breaks in one load order.

### A box's corner

`--radius-block` (0.3.91) is the corner of a box that is no control: a note, a summary row, a text box, a
picture strip. Draw those on `var(--radius-block)`, never on `--radius-control`: a skin or a shape whose
controls are pills (`999px`) would round every such box into an ellipse. A skin may set it (`0px`–`48px`, as
any radius token); where it doesn't, the kit writes `min(var(--radius-control), 14px)` with the skin's tokens,
and `SHAPE_RADII` gives each shape its own (`square` 2px, `soft` 10px, `round` 14px). Define the same
`--radius-block: min(var(--radius-control), 14px)` in the app's own tokens for the look it draws with no skin.

### A page's head

`usePageHead(page, siteName)` (0.3.91), beside `<PageView page={page} …>`, sets the tab's title (`Our story —
Birch Row`, the page's title alone with no name) and the document's `description` meta while the page is
drawn, and puts back what was there when it goes. Pass `null` while the page loads. Adminium also serves a live
Landing page's title, description and canonical address in the head of the page's own address in the shop, so a
link preview or a crawler that runs no script reads the same.

### Slots

`makeSlot({ className, words, useT, useDrawing })` gives the app its `Slot` component:
`<Slot id="home.hero" props={…} />`. Each slot gets its props and its own words in the shopper's
language, and is drawn by the worn skin, or by the app's own drawing when there is none or the skin's
fails. The app's wrapper (`className`) is `display: contents`; the kit's frame inside it must draw a
box, or the slot falls back.

The container the contract names (`container`, say `shop`) is the only one a skin's `@container`
rule may ask for its width. Declare it in the app, on an element that holds the slots
(`container: shop / inline-size`): a name no element declares makes every such rule match nothing,
and the skin's narrow layout never applies. Don't put it on an element that also holds the app's
fixed layers (toasts, sheets, a drawer, a cookie banner): a container is the box those layers are
placed in, so they would scroll with the page and be cut off by it. Put the fixed layers beside the
container, not inside it.

From kit 0.3.92 a prop's text (a name, an address, a phone number) is drawn isolated from the words
around it (`<bdi>`), so a Latin name or a number in an Arabic page reads as written. A value with no
letter at all, such as a phone number, runs left to right. Words the skin writes itself are drawn as
they are.

A skin's rules sit in a cascade layer, and an app's rule outside any layer wins over every layered
rule, however specific. So an app's element rule such as `a { color: var(--accent) }` also colours
the links inside a slot, over the skin's own colour (accent on an accent ground). Keep the app's
element rules off the slots (`:where(:not([data-kit-slot] *))`, or a class), or, where the skin
always colours its links, hand them back: `[data-kit-slot] a { color: revert-layer }`. The kit does
not do this for every app: a link the skin leaves alone would fall back to the browser's blue.

### An owner's link

`checkTarget(raw, { routes, tel })` is the one check for a link an owner typed. It gives back a route
the app allows (`routes` is a list or a test, and there is no "every route"), an `https:` address as the
browser writes it, a `mailto:` address with nothing after it (letters outside ASCII are kept), or a
`tel:` number when `tel: true`. Anything else is null, and the slot gets no link.

### The contract button

Draw every press that creates a payment duty as `<ContractButton>Order and pay</ContractButton>`,
outside every slot, with the total shown above it. Its words never carry a figure or a currency sign.
It carries the class `kit-contract`, drops any skin class passed in, and takes no `style`. Set its
colours with the app's own `--app-contract-bg`, `-fg`, `-edge`, `-ring` and `-radius` tokens, in the
app's own stylesheet. Import `@adminiumjs/skin-kit/contract.css` once for its look with no skin on.

From kit 0.3.87 it is never natively disabled, so a keyboard or screen-reader user never loses their
place:

- `busy` while a press runs: it keeps focus, says it is busy, and takes no second press. When the
  press fails, focus is still on it.
- `unavailable` while it can't be pressed yet (artwork missing, a field to fill): it stays in the tab
  order, is announced as unavailable, and neither a press nor Enter sends its form. `reasonId` names
  the app's own words that say why; they become its description while it is unavailable.
  `disabled` means the same.
- Draw both states with the `--app-contract-*` tokens on `.kit-contract[aria-disabled="true"]`.
- `icon` puts a small decorative picture before the words. Screen readers skip it, and the skin
  guard pins it with the rest of the button.

The skin guard pins the button only for a skin package. An app that wears a built-in look of its
own (its own themes, no package) and has button rules of its own (`.my-btn`) that reach the contract
button puts the same pinned rules under its own selector, in a sheet loaded after its own, from kit
0.3.92: `contractButtonCss(true, ':root[data-skin]')`, written into a `<style>` once.

### Rules screens in an app that styles inline

Declare the app's faces once in a stylesheet with `appFacesCss({ text, mono, heading })`: literal
family lists, never `var()`, never in a `style` attribute. An app drawing with inline styles uses
`lockedFace('mono')` (or `'text'`, `'heading'`) for its figures, totals and buttons on rules screens.
No skin token reaches these faces.

With a skin on, the kit also sets the app's text face on a rules screen's main content
(`[data-kit-rules-main]`) itself, from kit 0.3.87. An app usually sets its face once, on an outer
wrapper such as `body`, and that face was worked out in the skin's font, so text on the rules screen
that names no face of its own came out in the skin's font. An app's own rule on that element still
wins.

When a skin's legal links would not read, draw the app's own band: `useHostShown('legal')` is false.

### The Look preview

**Preview** on a Look screen opens the shop in a new tab with the owner's unsaved values. On the staff
side `createPreviewHost(shape, { shopOrigin, values, makeLive })` issues a one-time number for the tab's
address (`#look-preview=<number>`) and answers only that tab. On the shop side `startPreview(shape,
{ origins, onValues })` takes the values only from the page that opened it, only from the origins the
served config trusts, and only through the app's own checks for each column. Nothing is stored or sent
to a server; a shopper opening the same address sees the live shop.

### Tests every app runs

`contractConformance(contract, app)` fails when the contract and the app's own code disagree on slots,
controls, routes, words or icons, and when a view of the app's router is in none, or more than one, of
rules, bare and free. Three checks run over a drawn page: `rulesScreenProblems` (a slot inside a rules
screen's main content), `contractButtonProblems` (a contract button inside a slot, with a skin class, or
with the amount) and `inlineTokenProblems` (a kit token set in a `style` attribute).

`sameFace(a, b)` compares two `font-family` values as lists (from kit 0.3.92): browsers drop or keep
quotes their own way, so compare a computed face with the token that set it this way, not as strings.

An app whose tests have no DOM library takes the page checks from `@adminiumjs/skin-kit/testing/dom`,
which imports no Node module (from kit 0.3.92). Its one-file build, `testing/dom.iife.js`, goes into
a Playwright page as it is:

```ts
import { createRequire } from 'node:module';
const kitDom = createRequire(import.meta.url).resolve('@adminiumjs/skin-kit/testing/dom.iife.js');
await page.addScriptTag({ path: kitDom });
const problems = await page.evaluate(() => AdminiumSkinKitDom.contractButtonProblems(document.body));
```

## Moving a server

A full archive (`adminium archive create`) carries add-ons you uploaded, skins included, and a restore puts
them back after checking every file. An export doesn't carry them: upload them again.
