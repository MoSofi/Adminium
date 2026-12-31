---
"@adminium/server": patch
"@adminium/meta": patch
"@adminium/add-on-contracts": patch
"@adminium/dashboard": patch
"@adminium/public-client": patch
---

An e-invoice's XML is a file of its own. An add-on that draws invoices can hand it over beside the PDF of an original: it is kept as long, can be downloaded on the record and by the customer it was issued to, and goes with the email, alone or beside the PDF, as the add-on says for each customer. Originals made before this version have no XML and get none later. A drawn file far larger than any document (25 MB for a PDF or a page, 10 MB for an XML) is refused with its size, and nothing of it is kept.
