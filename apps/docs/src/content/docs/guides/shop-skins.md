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

It carries **no script and no input field**, and no SVG. It can't reach checkout, the basket or a shopper's
session: on the screens where money or personal data is handled only its header, announcement and footer
draw, and prices, totals and the order button always use the app's own faces. The legal links under the
footer are the app's and can't be moved or hidden. A whole package is at most 20 MB.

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

## Checking a skin before you upload it

The checks are the MIT package `@adminiumjs/skin-kit`. Its `checkSkin(contract, skinJson, files)` says what
the server will say, and `checkSkinCss` runs the CSS filter in a real browser (Playwright) and lists every rule
it leaves out. The app's contract is the `skin-contract.json` beside its customer side's `index.html`.

## Moving a server

A full archive (`adminium archive create`) carries add-ons you uploaded, skins included, and a restore puts
them back after checking every file. An export doesn't carry them: upload them again.
