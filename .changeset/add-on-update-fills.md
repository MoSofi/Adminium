---
"@adminium/server": patch
"@adminium/meta": patch
---

Fixed: an add-on's update left the columns it newly works out empty on the rows that were there already, until each row was next saved. In Inventory that was "To order" and "Not covered" on stock nobody had moved, and in Offers when a member last swapped points. Adminium now works them out right after an update, and when an add-on you had removed is installed again over the data it kept. What earlier updates left empty is put right once, by itself, when Adminium starts. No other value changes, no date of change moves, and nobody gets a message because of it. In a large shop it goes on in the background for a while, and you can work meanwhile.
