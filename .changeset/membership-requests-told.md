---
"@adminium/server": patch
"@adminium/meta": patch
"@adminium/manifest": patch
---

An app is told that a cancellation for a serious reason opened, and that it was decided. An app that maps `memberships.requests` gets one row per request: its ref, its membership, and `open` or `decided`. The row never says the reason or the decision, and a cancellation that matched no membership has none. The app can then mail the member a way to send a proof, and delete it once the owner decided.
