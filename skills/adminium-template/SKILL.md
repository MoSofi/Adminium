---
name: adminium-template
description: Make a site template for Adminium — a site app as data (tables, staff pages, its site, made-up sample rows and pictures) that anyone remixes into an app of their own — check it, preview it and pack it. Use when someone wants to share a site as a template, turn a site app into one, start a template from another, or get one ready for the catalog. Sites are still being built and need ADMINIUM_EXPERIMENTAL_SITES=on.
license: AGPL-3.0-only
---

# A site template

A template is **data**, never code: a site app's manifest parts, its site (`site/site.json`, a
page document the server draws), sample rows and pictures, beside the template's own
`manifest.json` (an add-on in the `template` category, MIT). Someone **remixes** it: it becomes a
new app of theirs, which never takes an update. Read `references/guides/site-templates--*.md`
before making one. The verbs are in `commands.md`.

Sites are on from Adminium 0.3.96. A server or a shell that sets `ADMINIUM_EXPERIMENTAL_SITES=off`
has none: `template preview` and `new --from` refuse there. Say so to the person.

## The loop

1. Start from a **site app** of the project: one made in Adminium Designer, or a remix of another
   template (**new** `<app> --from <template>`, after the person says yes to what its site shows,
   takes in and sends; never say yes for them without asking).
2. **new** `<app>` copies it into `templates/<app>/` and reviews it once. Read what it left out.
3. Change the **folder**, not the app: it is a copy. A new **new** takes the app as it is then.
4. **check** after each change. Exit `2` means something must be fixed: fix every `✗` line.
5. **preview** starts a throwaway Adminium with the template installed and its sample rows loaded.
   Give the person the address it prints.
6. **pack** when **check** passes.

## The rules a template can't bend

- Only the app's parts, its site, sample rows and pictures. No code, screens, hooks, actions,
  roles, other apps, staff accounts or people. Its customer side is the site, never screens.
- Public access only under the `site` and `forms` entries, no browser keys. Each data element of
  the site reads through a `site` entry, each form writes through a `forms` entry.
- Rules only tell staff, make or change a row, or mail staff. Never mail a row's own address,
  send texts, call webhooks or run add-on steps.
- No key or secret. Sample e-mail addresses only on `example.com`, `.org`, `.net`, `.test` or
  `.example`; phone numbers only in ranges kept for fiction (`555-0100` to `555-0199`).
- Every text of the site is a word key with a word in each language it offers; every picture is a
  picture spot, never an address.
- Pictures are PNG, JPEG, WebP or GIF, each credited in `assets/pictures/CREDITS.json` under a
  licence a template takes (never `template`, an HTML site's own pictures), each with alt text or
  marked decorative. Fonts are OFL, with `OFL.txt` and a `SOURCES.txt` line beside them.
- Never real data: no customer, address or price of a real business. Make up the sample rows.

## For the catalog

**check** `--catalog` holds it to the catalog's standard (fonts byte for byte their upstream files,
pictures cleaned and described, words checked, add-ons published by Adminium); **pack** `--catalog`
packs it for submission. Templates are not taken by the catalog yet: say so, and give the person the
file. Where sites are on, `adminium new --from <file>` makes a project from it.
