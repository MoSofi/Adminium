---
'@adminium/server': patch
'@adminium/meta': patch
'@adminium/dashboard': patch
'@adminium/i18n': patch
---

Settings → Email can send this server's mail (password resets, receipts, every app's mail) through a Microsoft or Google sign-in instead of an SMTP password, through the same app as the mailboxes: a sign-in of its own that may only send (`Mail.Send`, `gmail.send`), with mail going out through Graph `sendMail` or the Gmail API, which keeps working where Microsoft switches SMTP AUTH off. The Microsoft 365 password warning now points to it. An ended sign-in tells the settings managers and is mended by signing in again.
