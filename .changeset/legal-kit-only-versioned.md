---
'@adminium/legal-kit': patch
'@adminium/docs': patch
---

**The legal kit's e-mail parts can go only to an order with a version.** `legalEmailParts(source, locale, { onlyVersioned: true })` (and `legalEmailIntro`) send every block only to an order placed under a version of the legal texts, so an order taken before the shop kept its texts with Adminium gets none of them instead of a withdrawal heading over "not written yet". `versionSource()` now names that variable (`order.legal.version` for `versionSource('order.legal')`); a string names another one. Apps no longer edit the blocks by hand.
