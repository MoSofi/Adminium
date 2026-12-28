# @adminiumjs/site

A site as data, the format Adminium's site apps, templates, Landing pages and in-shop pages share. MIT, like the
engine and the skin kit, which both read this one format. Pure: no I/O and no dependencies; the renderer is its own entry,
so a reader of the format never loads React.

| Import | What |
|---|---|
| `@adminiumjs/site` | the document (`v: 2`) and its four profiles, the parser, the theme by tokens, the style keys, the code parts' settings, walks over a document |
| `@adminiumjs/site/render` | `SiteView`: a page drawn with React (an optional peer), its slots, the theme as a stylesheet, the map link |
| `@adminiumjs/site/v1` | the version 1 page checker, for pages stored before the site format |
| `@adminiumjs/site/site.css` | the base look `SiteView` draws with |

## The document

```
{ v: 2, rev, name, defaultLanguage, languages, home, notFound?, header?, footer?, icon?, logo?,
  pages: [{ id, address, title, description, picture?, language?, hideHeader?, hideFooter?, sections }],
  theme, words: { <language>: { <key>: word } }, templateWords? }
```

A section is a tree of elements: `stack`, `grid`, `disclosure`, `text` (heading with its level, paragraph, list),
`picture`, `button`, `link`, `icon`, `divider`, `spacer`, `quote`, `nav`, the data elements `rows`, `row`, `groups`,
`board` with `field` inside them, a `form`, and a `part` (opening hours, a price list, where we are, a booking
request). Every text is a word key; every link is typed; every picture is a reference, never an address a stranger
typed. Every node has an `id` and may carry a `name`, `ai: true`, `origin: "template"`, a `motion` and a `style` with
`tablet` and `phone` overrides, all from closed lists.

## Profiles

| Profile | Holds |
|---|---|
| `site` | a whole site: many pages and languages, a theme, header and footer, data, forms through the app's `forms` entries, parts |
| `landing` | one Pages add-on page: one language, no theme or data, the forms add-on's forms, file ids |
| `served` | one page an app draws in its shop from `_pages/`: pictures and page links as addresses, no form, no marks |
| `skin` | one page a skin carries: package files, route links |

A word whose key starts with `rows.` says a text one of the app's rows holds (a dish, a section, a form's choice): it is found by its text in the default language, and drawn in the reader's. A row with no such word is drawn as it was written.

`parseSite(json, { profile, mode })` returns the document or every problem with its place. `write` (the default)
refuses anything unknown; `read` lists an unknown element kind, part, key or style value and keeps it, so a newer
engine's document is drawn without what this version doesn't know and saved with it.
