---
"@adminium/server": patch
"@adminium/manifest": patch
"@adminium/meta": patch
"@adminium/dashboard": patch
---

A total can add a tax up by its rates: `rollup.percentBy` puts an invoice's lines together by rate and rounds each rate once, so three lines of 33.33 at 19 % come to 19.00 and not 18.99.
