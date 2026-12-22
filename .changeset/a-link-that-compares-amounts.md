---
"@adminium/server": patch
---

A link that may only name a row with the same amount takes the right amount on PostgreSQL and MySQL. It compared the two as text, so `120.00` was not `120.0000` and every amount typed was refused. Amounts are now compared as numbers, every digit of them; a number kept as text, such as a member number, is still compared as text.
