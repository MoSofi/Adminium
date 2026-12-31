---
"@adminium/server": patch
"@adminium/manifest": patch
---

Books: an app whose orders each say their own tax rate can say so (`ownRate`), and its owner is no longer asked whether all have one. Money given back between a deposit and the sale now takes its part of the sale on the day of the sale; before, that part was only booked with corrections switched on. An app's update that only changes which email is the receipt no longer switches its online payments off. If the owner keeps corrections off and already entered such a part by hand, they should mark it as seen to before updating: a part that was never booked goes by itself, as an addition to the day of the sale. An order with tax and no rate now says so in words of its own.
