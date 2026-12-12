---
"@adminium/server": patch
---

**The payment panel shows each payment on the shop's own day.** An app whose payments table keeps only the moment a payment was paid showed the day that moment fell on in UTC, and on SQLite the day on the server's own clock, so a shop away from UTC, or a server set to another zone, saw a payment taken in its evening on the next day or the one before. The day is now the moment on the shop's time zone, on every engine and whatever zone the server runs in, as the payment's write already gives an app's date column. A payment recorded by hand keeps the day typed in a shop at UTC+12 and beyond (Fiji, New Zealand, Kiribati), where it used to be written as the next day.
