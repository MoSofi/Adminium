---
'@adminium/server': patch
'@adminium/meta': patch
'@adminium/manifest': patch
'@adminium/dashboard': patch
'@adminium/i18n': patch
'@adminium/docs': patch
---

**Several customer surfaces on one install.** One install of an app can now answer as several shops: the open shop, a trade shop for invited buyers, a members' shop for signed-in customers. They share the app, its data and its one customer key; each has its own domains with a primary one for e-mail links, its own audience (everyone, signed-in customers, or an invited list), its own skin package, and its own switch. The audience is checked on the customer's session on every request, so taking someone off a list shuts the surface to them at once; a session works only on the surface it was opened on; a sign-in on a surface that is not open lasts two weeks from its last use. An entry marked `everySurface` (a shop's legal pages, "Cancel a contract") stays open on every surface, a closed one too. The app's page in Studio gains a **Customer surfaces** card. `surface-config.json` tells the app which surface it was served for (`surface`). An install that never adds a surface works exactly as before. A customer key revoked no longer falls back to a shared link's key: the shop answers `SURFACE_CLOSED`. An install may now hold more than one skin package (each surface picks one; the first attached stays the install's). Inviting an address to a surface's group sends it an invitation (a new built-in e-mail, `surface-invite`, in the inviter's language) with a link to that surface's primary domain; continuing it makes the person's customer record when the shop has none. Mail about a row made on a surface (an order on the trade shop) links to that surface's primary domain. A privacy search lists an address's invitations, and an erasure removes them.
