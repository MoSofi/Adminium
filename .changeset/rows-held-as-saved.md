---
'@adminium/server': patch
---

Changes to several rows at once, imports and undo hold each row while they write it, as a single save does.

A record saved together with its rows holds them the same way. Where someone else moved one of the rows to another record or removed it meanwhile, nothing is saved and the form asks to be loaded again.

An app file that brings a system email writes it in a language this server keeps no email templates in, too.
