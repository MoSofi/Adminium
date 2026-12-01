<!-- produced from apps/docs/src/content/docs/reference/errors.md § Codes met outside a request — Customer surfaces; do not edit -->

# Error codes: Codes met outside a request — Customer surfaces

### Customer surfaces

`PUT /surfaces/{appKey}/customer-surfaces` saves an install's customer surfaces whole and answers
`422` `VALIDATION_FAILED` with `details.issues`, each with one of these codes:

| Issue code | When |
|---|---|
| `main_surface_required` | The list leaves out surface one (`main`). It is always there. |
| `SURFACE_IN_USE` | A surface left out still has a domain. Move or remove its domains first. |
| `invalid_surface_id` | An id that is not a letter, then lower-case letters, digits and single hyphens (at most 32). |
| `duplicate_surface` | The same id twice. |
| `surface_name_required` | A surface other than `main` with no name. |
| `unknown_skin` | A skin package that is not attached to this install. |
| `too_many_surfaces` | More than eight surfaces on one install. |

`PUT /surfaces/domains` adds three issue codes for a domain's surface: `unknown_customer_surface`
(the install has no such surface), `surface_on_staff` (a staff side has no surfaces and no
primary) and `two_primaries` (two hosts marked primary for one surface).

| Status | Code | When |
|---|---|---|
| `404` | `NOT_FOUND` | The app is not installed under that address, or has no such surface, or the member is not on that surface's list. |
| `503` | `SURFACE_INVITES_UNAVAILABLE` | This server cannot key an invited address (no secret configured for it). |

An invite answers `200` with `mail`: `sent`; `held` (three invitations to that address in fifteen
minutes, or ten in a day: it is on the list, no e-mail went); `no-key` (the app's public access is
not allowed); `no-sign-in` (the app does not sign customers in by e-mail); `no-address` (the
surface has no domain, and for surface one no public address is set); or `no-mail` (e-mail is not
set up).
