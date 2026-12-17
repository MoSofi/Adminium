---
"@adminium/app-kit": patch
---

The staff session transport sends and reads files: `upload(file, { filename, table?, recordId?, column? })` posts the file as the body to Adminium's files route with the session, the CSRF token and the install, and answers the file and the ref a file column holds; `bytes(path)` reads a file's content with the name and the inline-or-attachment the server gave. Both run under the person's own grants (plan 92 LA33).
