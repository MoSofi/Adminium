---
'@adminium/public-client': patch
---

`client.desk`: a support desk's customer side from a page. List the asker's requests and read one's public thread (`null` for one that isn't theirs), reply, mark solved, reopen; send the web form (a guest's human check is solved here, and a refusal the desk names comes back as `{ ok: false, reason }`); ask for the confirm mail again or take the request back; peek at and press a confirm link; ask for a new personal link; search the help centre and read its popular articles.
