---
"@adminium/server": patch
"@adminium/i18n": patch
"@adminium/public-client": patch
---

An app no longer says "look in your mail" when no sign-in link can be sent. Where an app has no public address yet, asking for a link was answered as if one had gone. It now answers `503` `PUBLIC_CODE_UNAVAILABLE`, as it did with no mail service set up, and the same for every address, so it says nothing of who has an account. Super Admins get a notification that says what is missing, at most once a day for each app.
