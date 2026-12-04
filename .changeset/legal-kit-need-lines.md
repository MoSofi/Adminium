---
'@adminium/legal-kit': patch
'@adminium/docs': patch
---

**An app can say what its legal texts still need, in Adminium's own words.** `legalNeedLines(needs, locale)` turns the needs Adminium reads out for an install into a heading, a line per missing text (legal notice, privacy notice, terms, withdrawal information), one when no business is named and one when earlier texts were not copied yet, and "Write them in Adminium: Studio › Legal texts.", in all eight languages: the words of Adminium's own Studio card, so an app's desk and Studio agree. `null` when nothing is needed.
