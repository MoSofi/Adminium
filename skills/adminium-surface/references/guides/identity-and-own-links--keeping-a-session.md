<!-- produced from apps/docs/src/content/docs/guides/apps/identity-and-own-links.md § Keeping a session; do not edit -->

# Guests, their details and their own links: Keeping a session

### Reads for a signed-in guest alone

Some rows are for anyone who has signed in, but belong to nobody: the box office's settings,
payment instructions. An entry with a `level` and no `claim`, `claimedBy` or `visibleWith` is such
a read:

```json
{ "table": "settings", "methods": ["GET"], "level": "verified", "select": ["offer_hours"] }
```

- It answers `404` `PUBLIC_REF_NOT_FOUND` with no session, and `403` `PUBLIC_CLAIM_LEVEL` to a
  session below its level.
- It is not listed in `/public/config`, so a visitor who has not signed in does not learn it
  exists.
- It only reads, lists what it shows in `select`, and needs a key that signs people in. On a key
  whose sessions are all verified (an emailed link, or a row's own link) it says `verified`.

### Across a reload

A page that reloads loses its client, and with it the session. `@adminiumjs/public-client` lets
the page keep it:

```ts
const kept = sessionStorage.getItem('session');
const client = createPublicClient({
  baseUrl,
  publishableKey,
  session: kept === null ? undefined : JSON.parse(kept),
  onSessionChange: (session) =>
    session === null ? sessionStorage.removeItem('session') : sessionStorage.setItem('session', JSON.stringify(session)),
  onSessionEnded: (reason) => showSignedOut(reason),
});
```

- `session()` answers `{ token, level, expiresAt }`, or null.
- `onSessionChange` is called whenever the session is opened, adopted, raised, ended or dropped
  (then with null).
- A `session` option already past its `expiresAt`, or with no token, is not held.
- `signOut()` ends a kept session on the server too, and drops it locally whatever the server
  answered.

### Keep me signed in on this device

An app whose people come back often (a student between lessons) may offer **Keep me signed in on
this device** on its emailed-link sign-in, from Adminium 0.4.0-rc.17:

```json
{
  "table": "students",
  "methods": ["GET"],
  "claim": {
    "verify": "email-link",
    "email": "email",
    "remember": { "days": 30, "idleDays": 7, "setting": { "days": { "table": "settings", "column": "keep_days" }, "idleDays": { "table": "settings", "column": "idle_days" } } }
  },
  "humanCheck": true
}
```

- `days` is the longest a device stays signed in from the sign-in, at most 60; `idleDays` how long
  it may go unused, at most 14 and never more than `days`.
- `setting` names whole-number columns of the app's settings row a school lowers them with. A
  value above the manifest's, below one or empty reads as the manifest's: a setting only shortens.
  A lower limit holds from each device's next use.
- `/public/config` says `claim.remember` (`{ days, idleDays }`), so the page offers the box. Draw it
  **unticked**.
- Never on a shared screen: the manifest refuses it on a key a staff member signs in on, and a
  key whose identity is a row's link answers `403` `PUBLIC_REMEMBER_REFUSED`.

Ticked, the sign-in sends `remember: true` (`openLink(token, { remember: true })`,
`verifyLinkCode({ email, code, remember: true })`) and gets, beside its usual short session, a
**device token** (`adm_dev_…`). The client keeps it in `localStorage` (or the page's own
`deviceStore`); the session stays in memory.

- `resume()` takes a new short session for the device when the page has none: call it when the page
  loads, and when a call says to sign in. It answers `false` once the device is signed out.
- Every renewal (`POST /api/v1/public/session/renew`, `{ "device": "adm_dev_…" }`) answers a new
  session **and a new device token**: the old one is spent. The old token presented again after 20
  seconds is a copy someone else holds: the device ends, with every session it minted, and both
  holders are told `reused`. Within 20 seconds another tab renewed first: `409`
  `PUBLIC_DEVICE_RACED`, and the client takes the token that tab kept.
- A session a device minted is as short as a link's (half an hour unused), slides its device while
  it is used, and never outlasts the device.
- A device session never counts as a code typed moments ago: **Delete my details** asks a new code.
- `keepAlive()` (`POST /public/session/alive`) keeps the session and its device alive while the
  page sends nothing else: a video playing, a quiz being thought over. Only a request with the
  session header slides anything; a video's bytes never do.
- `devices()` (`GET /public/session/devices`) lists the person's devices: a rough name ("Firefox on
  Windows"), when signed in and last used, and which is this one. `endDevice(id)` (`DELETE
  /public/session/devices/:id`) signs one out.
- `signOut()` here ends this device too. **Sign out everywhere**, **Delete my details** and a
  change of the person's address end every device.

A renewal that renews nothing answers `401` `PUBLIC_DEVICE_SIGNED_OUT`, with
`x-adminium-session-ended` (`elsewhere`, `forgotten`, `ended`, `reused`) when the device was ended
rather than lapsed.

### The server's clock

A guest's phone can be hours out. `/public/config` carries `now`, the server's clock when it
answered, and is never cached (`cache-control: no-store`). `client.now()` answers the device's
clock set right by the difference the config showed, so a page asks for the venue's today, not
the phone's. The staff and customer `surface-config.json` carry `now` too.
