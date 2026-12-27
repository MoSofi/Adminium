---
"@adminium/server": patch
---

- An invoice, a receipt or a statement is in the currency its record is paid in, as the app says it, and no longer only in the one of a column called `currency`. A receipt takes the currency of the record it is for.
- **Changed:** a document of a record without any currency, on a connection with no currency set, no longer shows its amounts in US dollars: they carry the plain sign `¤` or `XXX`. Set the connection's currency to print yours.
