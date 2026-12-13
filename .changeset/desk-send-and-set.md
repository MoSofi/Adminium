---
'@adminium/server': patch
---

A saved reply used with a reply keeps the state the person chose to send and set (`reply.then`), or none; left out, it takes the saved reply's own state as before. A mail's file now says how it is served (`served`: `preview` or `download`) on `GET /files/:id` and `/files/resolve`, so a staff screen draws a picture only where the server would show it.
