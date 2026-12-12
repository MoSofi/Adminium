<!-- produced from apps/docs/src/content/docs/reference/errors.md § Codes met outside a request — An app's public access warnings; do not edit -->

# Error codes: Codes met outside a request — An app's public access warnings

### An app's public access warnings

The same check lists, in `publicAccess.warnings`, what would stop the app's public access working
though the install goes ahead. Each has a `code` and an English `message`; Studio words them itself.

| Code | Meaning |
|---|---|
| `PUBLIC_API_OFF` | The public API is switched off, so the app's endpoints answer nothing until it is on. |
| `ORIGIN_SELF_MISSING` | The allowed origins do not include `self`, so the app's own pages on this server cannot call them. |
| `NO_TIME_ZONE` | The database has no time zone, which the public API needs for dates and times. |
| `NO_CURRENCY` | The database has no currency, so the app's money shows in US dollars. |
| `NO_EMAIL` | Email is not set up, so guests are not sent a confirmation. |
| `NO_EMAIL_SIGN_IN` | Email is not set up, so nobody can be sent a sign-in link. |
| `NO_PUBLIC_ADDRESS` | The app has no public address a sign-in link could point at. |
| `NO_EMAIL_CONFIRM` | A tick of the app waits for a click in an e-mail ([`consent.confirm`](https://docs.adminium.dev/reference/manifest/#a-tick-confirmed-by-e-mail-double-opt-in)), and this server cannot send that e-mail yet: no mail server, or the page its link opens could not open (no public address, one that is not `https` or not reachable from the internet, network features off, the desktop app). `reason` says which (`no-mail-server`, `not-set`, `not-https`, `this-computer`, `private-network`, `dot-local`, `network-off`, `desktop`). Nobody is signed up until it can. |
