<!-- produced from apps/docs/src/content/docs/reference/errors.md § Public API codes; do not edit -->

# Error codes: Public API codes

| Code | Status | When | params |
|---|---|---|---|
| `PUBLIC_API_DISABLED` | 503 | The Public API switch is off for this instance. | none |
| `PUBLIC_KEY_INVALID` | 401 | No key, or a key that is unknown, revoked or expired. | none |
| `PUBLIC_ORIGIN_REFUSED` | 403 | A browser key from an origin not allowed, or a server key used from a browser. | none |
| `APP_DISABLED` | 503 | The app that made this key is switched off. | none |
| `SURFACE_OFF` | 503 | The app is on, but the side of it this key serves is switched off. | none |
| `PUBLIC_STAFF_REQUIRED` | 403 | A kiosk's key used without its staff member signed in on that screen. | none |
| `PUBLIC_KEY_OFF` | 503 | A key the app switches in its settings row is off. | none |
| `SURFACE_CLOSED` | 403 | The customer surface this request is on is switched off, or its host names a surface the install no longer has. Only entries the app keeps open on every surface (`everySurface`) answer, with `/public/config` (reduced to those entries) and, when one of them asks for the human check, `/public/challenge?purpose=write` (its proof spends only on such an entry). The surface's `surface-config.json` answers `503` with this code when there is nothing to serve at all (its surface is gone, or the install's customer key was revoked). | `surface` |
| `SURFACE_COMING_SOON` | 404 | The customer surface this request is on is coming soon: its owner has not opened it yet. Every public door of it (its host, its `/apps/…/customer/` mount, its pay pages) answers the server's coming-soon page to a browser and this code to anything else; the public API answers it to every request but `/public/legal`. A staff preview (from Studio's "Preview the site") passes. Inbound payment webhooks and the mail door stay open. | `surface` |
| `SURFACE_SIGN_IN_REQUIRED` | 401 | The customer surface is open to signed-in customers (or to a group), and the request has no verified session opened on this surface. Show the sign-in. | `surface` |
| `SURFACE_ELSEWHERE` | 409 | `POST /public/claim/link/verify` with a sign-in link, or its code, for another customer surface of this install, used on this surface's address. Nothing was spent and nobody was signed in: open the same link (or type the same code) at `home`, that surface's address. | `surface`, `home` |
| `SURFACE_INVITE_REFUSED` | 409 | An invitation's link was continued by someone the shop has no customer record of, and the record could not be made in the app's people table (a column it requires, a rule that refused it). The shop's log says why. | none |
| `SURFACE_NOT_MEMBER` | 403 | The customer surface is open to its invited group, and the signed-in person's address is not on the list. Checked on every request: taking someone off refuses their very next one. | `surface` |
| `PUBLIC_RATE_LIMITED` | 429 | Over a rate limit, or out of [guesses at a typed code](https://docs.adminium.dev/reference/errors/#a-typed-code). `Retry-After` says when. | none |
| `PUBLIC_PROOF_REQUIRED` | 403 | The human check is missing, wrong, expired or used, or a batch of creates on an entry that asks for one. | none |
| `PUBLIC_UPLOAD_REFUSED` | 413, 415, 422, 429, 507, 400 | A guest's file was not taken: too big, not a kind the column takes by its bytes, the owner's malware scanner found something in it, the address's day spent, no room left for guests' files, or no upload into that column. | `reason`: `too-big`, `kind`, `found`, `cap`, `quota`, `column` |
| `PUBLIC_REF_NOT_FOUND` | 404 | No such endpoint, a method the key does not have, a row outside the endpoint's filter or someone else's, or an unknown shared link. All look the same on purpose. | none |
| `PUBLIC_ACTION_NOT_ALLOWED` | — | Listed for the client, not sent by this server: a method an endpoint lacks is `PUBLIC_REF_NOT_FOUND`. | — |
| `PUBLIC_QUERY_REFUSED` | 400 | A read the endpoint does not take. See [below](https://docs.adminium.dev/reference/errors/#a-refused-query). | `parameter` for U+0000 only |
| `PUBLIC_UPSTREAM_UNAVAILABLE` | 503 | The database cannot be reached, is paused, or a document could not be drawn. | none |
| `PUBLIC_SWITCHED_OFF` | 403 | The app switched this off in its settings. See [below](https://docs.adminium.dev/reference/errors/#switched-off). | none |
| `PUBLIC_PAY_REFUSED` | 409 | A payment could not be started for this record: `params.reason` is `off` (the app takes no payments online right now), `nothing-due`, `not-now` (not in a state it is paid in) or `not-payable`. Never more. | `reason` |
| `PUBLIC_WRITE_REFUSED` | 400, or 409 | A write refused. See [below](https://docs.adminium.dev/reference/errors/#a-refused-write). | several shapes |
| `PUBLIC_WRITE_REJECTED` | 400 | A project hook refused the write. Its `message` is the project's own text, meant for people. | none |
| `PUBLIC_SLOT_FULL` | 409 | The time asked for has no room left. | `column` |
| `PUBLIC_SLOT_BUSY` | 409 | The write lost a race. Send it again in a moment. | none, or the row's place |
| `PUBLIC_SOLD_OUT` | 409 | What a line asks for is sold out. | `column`, and the row's place |
| `PUBLIC_NO_ROOM` | 409 | No room of the type asked for is free on one of the nights. | `column`, `night` |
| `PUBLIC_TOO_EARLY` | 409 | The guest's own row is not yet inside the window its change needs. | `at`, `from` |
| `PUBLIC_TOO_LATE` | 409 | Too close to the time for this change online. | `at` when known |
| `PUBLIC_PRICE_CHANGED` | 409 | The write came to another price than the one the guest was shown. Nothing was written. | `total`, `lines` |
| `LEGAL_VERSION_MOVED` | 409 | The legal texts version an order sent is not one the install takes now: texts were published while the page was open. Nothing was written. Read the texts again, show them, and let the customer press again. | `latest` |
| `LEGAL_VERSION_FIXED` | 409 | A change that names another legal texts version than the one the row was placed under: by anybody but the customer, or (from 0.3.89) by the customer to an older version. | `column` |
| `PUBLIC_LIMIT_REACHED` | 409 | As many as may be made online have been made. See [below](https://docs.adminium.dev/reference/errors/#limits-reached). | none |
| `PUBLIC_CLAIM_NO_MATCH` | 403 | A lookup that matched no row. | none |
| `PUBLIC_CLAIM_UNAVAILABLE` | 403 | The key has no claim or identity for this, or the identity declares no "delete my details". | none |
| `PUBLIC_CLAIM_LEVEL` | 403 | The session found the person but has not confirmed the emailed code, on an entry that needs it. | none |
| `PUBLIC_CLAIM_NO_EMAIL` | 409 | The person has no address a code could go to. | none |
| `PUBLIC_CLAIM_LOCKED` | 403 | Too many wrong codes for this person today. | none |
| `PUBLIC_CODE_TOO_SOON` | 429 | A code went a moment ago. | `retryAfter` |
| `PUBLIC_CODE_LIMIT` | 429 | This session has asked for as many codes as it may. | none |
| `PUBLIC_CODE_LOCKED` | 429 | The last code died of wrong tries; the session waits. | `retryAfter` |
| `PUBLIC_CODE_WRONG` | 403 | Not the code. | `triesLeft` |
| `PUBLIC_CODE_EXPIRED` | 410 | No code is open: expired, used or replaced. | none |
| `PUBLIC_CODE_STEP_UP` | 403 | Changing the address or deleting one's details needs a code confirmed, or a link pressed, in the last few minutes. | none |
| `PUBLIC_CODE_UNAVAILABLE` | 503 | No email can go from this server right now. See [below](https://docs.adminium.dev/reference/errors/#no-email-can-go). | none |
| `PUBLIC_EMAIL_CHANGE_LIMIT` | 429 | The address was changed today already. | none |
| `LINK_EXPIRED` | 410 | A sign-in link or a shared link that opens nothing any more: used, expired, stopped or given a new code. | none |
