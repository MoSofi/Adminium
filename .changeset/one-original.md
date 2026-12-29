---
'@adminium/add-on-contracts': patch
'@adminium/manifest': patch
'@adminium/meta': patch
'@adminium/i18n': patch
'@adminium/public-client': patch
'@adminium/server': patch
'@adminium/dashboard': patch
'@adminium/docs': patch
---

Documents: an add-on can make the document of an issued row once as its original, of what the records say at the moment the row is issued, whichever way it is issued. Whether a row has one is decided at that moment, by the add-on's settings as they stand: switching originals on or off later changes nothing for a row already issued. That file is handed out from then on, also after a payment or a changed address, to the person the row was issued to, whom the app names (`documents[].issuedTo`, or the one `claimedBy` column its customers are found by); nobody else gets it or a copy, on their page, by a link or by email, and what cancels the original names whom that one named; `copy: true` draws the row as it stands today beside it. An original that is held back says why, is made once the missing detail is filled in, and is kept for the years the law asks for. An add-on can say which number a document prints, and the register then says the same one. The number of an original is never given to another record, also once its record was deleted; sample documents give theirs back with the sample. When an older backup of Adminium's own database was put back, a document whose original went with that says so, and the owners get a notice.
