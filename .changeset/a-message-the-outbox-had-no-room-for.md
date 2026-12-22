---
"@adminium/server": patch
---

An app's message is no longer lost when its outbox is busy. When a show with thousands of waiting reminders moved, the outbox was held while all of them were timed again, and a message of any other save made then was never written. Now it is let go of after every 200, and a message that still finds it busy is written half a minute later.
