---
"@adminium/server": patch
---

A refund that staff decided on as they ended a membership, or that a member's withdrawal gives, is sent without asking the payment service only by the call that decided it. Where the server was stopped before it was sent and is back within minutes, the payment service is asked first what it gave back. Where it cannot say, nothing is sent: the payment managers are told the sum by the hourly run, and look at the payment service first.
