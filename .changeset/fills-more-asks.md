---
"@adminium/server": patch
"@adminium/dashboard": patch
"@adminium/i18n": patch
---

An update that lets visitors do more through a public endpoint they already use now asks first, whatever the more is. Until now it asked for a column shown, a method added and a looser filter. Now everything in an entry that changed and is not known to be narrower counts, words a later version brings included: a column they could not write before, a value they may set, a check, a limit or a sign-in that is dropped, a file they may open. The running version goes on as it is until somebody who may manage API keys allows it. A value Adminium sets on a new row by itself counts like one a visitor could send. Entries are compared by what they say and not by their place in the file, so a new entry put in before others asks for itself alone. The card says what would be opened in one sentence for each table, such as “In “orders”, visitors could also fill in legal version and set status to paid”.
