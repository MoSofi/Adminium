---
'@adminium/server': patch
'@adminium/dashboard': patch
'@adminium/meta': patch
'@adminium/i18n': patch
---

An amount sent to a card reader whose answer was lost is no longer sent again after more than 20 hours, for example when the server was off for days: the payment service remembers a request for about a day only, so the amount could have appeared on the reader a second time. The charge is then closed as "No answer", never as if nothing had been taken. The reader is free again, and the people who manage payments are asked to look at the payment service first, because the card may have been charged. Until one of them has marked it as checked, no other charge for that record goes to a card reader. If the answer still comes later, a card that was charged is recorded once, and the mark goes; otherwise the amount is taken off the reader. If somebody had marked it as checked by then, a late payment is not recorded by itself, because it may be written down by hand already: it is shown as "not recorded" for a person to look at.

Within the 20 hours the same request is repeated less and less often, up to once a minute, and it keeps its tip setting, also when the server stopped in the middle of the first one. An amount that was cancelled at the till, or that the record no longer asks for because it was paid another way, no longer waits on the reader for the next customer: it is taken off as soon as the payment service answers, and a card charged before that is recorded.

A charge that the payment service refuses for good, for example because of its currency, ends at once and frees the reader. A charge on a reader that never comes back is asked about less and less often, and after a day it is handed to a person in the same way, so it no longer blocks its reader for good. Only the hours the server ran count for that day, so this also works where the server is switched off every night.

A till reads two more things from a charge without an answer (`GET /payments/terminal/charges/:id`): `checked: true` stands beside `unanswered` once somebody has marked it as checked, and a late answer that the amount was taken off the reader comes back as `cancelled`, no longer as `failed`.
