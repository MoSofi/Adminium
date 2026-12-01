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

No `pages` entry (an older server, no pages add-on): show no pages. Pass the page to the skin kit's renderer as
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
