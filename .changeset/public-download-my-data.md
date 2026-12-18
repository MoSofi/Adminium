---
"@adminium/server": patch
"@adminium/manifest": patch
"@adminium/public-client": patch
---

A signed-in guest downloads their own data: `download: true` on an identity entry that signs people in by email opens `GET /public/account/data` (`downloadMyData()` in the public client), a `.zip` of what the install keeps under their proved address, found as the privacy download finds it within the app's install only. It needs a mailbox proved in the last ten minutes, is audited with counts alone, and is never cached. Word `publicAccess.download`.
