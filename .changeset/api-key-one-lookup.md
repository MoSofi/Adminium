---
'@adminium/server': patch
---

A request with an API key now looks the key up once and writes its last use at most once a minute. Before, the key was read twice on every request and its last use written each time.
