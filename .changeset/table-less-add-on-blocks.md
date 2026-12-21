---
"@adminium/server": patch
---

An add-on that declares an app's block (`roles`, top-level `pages`, `seeds`…) but no `requiredSchema` installs again: its install stopped at the writers stage with 409 `ADD_ON_INSTALL_INCOMPLETE` ("Cannot read properties of undefined (reading 'tables')") since 0.3.18.
