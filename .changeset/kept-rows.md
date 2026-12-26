---
"@adminium/server": patch
"@adminium/dashboard": patch
"@adminium/i18n": patch
"@adminium/manifest": patch
"@adminium/public-client": patch
---

A busy computer no longer makes a save fail that goes through an add-on. Adminium gives an add-on's code a limited time to answer; it now counts the time the code computes and not the time the computer makes it wait. Where the add-on says a row may be saved without its answer (a stock item that may go below zero), a row staff save is now also kept when the add-on fails to answer, not only when it is switched off. Adminium asks again for such rows by itself, in order and each once, also after a restart and with several servers. A guest's order that the add-on fails to answer is refused as before, and an order too large to be judged is refused with a sentence that says so; neither takes the add-on away from anybody else, nor does a payment or an automation that moves such an order on. What was taken can always be given back. Where the shop's settings say that staff may not hold more than there is, an order nobody could judge is refused for staff too. A stock count has the waiting rows worked out first, or says that they still wait; a row that gets no answer holds it up for 15 minutes at most. Studio → Add-ons shows which rows wait and why, tells Super Admins at once when an add-on is switched off for an app whose rows wait, and lets them have a row worked out or close it.
