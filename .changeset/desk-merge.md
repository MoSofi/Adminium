---
'@adminium/server': patch
'@adminium/manifest': patch
---

A help desk merges a ticket into another of the same customer, undoes the merge, splits messages off into a new ticket, and follows up a closed request. Every row a merge moves is written down, so its undo plays them back; the merged ticket's clocks stop, and run on after the undo from the minutes they had. A reply to a merged ticket lands where it went, and goes home with the undo. A desk's shared saved replies, and another person's own, are now its macros right's.
