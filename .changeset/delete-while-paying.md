---
"@adminium/server": patch
"@adminium/public-client": patch
---

"Delete my details" is refused while the person still pays for a membership, their own or a child's. It used to empty their details and sign them out while the subscription went on charging, with no page left to cancel it on. The answer is `409 PUBLIC_MEMBERSHIP_RUNNING` and says why: cancel it first, wait for the day it ends, or finish the payment left open. An erasure by staff works as before and cancels the membership for them.
