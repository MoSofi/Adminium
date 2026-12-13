---
'@adminium/server': patch
'@adminium/dashboard': patch
'@adminium/meta': patch
'@adminium/i18n': patch
---

**Settings → Mailboxes: connect a mailbox and Adminium reads its mail.** Give an address and its password (or app password) and the server tests the connection step by step: find the server, open a secure connection, sign in, open the inbox, read the newest message. Nothing is saved until every step passes, and a refusal shows the mail server's own words and what to do. The incoming server is guessed for Google, Microsoft 365, iCloud, Yahoo, QQ Mail and 163 Mail, with how to get each one's app password. Adminium only reads, over TLS on port 993 or STARTTLS on 143, and only the inbox: nothing in the mailbox is marked, moved or deleted. Mail is read from the moment a mailbox is connected, and an app you choose reads it; until you choose one it stays in the mailbox. If the mail server renumbers the mailbox, or nothing read it for over a week, reading stops and you choose to start from now or bring the waiting mail in. A mailbox that stops receiving mail tells whoever manages the server's settings after ten minutes. "Send a test" checks that mail sent to the address arrives, and whether a plus-address of it does too. Mailboxes are managed under the server's settings right, are off on a trial server, and are left out of a full export, since they hold a password.
