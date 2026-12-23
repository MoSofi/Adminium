---
"@adminium/server": patch
"@adminium/manifest": patch
"@adminium/public-client": patch
---

Pictures only signed-in people see. An entry read at level `verified` may name its picture columns in `pictures`, a `json` column of several pictures too, and `client.pictureLinks(ref, column, ids)` gives an address for each picture of a page of rows, whole and in a small size for lists. An address is asked again each time it is used: once a membership ends, a post is hidden or the person signs out, it shows nothing, and it opens neither in a tab nor on another website. A small picture that took the server too long is tried again later. Asking for a picture or a film counts as opening what was paid for, as reading the list does.
