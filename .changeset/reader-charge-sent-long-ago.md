---
'@adminium/server': patch
'@adminium/dashboard': patch
'@adminium/meta': patch
'@adminium/i18n': patch
---

An amount sent to a card reader whose answer was lost is no longer sent again after more than 20 hours, for example when the server was off for days: the payment service remembers a request for about a day only, so the amount could have appeared on the reader a second time. The charge is then closed as "No answer", never as if nothing had been taken. The reader and the record are free again, and the people who manage payments are asked to look at the payment service first, because the card may have been charged. If the answer still comes later, a card that was charged is recorded once, and the mark goes; otherwise the amount is taken off the reader.

Within the 20 hours the same request is repeated less and less often, up to once a minute, and it keeps its tip setting. A charge whose reader went offline, or whose job was lost when the server stopped, no longer blocks its reader for good.
