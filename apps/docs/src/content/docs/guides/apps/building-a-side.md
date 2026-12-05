---
title: Building an app's screens
description: Write the staff and customer screens of an app in your project — the folder, what a side is given, reading and writing as staff, the public API as a customer, the venue's clock and money, and what a screen served by Adminium may not load.
---

An app can bring screens of its own beside its dashboard pages: a **staff side** for your team and
a **customer side** for the public. Each is a small React app in the app's folder, built by
[`adminium app build`](/reference/cli/#app-build) and served by Adminium at
`/apps/<key>/staff/` and `/apps/<key>/customer/`. This page is about writing them.
[An app in your project](/projects/apps/) covers the folder, the manifest and the commands.

## The folder

```
apps/repairs/
├── manifest/app.json           "frontends": [{ "side": "staff", "kind": "spa" }, …]
├── staff/
│   ├── src/main.tsx            where the side starts
│   ├── src/App.tsx             your screens
│   ├── src/theme.css           the look: colours, type, corners (imported from main.tsx)
│   ├── src/app.css             the parts a screen is made of, drawn from theme.css
│   ├── nav.json                its screens, for the dashboard's sidebar (optional)
│   └── public/                 files served as they are (optional)
└── customer/
    └── src/main.tsx
```

`main.tsx` mounts the app on the page's `root` element:

```tsx
import { createRoot } from 'react-dom/client';

import { App } from './App';
import './theme.css';
import './app.css';

createRoot(document.getElementById('root')!).render(<App />);
```

Everything `main.tsx` imports is bundled: your components, CSS, and images and fonts imported by
address (`import logo from './logo.svg'`). The page itself is written by the build. There is no
`index.html` to edit.

## The look

The starter's screens come with a look, so a first build is something to show. It is two files on
each side:

- **`src/theme.css`** holds the look as values: the page and card colours, the text and muted
  text, one accent, the corner radius, the shadow, and the typefaces for text and for headings, in
  a light and a dark set. Change the look here, in one place.
- **`src/app.css`** holds the parts, drawn from those values. Use their class names instead of
  writing styles of your own for what a part already does:

| For | Classes |
|---|---|
| The page | `page` (`narrow` for one column), `site-header` with `brand` and `brand-mark`, `hero` with `eyebrow` and `lead`, `section` with `section-head`, `layout` (a wide column and an `aside` that stays in view), `site-footer` |
| What is on offer | a `grid` of `card`s, each with `card-media`, `card-title`, `card-row` and `price`; `stepper` for a quantity; `summary` with a `total` line |
| Forms | `form` of `field`s (a label, the input, an optional `hint`); `btn btn-primary` for the one main action, `btn` and `btn btn-quiet` for the rest; `btn-small`, `btn-block` |
| What the page says back | `notice ok`, `notice error`, `empty`, `badge` with `accent`, `good`, `warn` or `bad` |
| For staff | `toolbar`, a `list` of `list-row`s, a `board` of `column`s; `row`, `muted`, `small` |

A new side starts in the direction **clean**. There are four: `clean`, `warm`, `bold` and `calm`.
Adminium Designer asks which one when it first adds a side (unless the request already said how it
should look), keeps the answer in the app's `look.json`, and its **Change the look** writes
`theme.css` again in another direction. By hand, edit the values in `theme.css`.

Only the typefaces a device already has are used: a served screen may load no font from another
host (see [below](#what-a-served-screen-may-not-load)).

The header shows the app's name. `APP_NAME` from `@adminiumjs/adminium/side` is the name in the
app's manifest when the side was built, so renaming the app renames the header at the next build;
the config's `appName` is the operator's own name for the app, when they set one:

```tsx
import { APP_NAME } from '@adminiumjs/adminium/side';

const name = config.appName ?? APP_NAME;
```

## The two sides are not alike

| | Staff side | Customer side |
|---|---|---|
| Who uses it | Someone signed in to Adminium | Anyone |
| How it reaches data | The data API, with that person's own session | The [public API](/guides/public-api/endpoints-and-keys/), with a browser key Adminium serves |
| What it may reach | What the person's roles allow | Only what the manifest's `publicAccess` grants |
| Key in the code | None | None: it is served, never written into the bundle |

Both import their plumbing from `@adminiumjs/adminium/side`. The build supplies that module from
the Adminium doing the building.

## A staff side

```tsx
import { useEffect, useState } from 'react';
import { useStaff, type Row, type StaffSession } from '@adminiumjs/adminium/side';

export function App() {
  const loaded = useStaff();
  if (loaded.state === 'loading') return <p>Loading…</p>;
  if (loaded.state === 'error') return <p>{loaded.message}</p>;
  return <Jobs staff={loaded.value} />;
}

function Jobs({ staff }: { staff: StaffSession }) {
  const [rows, setRows] = useState<Row[]>([]);
  useEffect(() => {
    void staff.list('jobs', { order: 'id.desc' }).then((listed) => setRows(listed.rows));
  }, [staff]);
  return <ul>{rows.map((row) => <li key={String(row.id)}>{String(row.title)}</li>)}</ul>;
}
```

The session `useStaff()` gives:

| | |
|---|---|
| `list(table, options?)` | Rows and the total. `options`: `limit` (at most 200, default 50), `offset`, `order` (`"created_at.desc"`), `q` (a search), `where` (a filter, as the data API takes it) |
| `get(table, id)` | One row |
| `create(table, values)` | Adds a row and returns it |
| `update(table, id, values)` | Changes a row and returns it |
| `remove(table, id)` | Deletes a row |
| `rules()` | The rules the app ships, each with whether it is switched on: see [below](#whether-a-rule-is-switched-on) |
| `can(table, action)` | Whether the signed-in person may `read`, `create`, `update` or `delete` there. Use it to leave out a button whose write would be refused |
| `user` | `{ id, name, email }` of the person signed in |
| `locale`, `dir`, `theme` | The person's language in Adminium as a BCP 47 tag (`de-DE`), its direction (`ltr` or `rtl`), and their look (`system`, `light` or `dark`). Each is the server's when they chose none. See [below](#the-persons-language-and-look) |
| `savePrefs({ locale?, theme? })` | Saves the person's own language or look, and answers `{ locale, dir, theme }` now in force |
| `settings` | The app's settings values |
| `timezone`, `timezoneIsFallback`, `currency` | The venue's, see below |
| `tables` | The real name of each table in the database |

`table` is the short name: the `ref` in `manifest/tables/<ref>.json`. Adminium names the real table
`<key>_<ref>` when the app is `prefixed`, and the session maps one to the other.

A refused write throws an error whose `message` is the server's own sentence and whose `code` is
its error code. On a staff screen, show the message: it names the column and says what is wrong.

A column that holds personal data (a name, a phone, an email) reads as empty to a person whose
role lacks `read_pii` on that table. A screen that shows customers' details needs a role that
grants it; see [Add a role](/guides/apps/manifest-by-task/#add-a-role).

`adminium app build` bundles the code and does not type-check it. To type-check a side, add
`typescript` to the project and a `tsconfig.json` that includes `apps/`.

A staff screen can also draw one of Adminium's own larger parts, such as the text box in which
people are mentioned, without bundling it: see
[Adminium's own parts on an app's screen](/guides/apps/kit-parts/).

The person must hold a role that may open the app's staff screens (`app:@:staff` in the app's
`roles.json`), and their grants on the app's tables decide what the reads and writes above may do.
See [App roles and staff access](/guides/apps/roles-and-staff-access/).

### The person's language and look

The session carries what the person chose in Adminium, so a staff side opened on its own (a till on a
tablet, not inside the dashboard) can speak and look as the rest of Adminium does to them:

```ts
document.documentElement.lang = staff.locale; // 'de-DE'
document.documentElement.dir = staff.dir; // 'ltr' or 'rtl'
const dark = staff.theme === 'dark' || (staff.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
document.documentElement.classList.toggle('dark', dark);
```

`theme` is `system` when the person follows their device. The same three are in `surface-config.json`
as `locale`, `dir` and `theme`, for a screen built without this module.

A screen may offer a switch. `savePrefs` saves the person's own choice, as the dashboard's settings
do, and answers what is now in force; the session's `locale`, `dir` and `theme` follow:

```ts
const now = await staff.savePrefs({ theme: 'dark' }); // { locale: 'de-DE', dir: 'ltr', theme: 'dark' }
await staff.savePrefs({ locale: 'fr-FR' });
await staff.savePrefs({ locale: null, theme: null }); // back to the workspace's
```

`locale` must be a language this Adminium has. Draw the screen again from the answer: nothing else is
told, and the dashboard picks the change up the next time it loads. Someone who opens only an app's
screens may save their own preferences too. Without this module, it is `PATCH /api/v1/me/prefs` with
`{ "locale": "fr_FR", "theme": "dark" }` (a locale as Adminium writes it, with `_`), the
`csrfToken` from `surface-config.json` as `X-Adminium-CSRF`, and the cookie.

### Whether a rule is switched on

An app may ship rules that start switched off, and a screen that depends on one should say so.
Switching a rule belongs to whoever manages rules in Adminium, which no role of an app does, but
anybody who may open the app's staff screens can read the switches:

```ts
const rules = await staff.rules();
// [{ key: 'nudge-stale', name: 'A deal sits too long: tell its manager', on: false }, …]
```

`staff.rules()` asks `GET /api/v1/apps/<key>/rules`, which a screen built without this module can
ask itself, sending the `installId` from `surface-config.json` as `X-Adminium-Install` (the module
does).

Each entry is one rule the installed app ships: its `key` from the manifest, its `name` in the
reader's language, and whether it is `on` now. Nothing else of a rule is answered: not what
starts it, its steps, who it tells, or its runs. A rule somebody made by hand is not listed (also
one on the app's own tables), nor is another app's or an add-on's, a rule of a
[part](/guides/apps/parts/) that is switched off, or a rule of a later version that is not
installed. Somebody without `app:@:staff` on the app gets `403`.

The answer is the state when it is asked. Ask when the screen opens: a switch flipped since shows
at the next ask, without a reload. Name who to ask in the screen's own words; the answer names
nobody.

### Its place in the dashboard

`nav.json` lists the screens the staff side offers the dashboard's sidebar:

```json
[
  { "id": "jobs", "path": "", "label": "Jobs", "icon": "wrench" },
  { "id": "done", "path": "done", "label": "Done" }
]
```

`path` is the address of that screen inside the side, without its first slash: `""` is the first
page, `"done"` is the page at `/done`. It is added to wherever the side is opened, so it never
starts with `/`. `icon` is a [Lucide](https://lucide.dev) icon name. Each entry needs a page at
its address: see [Pages and their addresses](#pages-and-their-addresses).

A screen only some roles use names the right it needs in `requires`, as a manifest role grants it:
one of the app's own table rights (`"table:@settings:update"`) or `"app:@:staff"`. From Adminium
0.3.89 the sidebar, the search and the app's own entry offer that row only to someone who holds the
right on that install. The screen still opens by its address, so it says what it needs to anyone
else. An older server ignores `requires` and offers the row to everybody who may open the staff side.

```json
[
  { "id": "jobs", "path": "", "label": "Jobs", "icon": "wrench" },
  { "id": "look", "path": "look", "label": "Look", "icon": "palette", "requires": "table:@settings:update" }
]
```

The app's section of the sidebar is the manifest's to shape too. A generated page that the staff
side replaces can be [kept off the sidebar](/reference/manifest/#a-page-kept-off-the-sidebar)
(`"offRail": true` in its `nav`): it still opens by its address and is still found by search, for
whoever may view it. An entry that is not a page ([`navLinks`](/reference/manifest/#navlinks))
opens a screen of the staff side, or the dashboard's Automations or Emails showing only what the
app brought, or the app's own settings. And a table's records can open on the staff side wherever
Adminium links to one, a notice, its email, a search hit: see
[Where a record opens](/reference/manifest/#where-a-record-opens).

## A customer side

A customer side reaches the public API, and there only what the app's `access.json` grants. Write
`access.json` first, run `adminium app check` to read back what it grants, then write the screen.

```tsx
import { useMemo } from 'react';
import { createPublicClient } from '@adminiumjs/public-client';
import { useCustomer, type CustomerConfig } from '@adminiumjs/adminium/side';

export function App() {
  const loaded = useCustomer();
  if (loaded.state === 'loading') return <p>Loading…</p>;
  if (loaded.state === 'error') return <p>{loaded.message}</p>;
  return <Menu config={loaded.value} />;
}

function Menu({ config }: { config: CustomerConfig }) {
  const client = useMemo(() => createPublicClient(config), [config]);
  const items = config.tables['items'] ?? 'items';
  // client.list(items, { limit: 50 })                     → { data: rows }, in key order
  // client.create(requests, { message })                  → the new row, as far as `select` shows it
  return null;
}
```

`config.tables` maps each table's short name to the name its public endpoint goes by on this
install. It is the customer config's (`useCustomer()`'s `loaded.value`), not the client's:
`client.config()` answers other things and has no `tables`. The client also signs guests in, opens a guest's own rows, reads free and full times, and
more; see [An app's public access](/guides/apps/public-access/) and
[A person and their own rows](/guides/apps/identity-and-own-links/).

Until someone allows the app's public access, no key is served and `useCustomer()` answers `error`
with a sentence saying so.

Five things a customer screen needs that the example above leaves out:

- **A list comes in key order unless its entry says otherwise.** An app's public endpoint always
  takes `limit`, `offset` and `cursor`. The rest must be declared in `manifest/access.json`, where
  `n` is the entry's place in the `publicAccess` array:
  - `q` needs text columns in `publicAccess[n].searchable`. Send it from 2 characters.
  - `order` (`'price.asc'`) needs the column in `publicAccess[n].orderable`.
  - `where` (`{ column: 'price', op: 'lte', value: 20 }`, several under `{ and: [ … ] }`, never
    `or`) needs the column in `publicAccess[n].filterable`.
  - `via` (the same shape as `where`) asks about the rows of another list that link to this one,
    such as a product's variants. It needs `publicAccess[n].via`, for example
    `{ "entry": "variants", "on": "product_id", "columns": ["colour", "size"] }`. Every condition
    must hold on one of those rows, and each column must be in that other list's `select`.

  Every other column must be in that entry's `select`. Only an entry with `"methods": ["GET"]`, no
  sign-in and no code may declare these, and `compatibility.minAdminiumVersion` in
  `manifest/app.json` must be `0.3.68` or later. See
  [Filters, search and sort on public lists](/guides/apps/shopper-lists/). Anything undeclared is
  refused with `400 PUBLIC_QUERY_REFUSED`: sort or narrow the rows in the screen instead. To keep
  rows out of the public list for everyone, write `publicAccess[n].filters`: that is decided by
  the app, not by whoever calls.

- **`createPublicClient` may return `null`**, when it is given no address or no key. Check for it
  and show a "not connected" line.
- **The venue's clock and money come from the client**, not from `useCustomer()`:
  `await client.config()` gives `timezone` and `currency`, and `await client.now()` gives the
  server's time, so "today" is right on a device whose clock is wrong.
- **A public error's `message` is for developers, not for visitors.** Catch `PublicApiError`, read
  its `code`, and say your own sentence. This is the opposite of the staff side, where the
  server's message is written to be shown.
- **The human check is automatic.** When an entry asks for it (`"humanCheck": true` in
  `access.json`), the client solves it in the background and sends again. Pass
  `humanCheck: { refs: [requests] }` to `createPublicClient` to solve it up front for the endpoints
  you know ask for it, and save the refused first try.

What a public create can and cannot hold a stranger to is in
[Limits on a stranger's create](/guides/apps/public-access/#limits-on-a-strangers-create). A rule
you need that is not there, such as "the pickup date is not in the past", can only be checked in
the screen: say so to whoever asked for it.

The public API never takes a card itself, runs a query you write, or runs code of yours on the
server. A customer pays on Adminium's pay page, which a screen opens for a record the app's
`payments.payables` name; the screen then asks how the payment stands (see
[Paying from the app's own customer screens](/reference/manifest/#paying-from-the-apps-own-customer-screens)).
What a customer may do is exactly the list the manifest grants.

### Which customer surface it is

One install of an app can serve several **customer surfaces**: the open shop, a trade shop, a
members' shop. They share the app's one customer side, its one back end and its one key. Each has
its own domains, its own audience and its own skin, set by the owner on the app's page in Studio.
An install that never adds one has exactly surface one, `main`, open to everyone, as before.

`surface-config.json` says which surface it was served for:

```json
"surface": { "id": "trade", "name": "Trade", "audience": "group", "open": true, "primary": "trade.example.com" }
```

- `id` is stable: key the surface's own content and look by it in the app's settings. `main` is
  surface one; `name` is null for it until the owner names it (use the app's name).
- `audience` is `open`, `signed-in` or `group` (an invited list). The server holds it against the
  customer's session on **every** request; the app only has to draw the right screen.
- `open: false` means the owner switched the surface off. Draw "this shop is closed", with the
  legal links. Only entries marked `everySurface` answer there.
- `primary` is the host the surface's mail links use, or null when no domain is mapped to it.
- `skin`, when there is one, is already this surface's.

What the public API answers, and what to draw for it:

| Code | Draw |
|---|---|
| `401 SURFACE_SIGN_IN_REQUIRED` | The sign-in. The sign-in doors (`/claim/link`, its code, `/config`, `/session`) stay open on every surface. |
| `403 SURFACE_NOT_MEMBER` | Signed in, but not invited: "This shop is open to invited customers. Ask the shop to invite you." |
| `403 SURFACE_CLOSED` | Closed, with the legal links. |
| `404 SURFACE_COMING_SOON` | Nothing: a visitor never loads your side while it is coming soon (the server draws its own page). Your side meets it only in the owner's preview, which passes. |

Mark the entries everyone must always reach with `everySurface: true` in `access.json`: the legal
pages, and the create that takes a cancellation. On a closed surface `/public/config` still
answers, with only those entries and no sign-in, so the closed page has the shop's zone and its
legal pages; and when one of them asks for the human check, `/public/challenge?purpose=write`
answers too, with a proof that is spent only on an entry kept open everywhere. A session is a
session only on the surface it was opened on, and a sign-in on a surface that is not open is an
account that lasts two weeks from its last use (at most sixty days). A sign-in link names the
surface it was asked on and opens that surface's primary host. Opened (or its code typed) on another
surface's address, `POST /public/claim/link/verify` spends nothing and signs nobody in: it
answers `409 SURFACE_ELSEWHERE` with `params.home` (the link's surface's address) and
`params.surface`. Send the page to `<home>/c#<token>`, the same link, where it opens (or to
`home`, to type the same code there). The public client's `openLink` and `verifyLinkCode`
throw that as a `PublicApiError` whose `elsewhere` holds both; `openLink` answers the session's
`surface` when it opens.

An invitation to a group is the same link (`/c#<token>`): the page's usual peek and continue
open it. Peek answers an empty `firstName` for someone the shop has no record of yet, and the
continue makes their record through the entry that signs people in by e-mail, so that table's
other columns must allow a row with only the address. A row a customer creates on a surface is
remembered by the engine, so the outbox's links (`{{manage_url}}`, a sign-in link) for mail about
it open that surface's primary domain; no column of the app's is needed.

## Pages and their addresses

A side with more than one page gives each page an address of its own: `/` for the first, `/menu`,
`/menu/spicy-wings`. Then a page can be refreshed, opened in a new tab, sent to somebody and gone
back to, and the dashboard's sidebar can open each screen of a staff side. The side module has
what it takes; there is no router package to add.

```tsx
import { Link, usePath, pathParams, go } from '@adminiumjs/adminium/side';

function Site() {
  const path = usePath();                              // '/', '/menu', '/menu/spicy-wings'
  const item = pathParams('/menu/:slug', path);        // { slug: 'spicy-wings' }, or null
  if (path === '/') return <Home />;
  if (path === '/menu') return <Menu />;
  if (item !== null) return <Item slug={item.slug} />;
  return (
    <main>
      <strong>{en('This page does not exist')}</strong>
      <Link to="/">{en('Back to the first page')}</Link>
    </main>
  );
}
```

- `usePath()` is the page's path under the side, kept current. Call it at the top of the component
  that chooses what to draw, before any `return`. The screen draws again when the path changes.
- `<Link to="/menu">Menu</Link>` is a real link that is followed without loading the side again. It
  takes what an `<a>` takes (`className`, `aria-current`) except `href`.
- `go('/menu')` goes to a page from code: after a form is sent, say. `go(path, { replace: true })`
  puts the new address in place of this one.
- `pathParams(pattern, path)` reads the parts a pattern names with `:`. It gives `{}` for a pattern
  with none, and `null` when the path is another page. Values come decoded.
- `pageHref('/menu')` is the full address of a page, for the rare place that needs it as text.

A path always starts with one `/` and is the same wherever the side is served: at the app's own
address, in a second instance of it, and on a domain mapped to it. So:

- **Never keep the page in a state** (`const [page, setPage] = useState('home')`). Every page is
  then at `/`: a refresh goes back to the first one, and a staff side's second sidebar entry opens
  the first screen.
- **Never write an `href` that starts with `/`.** That address is from the server's root and leaves
  the app. `<Link>` adds where the side is served.
- **Draw the page that does not exist.** Adminium answers the side's own page for any address
  under it, so the screen is the one that knows a path is none of its pages.
- **Name each page**: set `document.title` when the page changes. The browser's tab and history
  show it.

Inside the dashboard, and in a preview, a side changes its address in place, so the browser's Back
leaves the app instead of stepping through its screens. Opened in its own tab, Back steps through
the pages like any site. A staff side keeps the dashboard's sidebar in step by itself: the entry
whose `path` is the page's address is the one shown as open.

The starter screens `adminium app new` writes are two pages each, built this way.

## Every copy of the app

An app may be installed once on each database of a server: two shops, each with its own database
([An app on several databases](/self-hosting/apps-per-database/)). The first copy's screens are at
`/apps/<key>/<side>/`. A later copy's are at `/apps/<key>/<slug>/<side>/`, where `<slug>` is a short
name made from its database's name (`/apps/maker/kiln/staff/`). On a domain mapped to the app, a
side is at `/`.

A side opens for a later copy only when its frontend says it can, with `"instances": true` in the
manifest's `frontends` (Adminium 0.3.49 and later):

```json
"frontends": [{ "side": "staff", "kind": "spa", "entry": "index.html", "instances": true }]
```

Before you set it, make sure the side works wherever it is served:

- **It finds its base.** The side module already does: `useStaff()` and `useCustomer()` read the
  config beside the page, and `<Link>`, `go()` and `pageHref()` add the side's base. A side that
  builds addresses itself takes the base from `mountBase()` in `@adminiumjs/adminium/side`, never
  from a fixed `/apps/<key>/<side>/`.
- **It names its copy.** Each copy's sides are served their own `surface-config.json`, in the side's
  base. It carries `installId` (the copy) and `slug` (its part of the address, `""` for the first
  copy). Send `installId` back as the `X-Adminium-Install` header on every call to a route under
  `/api/v1/apps/<key>/…` or `/api/v1/add-ons/<key>/…`, so the server acts on this copy and on this
  database's copy of each add-on. With several copies and no header, such a call is refused `409`
  `APP_INSTALL_AMBIGUOUS`.

```ts
import { mountBase } from '@adminiumjs/adminium/side';

const base = mountBase(); // '/apps/maker/kiln/staff/' on a later copy
const config = await (await fetch(`${base}surface-config.json`, { credentials: 'same-origin' })).json();
const install: Record<string, string> = config.installId ? { 'x-adminium-install': config.installId } : {};

await fetch('/api/v1/apps/maker/rules', { credentials: 'same-origin', headers: { ...install } });
```

The rows a staff session reads and writes need nothing more: its calls name the copy's database
already. A customer side needs nothing more either: the key its config hands it belongs to one
copy. A config from a server older than per-database installs carries no `installId`; send no
header then.

## Showing pages in a customer side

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

## The venue's clock and money

Times belong to the venue, not to whoever is reading. A staff session carries `timezone` (an IANA
zone such as `Europe/Copenhagen`) and `currency`. When the database has no time zone set,
`timezone` is `UTC` and `timezoneIsFallback` is `true`: show a line saying times are in UTC.

Never use the browser's own zone
(`Intl.DateTimeFormat().resolvedOptions().timeZone`): it is the reader's, and it is wrong by a
whole number of hours without anyone noticing. `@adminiumjs/public-client` exports `toTenantDay`,
`toTenantMinutes`, `fromTenantLocal` and `formatTenantMoney` for both sides.

## Looking at a side without Adminium

Give `useStaff` sample rows and open the staff screen with `?demo` in its address. It then holds
those rows in memory and saves nothing. `sampleRows` works out the common sample directives (`@ref`,
`@ago`, `@in`, `@day`) near enough to look at a screen:

```tsx
import { sampleRows, useStaff } from '@adminiumjs/adminium/side';
import sample from '../../seeds/sample.json';

const loaded = useStaff({ demo: sampleRows(sample) });
```

To see a side with real data, run the project: under [`adminium dev`](/projects/apps/#run-it-from-the-folder)
the app is installed from its folder, the side is built on every save and served at
`/apps/<key>/<side>/`, and an open screen reloads by itself when you save. A screen that wants to
keep its state instead calls `stopReloading()` and handles `onAppChanged(listener)` itself.
[`adminium app try`](/reference/cli/#app-try) proves the app installs on a fresh Adminium, and
`adminium app pack` makes the file to install on another one.

## What a served screen may not load

Adminium serves a side under its own content policy, so a screen may load only from the address
it came from:

- **No script, stylesheet or font from another host.** Bundle them: install the package and import
  it, or put the file in the side's folder.
- **No inline script.** The build writes none, and one added by hand would not run.
- **No request to another host.** A side cannot call a third-party API from the browser.
- **Pictures** from the same address, or from a host the operator has listed in
  [`ADMINIUM_CSP_IMG_HOSTS`](/self-hosting/env-vars/).

## Text in other languages

A new app is in English. Wrap text people read in `en()`:

```tsx
import { en } from '@adminiumjs/adminium/side';

<button>{en('Add')}</button>
```

`en()` returns the text unchanged. It is a mark, so that the day the app gains a second language
every string to translate is found by searching for `en(`.
