---
"@adminium/manifest": patch
"@adminium/server": patch
"@adminium/dashboard": patch
---

**An app can declare a support desk.** A ticket table's `desk` word names the desk's lists (agents, teams, inboxes, topics, tags, saved replies, rules, targets, hours, closed days, settings) and the tables kept with each ticket (its thread, notes, files, Cc's, clocks, history, held mail and its customers). It needs Adminium 0.4.0-rc.3 or later, and the check refuses a desk whose tables, columns, states or rules differ from the fixed shape. Only the desk itself writes a ticket or a kept row: every other write, the Super Admin's included, is refused with `DESK_DOOR_ONLY`, and only an app's own sample rows get in beside it. An app's roles can be given six rights at the desk (`desk:@:assign`, `merge`, `release`, `macros`, `reports` and `settings`), which the install check lists and an update that adds one asks about. The manifest package also carries the desk's working-time clock, which counts working minutes in the desk's own time zone across daylight-saving changes and closed days.
