---
'@adminium/server': patch
'@adminium/dashboard': patch
'@adminium/i18n': patch
---

Developers can try "connect your account" (a calendar, the books) on their own computer: with `NODE_ENV=development` or `test` and the public address `http://localhost:…`, the provider's sign-in comes back to a browser on that computer, and the page says so. Every other server still needs a public https address.
