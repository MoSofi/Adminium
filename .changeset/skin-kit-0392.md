---
'@adminium/skin-kit': patch
'@adminium/docs': patch
---

**A skin's text reads right in a right-to-left page, the contract button can be pinned under a built-in look, and the page checks run in a browser.** A prop's text drawn by a skin is isolated (`<bdi>`), and a value with no letter (a phone number) runs left to right, so `+44 20 7946 0142` no longer reads backwards in an Arabic page. `contractButtonCss(important, scope)` puts the contract button's pinned rules under an app's own selector, for an app with built-in themes and no skin package. A list slot whose elements don't match a reusable slot's item now says which field is missing. New in `/testing`: `sameFace(a, b)`, two `font-family` values compared as lists. New entry `/testing/dom`: the page checks with no Node module, and `testing/dom.iife.js`, one file a Playwright page adds.
