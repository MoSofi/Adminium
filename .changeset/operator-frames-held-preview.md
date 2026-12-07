---
'@adminium/server': patch
---

**The operator can show a held skin inside its own admin page.** A new setting, `ADMINIUM_OPERATOR_ORIGIN`, names the operator's admin page. That one origin may frame a held package's preview on `ADMINIUM_PREVIEW_ORIGIN`, so the person who checks the package sees the shop wearing it before they pass or refuse it. Only that app's customer pages, asked with the preview's cookie, may be framed there; the Designer's preview and every other page keep their framing as before. A preview ticket spent inside a frame now gets a cookie that works there (`SameSite=None; Secure; Partitioned`). Unset, nothing changes.
