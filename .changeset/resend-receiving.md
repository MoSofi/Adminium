---
'@adminium/server': patch
'@adminium/dashboard': patch
'@adminium/meta': patch
'@adminium/i18n': patch
---

**Settings → Mailboxes → Resend address: receive support mail through your own Resend account, with no DNS changes.** Paste a Resend API key with full access (a key that may only send is refused with what to do), give the address Resend receives at, and have your usual support address forward to it; Gmail's forwarding confirmation code shows up on the page, and only from Google. Mail is read from the moment the key is saved, oldest first, as the exact message Resend received, with what Resend's receiving server found about its sender put in front; the mail reader believes that line, and only it, for how far the sender can be trusted, and a copy a sender wrote into their own mail is taken out first. On a server Resend can reach over https, Adminium registers a signed webhook so mail is read the moment it arrives; anywhere else, including the desktop app, it checks every minute. The webhook only says that mail arrived: nothing is taken from it, and a webhook whose signature does not match, or that was sent more than five minutes ago, is refused. Until an app reads the mail, it waits at Resend, which keeps received mail for 30 days; mail that waited three weeks tells whoever manages the server's settings, as does Resend failing for ten minutes. Removing the address deletes the webhook Adminium registered and forgets the key; the mail Resend received stays in your Resend account. Resend is off with network features, and on a trial server.
