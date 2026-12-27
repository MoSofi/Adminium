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
| `landingPages()` | This copy's Landing pages, drafts included, and where the dashboard opens each: see [below](#the-copys-landing-pages) |
| `translations(part, tag)` | The words people changed for the app on this server, in one language: see [below](#words-people-changed) |
| `languages` | The server's languages in its order, each `{ tag, name, dir, plurals }`, or null when it offers the shipped eight: see [below](#words-people-changed) |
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

From Adminium 0.3.91 `requires` may also name:

- **One of the app's roles**, `"role:@manager"`: the key of a role the manifest declares. The row
  is offered to whoever holds that role on that install, and to Super Admin. Nobody else holds it,
  whatever rights they have: use it to tell a manager from a box office that holds the same table
  rights.
- **A write of one column**, `"column:@settings.theme:update"` (or `:create`): the table right, and
  that column among what the role may write. A role whose `limits` on the table name `writable`
  (`creatable` for `:create`) without that column does not hold it; a role with the table right and
  no column limit there does, and so does Super Admin.

Give the screen where the owner picks the customer side's look the `id` `skin` or `look`: the app's
page in Admin links to it, beside the skin of each customer surface.

A role, table or column the install does not have offers the row to nobody. A server of 0.3.89 or
0.3.90 cannot read these two forms and offers such a row to nobody, so an app that names one sets
`compatibility.minAdminiumVersion` to `0.3.91`; `app build` before 0.3.91 refuses them.

```json
[
  { "id": "skin", "path": "skin", "label": "Skin", "icon": "palette", "requires": "column:@settings.theme:update" },
  { "id": "staff", "path": "staff", "label": "Staff", "icon": "users", "requires": "role:@manager" }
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

  Every other column must be in that entry's `select`. Only an entry with `"methods": ["GET"]` and no
  code may declare these: a list with no sign-in, or (all but `via`) a signed-in person's list at
  `"level": "verified"`. `compatibility.minAdminiumVersion` in `manifest/app.json` must be `0.3.68`
  or later, and `0.4.14` for a signed-in list. See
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
its own domains, its own audience and its own skin, set by the owner on the app's page in Admin.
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

From Adminium 0.3.91 `GET /public/session` (a sign-in door, so it answers there too) says who the
session held is: `{ level, surface, email }`, the address a verified sign-in proved (null for a
session that only found the person by their details), or `data: null` with no session. A page
behind `SURFACE_NOT_MEMBER` reads it to say who is signed in and offer another address; the public
client's `signedInAs()` asks it.

#### The gate module

Every app used to write the same gate code. From 0.3.91 the public client carries it,
`@adminiumjs/public-client/gate`, so a customer side only draws its screens (apps that keep their
own `gate.ts` keep working):

```js
import { createPublicClient } from '@adminiumjs/public-client';
import { createGate, drawnView, gateOfSurface, leaveForHome, readSurfaceConfig, surfaceOf } from '@adminiumjs/public-client/gate';

const config = await readSurfaceConfig(`${base}surface-config.json`); // the object, 'closed', or null
const gate = createGate(config === 'closed' ? 'closed' : gateOfSurface(surfaceOf(config?.surface)));
const client = createPublicClient({ baseUrl, publishableKey, onSurfaceRefused: gate.refused });
// React: const now = useSyncExternalStore(gate.subscribe, gate.now, () => null);
const screen = drawnView(asked, now); // 'legal' and 'signin' stay open; else 'signin' or 'gate'
```

- `readSurfaceConfig(url)` answers `"closed"` for `503 SURFACE_CLOSED` (a surface closed with nothing
  to serve: its key taken back, its host's surface gone), and null where there is no config.
- `createGate()` is the gate as a small store (`now`, `set`, `subscribe`). Every surface refusal moves
  it once, through the client's `onSurfaceRefused` or, for the page's own fetches,
  `listenForSurface(fetch, gate.ears)`; closed stays closed whatever comes after.
- `drawnView(view, gate, open, screens)` draws the screen asked for where the gate keeps it open
  (`OPEN_PAST_GATE`: the legal pages, and the sign-in where the visitor may still sign in), else the
  gate's. Pass the app's own list and screen names where they differ (a "Cancel a contract" screen
  every surface keeps).
- `leaveForHome(error.elsewhere.home, 'c#' + token)` goes to the link's own surface, and stays on
  anything that is no `http(s)` address, carries a password, or is where the page already is.
  `gate.whenElsewhere(handler)` hears the same through `listenForSurface`.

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

## A page left open while the app is updated

A screen loaded on demand is a file of its own, and an update takes the old files away. A page that was open then asks
for one that is gone, and React draws a white page. Put the boundary of `@adminiumjs/app-kit/screens` around each
screen:

```tsx
const Catch = catchScreens({ Component, createElement }); // your own React

<Catch key={view} language={tag}>
  <Suspense fallback={<Loading />}><Screen /></Suspense>
</Catch>
```

It says what happened, with "Load again", in eight languages, and loads the page anew by itself, once the
server answers, at most once in ten minutes and twice a day for the same file. `instead` draws it in your app's own look, and `byItself={false}` never loads a page that holds something
nobody saved yet.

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

- `<title>`: the page's title, a dash, then the site's name (the name the owner gave the app in Admin, else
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

## Moving a copy to the site page format

A copy made with "Make it yours" (or "Start with an app") never updates from its source, so on a server with
sites it shows no Landing pages until it is rebuilt. Admin names each such copy. Ask the Designer "Move this
copy to the new page format", or do it by hand, in the copy's own code:

1. **The kit.** In `package.json`, take `@adminiumjs/skin-kit` `^1.3.0` (or later), and install.
2. **The request.** Where the side reads its `surface-config.json`, read `surface-config.json?pages=2`. Its
   `pages.list` then carries `?v=2`; read each page as `${pages.base}${address}?v=2`.
3. **The check.** The side's own check of a page (a `servedPage` function that returns null unless `v === 1`)
   is replaced by the kit's reader, which takes both formats:

   ```ts
   import { readShopPage } from '@adminiumjs/skin-kit';

   const read = readShopPage(await response.json(), { kind: 'served' });
   if (!read.ok) return null; // the side's own "not found"
   // read.title, read.description, read.language, read.dir; read.document for PageView
   ```

4. **The type.** A `ServedPage` type that says `v: 1` becomes the kit's `ShopPage` (what `readShopPage`
   answers). Pass the page to `PageView` as it arrived: it reads and draws both formats.
5. **The demo pages.** The fixture `?demo` shows (often `src/demo/pages.ts`) may stay in version 1, since the
   reader converts it, or be written as site documents; a test that asserts `v: 1` on a served page asserts
   `v: 2` now.
6. **The contract.** In the side's `skin-contract.json`, set `"kit": "1.3"` and
   `"pages": { "prefix": "/p/", "format": 2 }` (with the side's own prefix), so the server sends a page's
   head again.

Build the copy (`adminium app pack`, or save it in the Designer) and install it over itself: the shop shows its
pages again, on a server with sites and on one without.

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

### Words people changed

People who run a server can change an app's words there (from Adminium 0.3.99; see
[Translations on your server](/guides/translations/)). Read their changes over
your own words with `translations(part, tag)`, on the staff session or the customer config:

```tsx
const changed = await staff.translations('staff', 'de-DE');
const say = (key: string, own: string) => changed[key] ?? own;
```

Ask in English too (`'en-US'`): a business that serves in English changes your English the same way.

It answers a map of your keys to what was written, for one part of the app's words (`staff`, `customer`,
`shared`, `manifest`: see [Package words](/guides/package-words/)) in one language. A staff screen reads the
`staff`, `shared` and `manifest` parts; a customer side reads `customer` and `shared`, and never a machine
draft nobody approved. Each part is asked once per page. The map is empty when nobody changed a word, on an
older server, in sample mode and with a key of your own, so your own words stand.

The server may offer languages you did not ship: `languages` lists them in its order, each with its tag, its
name in itself, its direction and its plural categories, so a language picker can offer them and read their
words with `translations(part, tag)`. It is null when the server offers the shipped eight, on an older server,
in sample mode and with a key of your own: offer your own languages then.

```tsx
const offered = staff.languages ?? OWN_LANGUAGES;
```

The legal kit's words are locked in its eight languages. In a language the kit does not ship, people may write
them once on the server, for every app: read them with `translations('legal', tag)`, a map of the kit's word ids,
and hand it to `kitWordsIn` of `@adminiumjs/legal-kit`, which lays it over the kit's English:

```tsx
import { kitWordsIn } from '@adminiumjs/legal-kit';

const email = kitWordsIn('email', tag, await staff.translations('legal', tag));
```

`kitWordsIn` names a set by its id, so a bundle that calls it carries every set the kit has (about 45 KB gzip). In a
side, hand the one set over instead with `kitSetIn`, and the bundle carries only that set:

```tsx
import { kitSetIn, LEGAL_EMAIL_WORDS } from '@adminiumjs/legal-kit';

const email = kitSetIn(LEGAL_EMAIL_WORDS, 'email', tag, await staff.translations('legal', tag));
```
