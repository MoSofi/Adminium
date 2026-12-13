---
'@adminium/server': patch
---

Received mail is now read in a separate, limited worker thread: plain text only, any charset, quoted history trimmed in eight languages, Adminium's own reply addresses and links taken out of the stored text, the sender's authentication results checked, and bounce and complaint reports read for the mail they are about.
