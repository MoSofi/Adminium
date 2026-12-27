---
'@adminium/add-on-contracts': patch
'@adminium/i18n': patch
'@adminium/meta': patch
'@adminium/server': patch
---

Disconnecting an account for the books now ends the access at the bookkeeping service too: the service is told which app is asking, as it requires. If it doesn't confirm, whoever manages the server is told to remove the app there by hand, and where. Calendars are disconnected as before.

If a setting in the bookkeeping service has to be changed first, sending waits, says so once, and goes on by itself when it is right.
