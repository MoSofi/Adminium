---
'@adminium/meta': patch
'@adminium/server': patch
'@adminium/dashboard': patch
'@adminium/public-client': patch
---

Each legal text now says which language it is written in. In **Studio → Legal texts**, "Written in" names the language of each text (a German legal notice on an English site, say). Picking a language alone is a change that **Publish** turns into a new version, and Preview marks the text up in that language. The public legal read (`GET /api/v1/public/legal`, `client.legal()`) returns `language` with each text, as a language tag such as `de-DE`. A customer page can tell a reader whose language differs which language the text is in, and mark it up with `lang`. A text published before this change, or with no language picked, reads as the server's own language. The server's legal notice and privacy notice carry their language into every install that uses them. A published version keeps the language it was published with.
