---
"@adminium/manifest": patch
"@adminium/meta": patch
"@adminium/server": patch
"@adminium/dashboard": patch
"@adminium/i18n": patch
---

An add-on can put a shared tablet at the door (`pinDoors`): people without an account touch their name, type a PIN they chose themselves and clock in. A lead connects the tablet with six digits and gives out start codes. A wrong PIN is noted for the lead instead of being lost, a tablet somebody guesses on tells nobody whether a PIN was right, and taps made without a signal, or while the add-on is being updated or doesn't answer in time, arrive later with their own time. When a tablet is ended, what it still held waits for the lead, who can close all of it at once; taps that fit somebody's planned time are marked and stay to be looked at. The tablet's page opens again without a signal, with the names it read last. The table the taps go into may be one that only a role naming it reads (`access: 'named'`).
