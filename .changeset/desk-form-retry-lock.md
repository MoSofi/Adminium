---
'@adminium/server': patch
---

Two presses of a help desk's web form with one retry key from two addresses at once now make one request, and both are answered with it. Before, the second failed on the message's unique key on Postgres and MySQL.
