---
'@adminium/server': patch
'@adminium/dashboard': patch
---

Received mail now has a place on the server, ready for the mail sources that come next. Each mail is kept exactly as it arrived; one over 256 KiB is kept sealed in your file storage instead of the database and removed with its record. Mail that could not be read is listed, with the sender masked, under Settings for whoever manages settings, who can read it again or set it aside. A failed mail that names no sender keeps its body a week. Erasing a person now finds the mail they sent by their address, and the Privacy page's Keeping list shows received mail once a mailbox is connected or mail is stored.
