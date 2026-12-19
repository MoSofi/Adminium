---
"@adminium/server": patch
"@adminium/meta": patch
"@adminium/add-on-contracts": patch
"@adminium/dashboard": patch
"@adminium/i18n": patch
---

Adminium Studio for add-on pages: with `ADMINIUM_STUDIO_URL` set (and `ADMINIUM_STUDIO_KEY`, or the AI gateway's token while the gateway has Studio's origin), `GET /api/v1/ai/studio/presets`, `GET …/credits`, `POST …/runs` and `GET …/runs/:id` forward a person's runs to Studio, behind the new right "Make content with AI" (`ai.make`, Admin and Super Admin; backfilled on existing installs). Only the record columns a preset reads leave the server, as the person reads them, and pictures only cleaned; the pictures Studio makes are kept as the person's own unattached files, marked as made with AI. The data kit gains `studio` (`available`, `presets()`, `credits()`, `run()`, `poll()`), absent on older hosts. Unset, Studio is off: the routes answer 404 `STUDIO_OFF`.
