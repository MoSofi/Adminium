<!-- produced from apps/docs/src/content/docs/guides/apps/building-a-side.md § A staff side — The copy's Landing pages; do not edit -->

# Building an app's screens: A staff side — The copy's Landing pages

### The copy's Landing pages

From Adminium 0.3.91 a staff screen can list the Landing pages of its own copy of the app, in every
state, and open one in the Landing pages editor: a Skin pane that shows the drafts beside the live
pages, say. The customer side's `_pages/` list stays live pages only.

```ts
const { addOns, pages } = await staff.landingPages();
// pages: [{ addOn: 'pages', key: '12', title: 'Spring open day', address: 'spring', state: 'draft',
//           language: 'en-GB', updatedAt: 1764930000000, publishedAt: null,
//           href: '/add-ons/pages/pages/page/12' }, …]
```

`staff.landingPages()` asks `GET /api/v1/apps/<key>/landing-pages`, sending the `installId` from
`surface-config.json` as `X-Adminium-Install` (a screen built without the module sends it itself).
It answers `{ "data": { "installId", "addOns", "pages" } }`:

- `addOns`: each Landing pages add-on attached to this copy and switched on for it, on the copy's
  database: its `key`, its `address` in the dashboard (the key, `<key>~<slug>` for a later copy of
  the add-on), its `name`, and `href`, the editor's list of pages.
- `pages`: every page of those add-ons, at most 500 each: the `addOn`, the page's `key`, `title`
  (the name staff gave it), `address` (its slug, as `/x/pages/<address>` and the customer side's
  `_pages/<address>` name it; `null` while it has none), `state` (`draft`, `live` or `off`),
  `language`, `updatedAt` and `publishedAt` (milliseconds since the epoch, `null` when never
  published), and `href`, the editor on that page. Never a page's content.

Anybody who may open this copy's staff screens (`app:@:staff`) reads it, screens-only roles
included; anybody else gets `403`. The pages are read by Adminium itself, so a role that cannot
read the pages table still sees their names and states, but not past a limit: a reader held to some
rows of the pages table, or a pages table kept private or read-logged, is told of none of its pages.
A page is `live` here even when the customer side may not show it yet (no privacy notice, an add-on
not vouched for): the customer side's own list says what is shown.

**Opening the editor.** The dashboard serves an add-on's page at `/add-ons/<add-on address>/<page ref>`
and hands everything after that to the page; the Landing pages editor opens its list at
`/add-ons/pages/pages` and one page at `/add-ons/pages/pages/page/<key>`. Use the `href` the answer
gives rather than writing these: it is `null` for a reader who could not open the editor (a
screens-only role, which never opens the dashboard, or one that cannot read the pages or open the
add-on's page), so show no link then. It is a path on Adminium's own address. Inside the dashboard
the side is drawn in a frame of the same address, so open it in the whole window:

```tsx
{page.href !== null && <a href={page.href} target="_top">Edit in Landing pages</a>}
```

On an older server the route is not there and `landingPages()` throws: catch it and show no list.
