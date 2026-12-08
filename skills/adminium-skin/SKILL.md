---
name: adminium-skin
description: Make a shop's own skin for an Adminium app — its colours, faces, words and the layout of its header, home sections, cards and footer — as a folder of data, check it, preview it on the released app and pack it to upload or submit to the Skins catalog. Use when someone wants a new look for an Adminium shop (Maker Shop, Online Shop, Hotel, Bookings…), a copy of a skin changed, or a skin for the catalog. List the skins that already fit first.
license: AGPL-3.0-only
---

# A shop's own skin

A skin is **data**, never code: `skin.json` (tokens for light and dark, up to 8 OFL faces,
words per language, and each slot the app opens drawn in a fixed set of blocks), a CSS file
per slot, the fonts with their OFL texts, `AUTHORS.txt` and `SOURCES.txt`. It is written
against one app's **skin contract**: the slots, the props each slot is given, the app's own
controls a skin may place (hosts) and the routes it may link to. Read
`references/guides/shop-skins--*.md` before writing one, and the app's own contract in
`references/contracts/contract--<app key>.md` (its slots, props, hosts, routes and built-in
looks, as released). The verbs are in `commands.md`.

## Suggest before you make

A new skin costs time and tokens. **First run list** for the app and show the person what
already fits: a catalog skin that fits can be installed as it is; one that is close is a
better start than a blank (**new** `--from <key>`). Only make a new one when nothing is close,
or when they ask for one.

## The loop

1. **new** `<app>` writes a folder that already passes the checks: a neutral palette, no slot
   drawn (the app draws each slot in the skin's colours until you redraw it).
2. Change the tokens first (they change the whole shop), then redraw the slots that matter.
3. **check** after each change; **check** `--fix` makes the repairs that need no judgement.
4. **preview** shows the released app, with its sample data, wearing the folder; reload after
   each save. **preview** `--review` runs the drawn checks (every word shown and readable, the
   app's controls never covered) and `--shots <dir>` takes phone and desktop shots.
5. **pack** for the person's own shop; **pack** `--catalog` to submit it.

## The rules a skin can't bend

- Every colour is `#rrggbb` in both themes, and the pairs the kit and the app name read at 4.5:1.
- CSS reaches only the skin's own classes inside its slot: no `url()`, `@import`, `@font-face`,
  fixed position, literal colours or custom properties. Patterns are token-only gradients
  (`linear-`/`radial-gradient` of `var(--…)` and `color-mix()` of tokens, kit 1.2).
- Hosts (search, basket, menu, language…) are placed, never restyled, never under `each` or
  `when`, never covered. On rules screens (checkout, basket, account) only header,
  announcement and footer draw. Prices and the contract button keep the app's faces.
- Faces are OFL fonts carried in the package, never a face the app owns. Each font stack ends
  with a generic family (`sans-serif`, `serif`, `monospace`, `system-ui` or a `ui-` one; not
  `cursive`). List each file in `SOURCES.txt` as `<file> <https address>`: the upstream file
  itself, or a file inside an npm tarball as `<tarball url>#package/files/<name>.woff2` (the
  form `skin new` and the Designer write). A `#` at the start of a line or after a space is a
  comment.
- Each use of a reusable slot (a product card) is drawn in a frame of its own, so a rule can't
  tell one card from the next.
- A language counts only when it has every word; no empty words.

## For the catalog

`check --catalog` holds it to the catalog: **no pictures and no pages** (a slot may still show the
shop's own pictures through its props), each font the upstream file `SOURCES.txt` names, 600 KB
of fonts in all, words that fit any shop (no addresses, phone numbers, prices or promises). Then
**pack** `--catalog` and submit the file at https://adminium.dev/skins/submit/, or open a pull
request on `Adminiumjs/skins` with the folder under `skins/<app>/<name>/` (no `manifest.json`).
