---
'@adminium/server': patch
'@adminium/meta': patch
'@adminium/dashboard': patch
'@adminium/i18n': patch
---

Mail read from a mailbox can now have its sender confirmed. Over IMAP, "Send a test" learns the name the mailbox's own server writes its `Authentication-Results` under, and that server's DMARC verdict is believed from then on. A mailbox signed in with Google is judged by Gmail's own checks. One signed in with Microsoft is judged by Microsoft 365's own checks, on mail Exchange marked as coming from outside the organisation. A mailbox's page shows whose checks apply under "Sender checks".
