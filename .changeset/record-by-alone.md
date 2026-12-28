---
'@adminium/server': patch
'@adminium/dashboard': patch
'@adminium/i18n': patch
---

An app's update that only adds or changes who records a payment (`recordBy`) no longer switches the app's online payments off. Where it lets more people record payments by hand, the check before the update says so, and afterwards those who manage payments get a notice and the audit log an entry. The same goes for memberships where only what the app is told changed: they stay on. An update that changes where money goes, or what is sold, still switches them off until somebody has looked.
