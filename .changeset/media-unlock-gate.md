---
"@adminium/server": patch
---

A row a code unlocks counts as gated for media: it hands out no anonymous media link, which would play without the code and on after it changed. An operator endpoint with `unlock_by` and `media` is refused.
