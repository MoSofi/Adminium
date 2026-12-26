---
"@adminium/manifest": patch
"@adminium/add-on-contracts": patch
"@adminium/app-kit": patch
"@adminium/server": patch
"@adminium/dashboard": patch
---

A page of an add-on, or a screen of an app's staff side, can open again on a phone with no signal. Its manifest says `offline`: which tables it may keep rows of, for how many hours (36 at most) and how many rows (500 at most). The page shows since when its rows are, takes saves that go once there is a signal, and says in red when nothing is kept on this phone. The rows go when the person signs out, when somebody else signs in, when a role is taken away, and when their hours are over. Settings has a switch, "Pages that open without a signal", that empties every phone the next time it is online. Pages that do not say `offline` are served as before. When a kept page stood in for a slow line, “Load again” asks the server at once.
