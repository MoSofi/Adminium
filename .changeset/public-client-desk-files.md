---
'@adminium/public-client': patch
---

`client.desk` takes the customer's files and opens a confirmed request:

- `uploadFile(file, { name })` sends one file for the next web form or reply, with the upload proof a guest owes. `send` and `reply` name the ids in `files`, and a form refused for them answers `{ ok: false, reason: 'files' }`.
- `file(code, id)` and `helpFile(id)` download a thread's file and a public help article's file, as blobs with their names, sent with the key and the session.
- `confirmAndOpen(token)` is the confirm press that also answers the request it opened: a 30-minute session on the app's key of purpose `key`, which the page hands to that key's client with `adoptSession`. `confirm` still answers true or false.
- A request line carries `productId` when the app's tickets name a product.
