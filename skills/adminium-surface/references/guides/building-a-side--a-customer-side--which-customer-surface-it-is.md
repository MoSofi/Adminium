<!-- produced from apps/docs/src/content/docs/guides/apps/building-a-side.md § A customer side — Which customer surface it is; do not edit -->

# Building an app's screens: A customer side — Which customer surface it is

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
