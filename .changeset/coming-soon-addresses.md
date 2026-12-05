---
'@adminium/server': patch
'@adminium/dashboard': patch
'@adminium/meta': patch
'@adminium/i18n': patch
'@adminium/public-client': patch
'@adminium/docs': patch
---

**A customer address can be "coming soon".** Each customer surface (an install's customer side, or one of its surfaces) now has three states in Studio: live, coming soon, closed. While it is coming soon, every public door of the address (its domains, its `/apps/<key>/customer/` address, the install's pay pages, the public API asked from anywhere else) answers a plain page drawn by Adminium with the business's name, the workspace logo, the owner's message, the opening day and links to the legal notice and privacy texts it serves from the legal-text store; the app's own pages are not loaded. Anything that is not a page load gets `404 SURFACE_COMING_SOON`; everything is `no-store` and `noindex`. Inbound payment webhooks, a checkout already begun, staff test payments, the mail door and sign-in callbacks keep working, and the operator's hold, a trial's end and anything switched off win as before. **Preview the site** gives a person with the app's staff access a one-use link that opens the shop on that one domain, for that one surface, for at most four hours, with a bar saying it is a preview and that orders placed are real; it ends on sign-out or when the access is taken away. The state lives in a setting of its own (`surfaces.comingSoon`), so a server older than 0.3.90 simply serves the address live.
