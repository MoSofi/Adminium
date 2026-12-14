---
'@adminium/server': patch
---

A customer rates a support desk request only once it is Solved or Closed. A public write to a desk's ratings table for a request still being worked is refused with `400 PUBLIC_WRITE_REFUSED` and `{ reason: "DESK_RATING_NOT_SOLVED" }`, and a second answer to a request with `{ reason: "DESK_RATING_ANSWERED" }`.
