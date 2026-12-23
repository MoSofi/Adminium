---
"@adminium/server": patch
"@adminium/manifest": patch
---

A mail or a text that carries a status page's link can say `"orWithout": true` in `outbox.statusLinks`. It is then also sent where nobody could open the link, such as from a server only the shop's own network reaches, with the link left out and its row saying so. A message to another address, about a row that is gone or for a page that is off or closed is still not sent, nor is one whose words need the link, which the manifest check warns of.
