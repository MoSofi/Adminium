---
"@adminium/server": patch
---

`adminium new` writes `ADMINIUM_PUBLIC_API_ORIGINS=self` into a new project’s `.env`, so an app’s customer side works with `adminium start` as it does with `adminium dev`. Projects you already have are not changed.
