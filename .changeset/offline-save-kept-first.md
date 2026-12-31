---
'@adminium/app-kit': patch
---

A save made without a signal is shown as waiting only once the phone really holds it. Until now it was shown a moment earlier, and somebody who closed the page in that moment lost the save. Two quick saves keep their order, and a save that the phone cannot write is no longer shown as waiting.
