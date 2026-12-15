---
'@adminium/server': patch
'@adminium/manifest': patch
---

A row staff make for somebody new can now make its person. An app entry that finds its person by address (`publicAccess[].identity`) may add `"staff": true`. A row staff then make on the dashboard's own form, with the person's link empty and an address nobody has, makes a new person with that address and the `fill` columns, and is linked to them, as a guest's would be. A walk-in booked at the desk is then asked for a review like a guest. An address already on file, in any case, links nobody, so a typo never hands a stranger's account the row. The word needs Adminium 0.4.0-rc.10.
