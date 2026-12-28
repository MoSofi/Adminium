---
'@adminium/server': patch
'@adminium/meta': patch
---

On MySQL and MariaDB many times are kept on the clock of the server Adminium runs on. When Adminium starts in another time zone than at the last start, its log now says that the times saved before show hours off, and which `TZ` puts them right. The guides on installing, moving and backups say it too.
