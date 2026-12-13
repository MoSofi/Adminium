---
'@adminium/server': patch
---

A support desk's customers can send files. On the web form or a reply in the portal, each file goes up first (`POST /api/v1/public/desk/files`), one per request, and is judged as a mail's attachment is: by its bytes, against the types a mail may bring and the files column's own `accept`, at most 20 MB. Pictures are written again without what the camera recorded, and the owner's malware scanner checks each file when one is set up. A guest proves they are a person for each file. The form or the reply then names up to 20 of them, and they become that message's files. A file already used, one taken for something else, or one that is no longer waiting is refused (`files`), and nothing is written.

The person who reads a request downloads its files from `GET /api/v1/public/desk/requests/{code}/files/{id}`, only for messages the thread shows. A picture opens on the page; any other file is saved, never opened in the browser.

A help article's file, such as a product manual, can be downloaded by anyone from `GET /api/v1/public/desk/help/files/{id}`, but only while its article is public and published. The file has to be in the one table that the key reads, that links to the articles and that has a file column.

Pressing the confirm link now opens the request too. `row-confirm/take` answers the request's code and a 30-minute session on the app's key that opens a request by its own link. The session is bound to that link, so a new link or a stopped one ends it at once. The link's code itself is never sent back. An existing code is kept and stays open for 30 days from the press; a code is made only when the request has none. Each request in the portal now names its product (`productId`).
