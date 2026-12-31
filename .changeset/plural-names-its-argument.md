---
"@adminium/i18n": patch
"@adminium/server": patch
---

Fixed: a translation that writes the number inside a plural as `{count}` instead of `#` was refused with "must stay a plural placeholder". Both ways of writing it are taken now, in Adminium's own translation editor and in an add-on's translation files.
