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
`forms` entries (see [An app's public access](https://docs.adminium.dev/guides/apps/public-access/)). An element that names
an entry the app doesn't have shows nothing, and the check says so.
