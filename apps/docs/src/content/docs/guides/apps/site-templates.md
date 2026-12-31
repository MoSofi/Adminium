---
title: Site templates
description: Make a site to start from — a site app as data that anyone can remix into an app of their own — check it, preview it and pack it, and what a template may and may not hold.
---

A **site app** is an app whose customer side is a **site**: a page document the server draws, not
screens of its own. A **site template** is such an app as data: its tables and staff pages, its
site, made-up sample rows and pictures. Someone **remixes** it, and it becomes a new app of their
own, under a key of their own, which they then change as they like.

Nothing in a template runs. It carries no code, no screens and no roles, and it reaches no one but
the remixer's staff, so a remix works on a server where an app's own code is off.

Sites, their canvas and templates are on from Adminium 0.3.96. A server started with
`ADMINIUM_EXPERIMENTAL_SITES=off` has none of them, and the `template preview` command refuses there.
Each command is described in [the CLI reference](/reference/cli/#template).

## The loop

1. **Start from a site app.** Make one in Adminium Designer, or remix a template into the project
   first: `adminium template new <app> --from <template>` (a catalog key, `key@x.y.z`, or a
   template file) remixes it into a new site app named `<app>`, once you say yes to what its site
   shows, takes in and sends.
2. **Make the folder.** `adminium template new <app>` copies the app into `templates/<app>/`: its
   manifest parts, its site's working copy and fonts, its sample rows and its pictures. It prints
   what it left out, and reviews the folder once. The key is `template-<app>` unless `--key` says
   otherwise, and the first version is `1.0.0`.
3. **Change the folder**, not the app: the folder is a copy, and a new `template new` takes the app
   as it is then.
4. **Check it** after each change: `adminium template check <name>`. It exits `2` when something
   must be fixed, and says where.
5. **Look at it**: `adminium template preview <name>` starts a throwaway Adminium on `127.0.0.1`
   with an empty SQLite database and sites on, installs the template's app with its site published,
   and loads its sample rows. Nothing of yours is changed. Run it again to see a change.
6. **Pack it**: `adminium template pack <name>` cleans the pictures, reviews the folder and packs it
   only when nothing must be fixed, into `<key>-<version>.tgz` with its fingerprint beside it.
   `--app` packs the site itself instead, published, for an Adminium that already runs: upload it in
   Studio, Apps. Several sites can stand in one Adminium this way.

A name in place of a folder is one under the project's `templates/`. `adminium template list` lists
those folders, what the Designer published as templates, and the catalog's templates.

## The folder

A template is an add-on package in the `template` category, MIT:

| Path | Holds |
|---|---|
| `manifest.json` | The template's own manifest: an add-on with a `template` block, its key starting `template-` |
| `app/` | The app's manifest as parts: `app.json`, `tables/`, `pages/`, `settings.json`, `option-lists.json`, `sample.json`, `access.json`, `add-ons.json`, `legal.json`, `points.json`, `automations.json`, `emails.json` |
| `site/` | `site.json`, the site's working copy, and `fonts/` with the faces its theme lists |
| `seeds/` | The sample rows a remix loads, and the pictures they add |
| `assets/pictures/` | `spots.json` (the picture spots), `CREDITS.json` (each picture's maker and licence) and the pictures |

A remix starts unpublished, so a template never carries the site's published copy
(`site/.published/`).

## The site document

`site/site.json` is a site as data (`v: 2`): its name, its default language and the others, its home
and not-found pages, a header and a footer, its pages (each with an address, a title, a
description and its sections), its theme, and its words.

- **A section is a tree of elements**: `stack`, `grid`, `disclosure`, `text` (a heading with its
  level, a paragraph, a list), `picture`, `button`, `link`, `icon`, `divider`, `spacer`, `quote`,
  `nav`; the data elements `rows`, `row`, `groups` and `board`, with `field` inside them; a `form`;
  and a `part` (opening hours, a price list, where we are, a booking request).
- **Every text is a word key**, its words under `words.<language>`. A language counts only when it
  has every word; one that misses words is not offered.
- A long word in a large heading may say where it breaks: put a soft hyphen (`\u00ad`) inside it, at least
  two letters from each end. It shows as a hyphen when the line needs it, and as nothing otherwise.
- **Every link is typed**, and every picture is a picture spot's id, never an address.
- **A link can be a logo.** `logo: { src, dark }` on a `link` draws a picture spot in place of its
  words, and `dark` (optional) where the page is dark. It stands two lines of the link's text size
  high, and the link's words stay its name for people who can't see it.
- **Every node has an `id`**, and may carry a `name`, a `motion` and a `style` with `tablet` and
  `phone` overrides, all from closed lists.
- **Photographs can carry a page.** A picture whose style says `layer: behind` fills its section or
  stack behind the words, and that section's `shade` darkens it so they stay readable. A section
  with `content: full` runs from edge to edge, `split` gives a grid two unequal columns, `ratio`
  shapes a picture (`photo`, `portrait`, `panorama`, or `fill` for the height of its row) and
  `focus` says which part of it stays in view.
- **A page can move.** `motion` says how a node comes in (`appear`: `fade`, `slide-up`, `scale-in`,
  `unveil`, `drop` for a thing that falls into its place, or `words` for a heading, word by word), what it does under the pointer (`hover`: `lift`,
  `tint`, `grow`, `zoom` for the pictures inside, `pull` for a thing that comes up from behind its
  neighbour), at rest (`idle`: `float`, `breathe`, `sway`, `spin`), as the pointer moves over the page
  (`pointer`: `far`, `near`, `tilt`) and as the page scrolls (`scroll`: `drift`, `grow`, `turn`,
  `aside`). `ticker` lets a stack's children run past in one line, and it stops under the pointer.
  Someone whose device asks for less motion sees none of it.
- **A picture can be a film.** Put the frames of a short film side by side in one picture, every frame of
  the shape the picture's `ratio` has, and say so with `film: { "columns": 6, "count": 30 }` (at most 12
  columns and 72 frames). The first frame stands until a motion called `play` runs it: under the pointer
  (`hover`), with the pointer from side to side (`pointer`), with the page (`scroll`) or by itself
  (`idle`). With `spill: true` each frame is twice as wide as the picture's place and lies over its
  neighbours, for a thing that is narrow from the side and wide from the front.
  A longer or larger film lies on several pictures: `sheets: ["turn-2", "turn-3"]` names the ones after
  the first (11 at most, 144 frames in all). Every sheet is the same size and holds the same number of
  frames; the last may hold fewer. The page glides from frame to frame, so 24 to 36 frames are enough
  for a small turn and about 60 for one that fills the window. A film with `height: screen`, or on the
  layer `behind`, is as tall as its section and keeps its `ratio`, over the edge of a narrow column.
- **A section can wait.** `scroll: hold` keeps a section in the window while about two and a half
  windows' height goes by. A film in it with `scroll: play` runs over that time, and a stack in it with
  `scroll: steps` shows its children, five at most, one after another in the same place. Where the
  browser can't, and for someone who asks for less motion, the parts stand one below the other.
  With `scroll: across` a stack in it lays its children side by side and moves them past sideways.
- **The header can stand elsewhere.** `place` on the header section puts it at the start or the end
  side of the window as a rail, or at the `bottom` as a bar. With `width: narrow` it lies over the
  page: a bar becomes a card in the lower corner, and a rail a thing of its own, with the words of
  the page starting beside it and the pictures running on behind it. `tablet` and `phone` can give
  it another place; a phone without one of its own never has the rail, its header stands at the
  top. Its menu has a `look`: a `line` of words, a `list` under one another, `keys` to
  press, or soft `pads` in the colour of its words.
- **A form has a look.** `boxes` is the plain one. `lines` are lines to write on, a `sentence` runs
  its labels on with the answers as the gaps, and `tiles` lays each choice out side by side.
- **A part can stay beside a longer one.** `sticky: true` on a stack or a picture keeps it in view
  while the part next to it goes by.
- **Something can stand before the words.** A picture with `layer: front` lies over its section or
  stack, and clicks go through it. A header section with `layer: front` lies over the first section
  of a page.
- **A photograph can turn over for Arabic.** Where the words of a section stand on the empty side of
  its photograph, give the picture `mirror: true`: in a language written from the right it is drawn
  the other way round, and the words stay readable. Leave it out for a picture with letters in it.
  There, give the section, stack or grid that holds the words `mirror: false` instead: its boxes keep
  their places, and only the words run from the right.
- **A figure stays whole.** A price, a time or a size that is a word of its own is never broken over
  two lines. Put a no-break space between a number and its unit.
- **The theme is tokens**: colours as `#rrggbb`, corners, shadows, density and text scale from
  closed lists, and faces from its own list. No value of it is CSS.

A data element reads through one of the app's `site` entries, and a form writes through one of its
`forms` entries (see [An app's public access](/guides/apps/public-access/)). An element that names
an entry the app doesn't have shows nothing, and the check says so.

## What a template may hold

It is an allow-list. The app's manifest may say who the app is (`kind`, `key`, `name`, `version`,
`publisher`, `license`, `description`, `categories`, `compatibility`, `icon`), its sidebar groups,
its tables, its staff pages, settings, option lists, sample rows, the add-ons it needs, its legal
texts' words and the mail its rules send staff. Beyond that:

- **`frontends`**: only "no screens of its own": its customer side is the site.
- **Public access**: only entries under `site` and `forms`, and no browser keys of its own.
- **Automations**: only steps that tell staff (`notification`), make or change a row
  (`record.create`, `record.update`) or mail staff.

Refused whole: roles (a remix gets the default roles), code and screens (hooks, actions, a build of
its own, built sides, modules, widgets, maps, links in the sidebar), other apps, and the
deployment's own parts (the instance, staff accounts, people, shipping, saved reports, record
classes, documents). So is every way to reach someone who is not staff: mail to a row's own
address, text messages, webhooks, add-on steps, documents and digests.

What it carries:

- **No key or secret**: nothing shaped like one, anywhere.
- **Sample addresses that reach no one**: e-mail addresses only on domains kept for examples
  (`example.com`, `example.org`, `example.net`, `.test`, `.example`), phone numbers only in ranges
  kept for fiction (such as `555-0100` to `555-0199` in North America, or Ofcom's drama numbers
  in the United Kingdom).
- **Pictures**: PNG, JPEG, WebP or GIF, each 5 MB or less and 16 MB in all; the whole package 20 MB
  or less. Each is credited in `CREDITS.json` under one of `cc0`, `pdm`, `by`, `by-sa`, `pexels`,
  `unsplash`, `pixabay`, `own` or `made`, with its maker's name where the licence asks for it.
  `own` is a picture you took or made yourself, without AI (a photo, a drawing, a render you
  made); a remix credits it to you, "From <template> by <you>", never to the person remixing.
  `made` is a picture made with AI: its credit names the service and the model, never a person.
  An HTML site's own pictures (`template`) are not one: their rights are unknown. Each picture says
  what it shows, or is marked decorative. Pack takes out what a camera wrote beside it.
- **Fonts**: OFL only, each with its `OFL.txt` beside it and a line in `site/fonts/SOURCES.txt`
  naming its upstream file, `<file> <https address>`. A font is named
  `<family>-<weight>[-italic].woff2`, as the theme lists it.
- **Words** that speak for the site, never for Adminium, with no invisible marks.

## The catalog

`template check --catalog` and `template pack --catalog` hold a template to the catalog's standard,
which is stricter, because a catalog template speaks for more than its author: each font is its
upstream file byte for byte, the pictures are already cleaned and every one is described, the words
are checked for marks and for Adminium's name, and the add-ons it requires are published by
Adminium. Each picture marked `own` waits on your word that you may share it under the template's
licence: confirm it in the Designer, or pass `--confirm-own`. A catalog template is reviewed by
Adminium before it is listed.

Only Adminium publishes as Adminium: `template new --author Adminium` gives the template Adminium's
own publisher, as the catalog's packages carry it, and any other name that reads as Adminium's is
refused, by `template new` and by the check alike.

The Docker image and the desktop app can carry Adminium's launch templates (no release carries any
yet). While the templates list on adminium.dev can't be read (network features off, or the site out
of reach), the ones carried are listed and remixed in its place, each checked against the fingerprint built into the server; one that the
last list read withdrew is not offered. With the online list switched off in Admin, none is shown.

A template file works without the catalog, where sites are on: `adminium new --from <file>` makes a
project from it,
and `adminium template new <app> --from <file>` remixes it into a project that already exists.
Each remix reviews the file again, whatever it says of itself.

## A remix

A remix is a copy, written once: a new app of the remixer's, publisher `local`, which never takes an
update (a later version of the template is another template to remix). It keeps one credit,
[`remix`](/reference/manifest/#remix) in its manifest. Every node and word of its site is marked as
the template's until the remixer changes it, and its site starts unpublished.
