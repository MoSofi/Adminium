---
"@adminium/server": patch
"@adminium/manifest": patch
---

A spot out of order is no longer counted as a free place. Where a class's room has its spots picked, the class has no more places than spots to stand on that day: it is full when those are taken, at the door, at the desk and for the waiting list, which opens, and books or offers nobody a place that isn't there. When the spot is back in order the list moves on at once. Somebody booked on a spot that breaks keeps their place, and with it one of the spots that work. A booking rule may name a column of the class where Adminium writes how many spots can be used (`spot.usable`), for a page that counts free places itself.
