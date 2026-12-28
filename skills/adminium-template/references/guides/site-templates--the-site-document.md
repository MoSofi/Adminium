<!-- produced from apps/docs/src/content/docs/guides/apps/site-templates.md § The site document; do not edit -->

# Site templates: The site document

`site/site.json` is a site as data (`v: 2`): its name, its default language and the others, its home
and not-found pages, a header and a footer, its pages (each with an address, a title, a
description and its sections), its theme, and its words.

- **A section is a tree of elements**: `stack`, `grid`, `disclosure`, `text` (a heading with its
  level, a paragraph, a list), `picture`, `button`, `link`, `icon`, `divider`, `spacer`, `quote`,
  `nav`; the data elements `rows`, `row`, `groups` and `board`, with `field` inside them; a `form`;
  and a `part` (opening hours, a price list, where we are, a booking request).
- **Every text is a word key**, its words under `words.<language>`. A language counts only when it
  has every word; one that misses words is not offered.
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
- **The theme is tokens**: colours as `#rrggbb`, corners, shadows, density and text scale from
  closed lists, and faces from its own list. No value of it is CSS.

A data element reads through one of the app's `site` entries, and a form writes through one of its
`forms` entries (see [An app's public access](https://docs.adminium.dev/guides/apps/public-access/)). An element that names
an entry the app doesn't have shows nothing, and the check says so.
