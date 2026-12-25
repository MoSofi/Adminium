---
"@adminium/server": patch
"@adminium/dashboard": patch
"@adminium/i18n": patch
---

A busy computer no longer makes a save fail that goes through an add-on. Adminium gives an add-on's code a limited time to answer; it now counts the time the code computes and not the time the computer makes it wait, and asks a second time before it gives up. Where the add-on says a row may be saved without its answer (a stock item that may go below zero), the row is now also kept when the add-on fails to answer, not only when it is switched off. Adminium asks again for such rows by itself, in order and each once, also after a restart and with several servers. Studio → Add-ons shows which rows wait and why, with a button that asks at once.
