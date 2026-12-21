---
"@adminium/manifest": patch
"@adminium/meta": patch
"@adminium/server": patch
---

An app can have its dated rows made from a weekly timetable (`timetable` on a table): one class a slot a week, so many weeks ahead, on the venue's clock. Classes to come move with their slot, one changed by hand is left alone column by column, one somebody is in is never deleted, and a cancelled one never comes back. A class that cannot be made is written down and tried again. When booking opens and until when a cancel is free is worked out on every class from the nearest rule. A dry run of a slot's or a closure's save says what would happen to each class.

A change that moved a row's time and the places others book in it, in one save, no longer fails on a table whose rows take a teacher or a room.
