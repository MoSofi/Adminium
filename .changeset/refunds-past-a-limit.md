---
'@adminium/manifest': patch
'@adminium/meta': patch
'@adminium/server': patch
'@adminium/i18n': patch
'@adminium/dashboard': patch
---

Payments: a refund that really happened is always written on the payment it belongs to. Until now an app's own rule could refuse it for good, for example a limit on how much may go back, or a till that lets nobody change a payment once its ticket is closed: the refund was then shown as "not written yet" and tried again without end. Such refunds are now written by themselves after the update. The same goes for a refund that fails after it was done: the payment counts as paid again, even if its invoice was voided meanwhile or the client paid another way. Two refunds of one payment that are done in the same moment are both counted, and a refund row of an app never goes back from "done" to "pending". Where more went back than the app allows, because money was already given back by hand, the refund is shown under Payments for a person to look at. Adminium now also asks the app's limit before it sends a refund: where nothing is left, nothing is sent, and it says how much was paid, how much went back already and how much still can. An automatic refund that is kept back this way becomes a refund owed, with the same figures. People and apps stay bound by the same rules as before. The message "That is more than the balance." is now shown in the reader's language, with what is left. The check of an app's manifest advises against mapping `refunded` for a payable whose refunds are rows of the app's own: a new app maps `refundedElsewhere`, which does not count them twice, and one already in use keeps `refunded` and never adds the rows Adminium sent to it.

If a refund failed after it was done, and the invoice had been voided or the client had paid again meanwhile, the payment went on saying "refunded". Payments that already stand wrongly are put right by themselves after the update. We found this in Client Portal, Clinic Desk, Hotel Reservations, Online Shop, Online Ordering and Bookings.

**Check after the update:** if you typed in a payment by hand to make up for such a wrong figure, void it, or the money counts twice. Open Payments, look for failed refunds, and check the invoice, appointment, order or stay each one belongs to.

Known limit: in an app that keeps its own list of refunds, a refund may go on saying "pending" there although it is done. This could happen when two things arrived in the same moment, and no longer does; rows that already say so are not changed by this update. Payments shows how the refund really stands.
