---
"@adminium/server": patch
"@adminium/manifest": patch
"@adminium/public-client": patch
---

A signed-in member can filter, search, sort and count the lists they read: the posts of the spaces their plan covers, their own orders, the lines of those orders. An app says so on the entry with the words a catalogue already uses (`filterable`, `searchable`, `orderable`, `count`), at level "verified". What a member asks is added to what they may read, so a filter, a search or a count says nothing of a row or a column they may not see, and an ended membership is refused before the question is read. In the public client, `list()` now answers the `count` of a list that has one; it used to hand the whole reply back as one row.
