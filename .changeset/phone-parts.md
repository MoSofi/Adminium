---
"@adminium/add-on-contracts": patch
"@adminium/manifest": patch
"@adminium/server": patch
"@adminium/dashboard": patch
"@adminium/i18n": patch
---

An add-on's console pages can draw a map with a route and pins to move (`MapView`), take a signature (`SignaturePad`) and photos (`PhotoInput`), and send an offline queue's saves (`useQueueSession`). Signing out asks first while such a page still holds saves that were never sent. An add-on whose pages show maps says `"maps": true`, and its install asks whether maps are shown, as an app's does.
