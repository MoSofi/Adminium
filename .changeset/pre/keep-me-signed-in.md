---
'@adminium/server': patch
'@adminium/manifest': patch
'@adminium/meta': patch
'@adminium/public-client': patch
---

"Keep me signed in on this device" (plan 92 LA13). An emailed-link sign-in may say `claim.remember: { days, idleDays, setting? }` (at most 60 and 14 days; the school's settings row only lowers them). Ticked (`remember: true`), the sign-in answers a device token beside its short session; `POST /public/session/renew` trades it for a new session and a new token, once: the old token used again after 20 seconds ends the device and every session it minted (`reused`). Device sessions are as short as a link's, never count as a code typed moments ago, and slide their device; `POST /public/session/alive` keeps both alive from a player or a quiz. `GET /public/session/devices` lists them, `DELETE /public/session/devices/:id` ends one; sign out everywhere, delete my details and an address change end them all. Refused on a shared screen's key and a row's link. The public client keeps the device token (`resume`, `keepAlive`, `devices`, `endDevice`, `deviceStore`).
