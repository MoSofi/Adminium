---
"adminium": patch
"@adminium/server": patch
"@adminium/dashboard": patch
"@adminium/i18n": patch
"@adminium/add-on-contracts": patch
---

Emails and pages name the same hour. A new database takes the server's own time zone, which in a container is UTC. While nobody has set it and it is not the time your browser shows, Getting started asks which time your customers read, with your browser's time zone as the suggestion. An add-on's own pages are told the time zone of their database, and whether it is only the server's guess (`useAccess().timeZone` and `timeZoneGuessed`).
