---
"@adminium/server": patch
"@adminium/dashboard": patch
"@adminium/meta": patch
"@adminium/i18n": patch
---

A server can be run as a public demo (`ADMINIUM_DEMO_MODE=on`): whoever signs in gets a copy of the prepared database of their own, which is deleted within a day. The setup is locked and records can be changed; no email, text or webhook leaves the server, and what it would have sent is shown in an Outbox. Needs PostgreSQL.
