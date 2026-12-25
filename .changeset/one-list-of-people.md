---
"@adminium/server": patch
"@adminium/dashboard": patch
"@adminium/i18n": patch
---

The Privacy page answers a search with one list of people. Type an e-mail address or a phone number; everybody it may mean is listed by name, with their app and what hangs on them, and you tick who is meant. A download or an erasure takes the ticked ones alone. Two rows count as one person only when they are linked, or proved with the same address, and carry the same name. An empty name, or the address written where a name goes, makes nobody of its own: with one person at the address it is theirs. A phone number is compared by its digits, so a number written without its country is found too: it is marked "maybe" and never taken unless you tick it. When nothing is found, the page says which forms of the number it looked for.

For callers of the API: `find`, `what-stays`, `exports`, `erase/preview` and `erase` under `/api/v1/privacy` take `{ "phone" }` as well as `{ "address" }`, and `people` with the ids of the ones you mean. The separate routes under `/api/v1/privacy/phone` and `/api/v1/privacy/child` are gone. A caller that sends the address alone is served as before while one person is there; once several are, nothing is done, and the answer (409, `choose-people`) says where to choose and carries the way there in `page`.
