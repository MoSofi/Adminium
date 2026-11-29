---
'@adminium/server': patch
'@adminium/manifest': patch
'@adminium/meta': patch
'@adminium/i18n': patch
'@adminium/widgets': patch
'@adminium/docs': patch
---

**HR's absence-by-team report, behind the app's own switch.** The leave word can name a yes-or-no setting (`absenceByTeam`): while it is on, HR can read the days taken by each team over a period of up to a year. While it is off, or when no setting is named, the report is refused, and the Overview's figure by team says "Switched off" instead of a number. A manifest that names the setting needs Adminium 0.3.81 or later.
