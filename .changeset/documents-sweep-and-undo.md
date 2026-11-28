---
'@adminium/server': patch
'@adminium/widgets': patch
---

**Three smaller changes.** Installs that set `retention.documentsDays` will see issued documents older than that period lose their stored file in the nightly sweep; the document's row and number stay, a held person's documents keep their file, and the default keeps everything. A refused undo, of a record or of an assistant run, no longer uses up its token: the owner and permission are checked first. And thirteen chart widgets keep their labels and figures on the card in right-to-left languages.
