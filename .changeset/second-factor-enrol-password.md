---
"@adminium/server": patch
"@adminium/dashboard": patch
---

Setting up a second factor asks for the password: `POST /api/v1/auth/2fa/enroll` takes `{ password }` and answers `401` without the right one. A role that needs a second factor grants nothing until one is set up, so the set-up must not be open to a session alone. The dashboard's Security page asks for the password before it starts.
