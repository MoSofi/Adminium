---
'@adminium/server': patch
'@adminium/dashboard': patch
'@adminium/docs': patch
---

**A staff side knows the person's language and light or dark look, and a screens-only sign-in lands on its screens.** The staff side's `surface-config.json` already carried the signed-in person's `locale` and `dir`; it now carries their `theme` too (`system`, `light` or `dark`, the workspace's when they chose none), so a staff side opened on its own, outside the dashboard, can follow it. The side SDK's staff session (`@adminiumjs/adminium/side`) gains `locale` (a BCP 47 tag such as `de-DE`), `dir` and `theme`, and `savePrefs({ locale?, theme? })`, which saves the person's own choice through `PATCH /api/v1/me/prefs` with the session's CSRF token and answers what is now in force; someone who opens only an app's screens may save their own. And someone whose every role opens only an app's screens, signing in with nowhere named to go, is now taken straight to their screens (or the app's own staff address) from the sign-in and the two-step page, instead of through a dashboard that only sent them on.
