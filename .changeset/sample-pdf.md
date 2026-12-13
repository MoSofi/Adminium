---
"@adminium/manifest": patch
"@adminium/server": patch
---

**A sample can ship a PDF.** A sample's `assets` may now include a `.pdf`, and a row may give it to a column of one download whose `accept` names `pdf`, such as a help article's manual. A sample ships no other file into such a column. The PDF is held to what an upload of it is held to: it must be a PDF by its first bytes, no larger than the column's `maxBytes` or the installation's `files.maxBytes`, and it is stored in the Files library as `application/pdf`, owned by its row. It leaves with the sample. A manifest whose sample ships a PDF needs Adminium 0.4.0 (`sampleData.pdfAssets`), and `adminium app check` asks for that floor.
