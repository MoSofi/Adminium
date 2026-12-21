---
'@adminium/server': patch
---

A help desk's web form, a customer's portal reply and a staff reply now refuse a retry key longer than 64 characters, which is all a desk's message keeps. Before, a hand-made call with a longer key failed its write on Postgres and MySQL with an error, and was kept whole on SQLite.
