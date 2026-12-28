---
'@adminium/server': patch
---

An app's update that only adds or changes who recorded a payment (`recordBy`) no longer switches the app's online payments off. The same goes for memberships where only what the app is told changed. An update that changes where money goes, or what is sold, still switches them off until somebody has looked.
