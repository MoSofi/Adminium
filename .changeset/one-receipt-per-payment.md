---
"@adminium/server": patch
---

A buyer gets one receipt per payment. An app may say it mails its own receipts, and Adminium sent its receipt as well, so a paid online order brought two. Adminium now leaves its own out when the app has really queued an email about that payment, a membership's period included. When the app has none for it, or its email is switched off, has no address, or does not go after all, Adminium's receipt goes out, so nobody is left without one.
