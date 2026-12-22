<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Roles — A role that needs a second factor; do not edit -->

# Manifest spec: Roles — A role that needs a second factor

### A role that needs a second factor

A role with `"secondFactor": true` (a teacher, the office, finance: whoever reaches minors or
money) grants nothing but its app's staff screens (`app:@:staff`) to a person who has not set up
a second factor: every read and write it would allow answers `403` until they have, and it holds
no kiosk key and no add-on's settings. They can still sign in and set one up
(`POST /api/v1/auth/2fa/enroll` with their `password`, then `/activate`), and the next call is
granted. The enrol reply holds the `secret`, the `otpauthUrl`, and `qrSvg`: that address drawn as an
SVG by this server, for a phone to scan (null when the address is too long to draw). The sign-in reply and `GET /api/v1/auth/session` say `twoFactorSetupRequired: true`,
and the staff screens' config says `secondFactorNeeded: true`, so the app's screens can send them
there first. Once set up, they may not turn it off while they hold such a role. The flag follows
the manifest on every update; the owner (Super Admin) and roles without it are never asked.
An API key acting with such a role is not asked: a key has no second factor.

The install-wide **Require two-factor authentication** setting stays what it is: advisory, a
flag on the reply and no barrier. Needs Adminium 0.4.0-rc.17 (the word `roles.secondFactor`).
