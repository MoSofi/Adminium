---
"@adminium/server": patch
---

An app with a film or sound column of more than 100 MB can be installed. Its manifest was accepted, but the install stopped halfway and left the app's tables behind. An app with such a column now asks for Adminium 0.4.11. The server's own `files.maxBytes` (200 MiB unless you raise it) still holds every film.
