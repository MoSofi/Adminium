---
"@adminium/server": patch
"@adminium/manifest": patch
---

An app can limit how many rows one signed-in person makes in an hour and in a day: `"perPerson": { "hour": 20, "day": 100 }` on a create that needs a sign-in. The count belongs to the person, not to a device or a session, and a refused create counts nothing. `anonymous` still counts strangers only, and the check now warns where an app puts its counts on a create that always needs a sign-in, since they are never reached there. It holds for the table: another entry that makes the same rows, and rows made as children of another create, are counted too.
