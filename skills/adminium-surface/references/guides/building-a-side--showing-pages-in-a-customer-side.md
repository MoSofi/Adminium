<!-- produced from apps/docs/src/content/docs/guides/apps/building-a-side.md § Showing pages in a customer side; do not edit -->

# Building an app's screens: Showing pages in a customer side

A customer side can show the live Landing pages of the install it belongs to, inside its own header and footer.
Its `surface-config.json` says where to read them, only while a Landing pages add-on is attached to this copy of
the app, switched on, on its database:

```json
"pages": { "base": "/apps/maker/customer/_pages/", "list": "/apps/maker/customer/_pages/index.json" }
```

- `GET {list}` answers `{ "pages": [{ "address", "title", "language" }] }`, by address: what a nav or footer
  link may name.
- `GET {base}<address>` answers one page exactly as the skin kit's renderer takes it:
  `{ "v": 1, "title", "description", "language", "picture"?, "blocks" }`. Each picture's `file` is its
  address under `base`; a button to another page names that page's address (`{ "kind": "page", "key":
  "visiting" }`); there is no Form block and no button to one, nor a button to a page that isn't live. A
  draft, a page switched off, another database's page or an address nobody has answers one same `404`.
- Both are `no-store`: read the list again when the tab is shown again, and the page when it is opened.
- **Only on a surface open to everyone** (from Adminium 0.3.91). The config is read before the visitor signs
  in, so on a surface for signed-in or invited customers (`audience` `signed-in` or `group`), or one switched
  off, it names no `pages`, and that surface's `_pages/` folder answers its one same `404` to everyone, a
  signed-in member too: the folder is read without the customer's session (a picture cannot send one), so it
  cannot tell a member from a stranger. A members' shop shows no Landing pages; the open surface of the same
  install shows them as before. Servers before 0.3.91 named `pages` on every surface.

No `pages` entry (an older server, no pages add-on, a surface that keeps visitors out): show no pages. Pass the page to the skin kit's renderer as
it is read. It checks it again and draws every text as text, links only through your router (another page as
the route id `page:<address>`), and pictures only from their addresses; its language gives `lang` and the
direction:

```tsx
import { PageView } from '@adminiumjs/skin-kit/react';
import '@adminiumjs/skin-kit/page.css';

<PageView
  page={await (await fetch(`${config.pages.base}${address}`, { credentials: 'same-origin' })).json()}
  kind="served"
  renderLink={({ to, external, className, children }) => (external ? <a href={to} className={className} rel="noopener noreferrer">{children}</a> : <ShopLink route={to} className={className}>{children}</ShopLink>)}
  renderIcon={(name, className) => <Icon name={name} className={className} />}
  fallback={<NotAvailable />}
/>
```

A side whose skin contract says `"pages": { "prefix": "/p/" }` (kit 1.1) shows pages at that prefix, and a
skin's own pages there too: `SkinPage` draws one inside a `SkinProvider`, and `skinPages(runtime)` lists them
for the nav. When both have an address, show the Landing page. The page view is a free screen: never list it
among the contract's rules screens.

From Adminium 0.3.91 the server also sends such a page's own head, for a crawler or a link preview that runs no
script. When the path under the prefix (`/apps/maker/customer/p/our-story`, a later copy's
`/apps/maker/kiln/customer/p/our-story`, or `/p/our-story` on a domain mapped to the shop) names a live Landing
page of that copy, on a surface open to everyone, your `index.html` is sent (`no-store`) with:

- `<title>`: the page's title, a dash, then the site's name (the name the owner gave the app in Studio, else
  your build's own `<title>`): `Our story — Birch Row`; the page's title alone when there is no name. The skin
  kit's `usePageHead` sets the same words when the page is drawn.
- `<meta name="description">`, `og:title` and `og:description`: the page's own; your build's description is
  taken out.
- `<link rel="canonical">` and `og:url`: the page's address under the pages door (`https://<host>/x/pages/our-story`,
  on the pages domain or the server's public address), only while that door serves this very page.

Every value is escaped. A draft, a page switched off, an address with no live page, a surface that keeps
visitors out, the side's other paths and a build whose contract names no `pages.prefix` get the file as it
is. Keep a `<title>` in your build's `<head>`: it is the site's name here.

### The site page format

From Adminium 0.3.96, a server with sites switched on serves Landing pages in the site page format, and
only to a side that asks for it. A side not yet moved gets no `pages` entry and the one same `404`, so it
shows no Landing pages (its skin's own pages still show) until it is rebuilt:

- read the config as `surface-config.json?pages=2`: its `pages` entry names the list as
  `…/_pages/index.json?v=2`;
- read each page as `{base}<address>?v=2`: it answers a site document (`"v": 2`) in its served profile,
  read by `@adminiumjs/skin-kit` 1.3 (`readShopPage`, or `PageView` as above, which take both formats). Its
  pictures' addresses and its links to other pages are filled in as before; no form is left in it;
- say `"pages": { "prefix": "/p/", "format": 2 }` in the skin contract (kit `1.3`) to have the server send
  the page's own head on such a server; a contract without `format: 2` gets the file as it is there.

The list and the pictures answer as before. On a server without sites the `?pages=2` and `?v=2` are read
as nothing new, and version 1 pages answer as above, so one build shows pages on both.
