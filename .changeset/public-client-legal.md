---
'@adminium/public-client': patch
'@adminium/docs': patch
---

**The public client reads an install's legal texts and knows their refusals.** `client.legal()` reads the newest published version and `client.legal({ version })` one by its number; `config().legal` is typed. An order refused because the legal texts changed while the page was open now arrives as `LEGAL_VERSION_MOVED` (with `error.legalVersionMoved.latest`, the newest number) and a change of an order's version as `LEGAL_VERSION_FIXED`; before, both arrived as `PUBLIC_UPSTREAM_UNAVAILABLE`, which reads as "try again later". The review refusals `PUBLIC_REVIEW_DONE` and `PUBLIC_REVIEW_NOT_YET` are known too.
