---
"@adminium/server": patch
"@adminium/dashboard": patch
"@adminium/i18n": patch
---

`publicAccess: true` in a project's `adminium.config.ts` is now the yes for what an app asks for when it is first given public access, and not for whatever a later version adds. Nothing that is open today closes. When a deployed app asks for more (a new entry, a column shown or filled in, a check dropped), it is put in with what was allowed going on as it was, and the start log lists what waits. An entry that another one replaces in the same deploy goes on under its old terms until then. One that is taken out closes at once, and so does one whose replacement cannot be told or whose sign-in the new version no longer has. The log and the app's page name each closed entry and say why. Allow it on the app's page under Public access, or put the short code the log prints for exactly that list into `apps.<key>.publicAccessCode` and start again. If your config says `publicAccess: true`, look at the start log after a deploy that changes `access.json`: a form's new field is refused to visitors until you allow it. The start log now also lists what the first install opened.
