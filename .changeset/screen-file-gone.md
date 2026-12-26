---
"@adminium/app-kit": patch
"@adminium/server": patch
---

A page left open while an app is updated no longer goes white. The shared app kit has a boundary for its screens (`@adminiumjs/app-kit/screens`): when a screen's file is gone, it says so in a sentence with "Load again", in eight languages, and loads the page anew by itself at most once in ten minutes and twice a day for one file, and only when the server answers: a till whose server restarts stays where it is. The dashboard does the same. It called such a page offline before, with the connection in order. The page of an add-on that was updated in the meantime finds its new file by itself.
