---
'@adminium/server': patch
'@adminium/dashboard': patch
'@adminium/meta': patch
'@adminium/i18n': patch
---

A refund whose answer from the payment service was lost is no longer simply sent again when the server comes back after more than 20 hours: payment services remember a request for about a day only, so the money could have gone back twice. Adminium asks the service first what it gave back of the payment. If that says the refund was made, it is recorded; if it clearly was not, it is sent once. In every other case the payment is marked "Refund owed", with the advice to look at the payment service first. The payment's page says "No answer" on such a refund, in the reader's language.

The same limit holds for a refund that could not be sent at all, because the payment add-on was switched off or not loaded yet: nothing goes out by itself more than 20 hours after it was asked for, unless the payment service says that nothing was given back. The payment is then marked too, also while the add-on is still away, and says that nothing was sent yet. Whoever presses Refund while the add-on is away is told so, and nothing is kept to go out later.

Before a refund Adminium sends by itself, it also asks the payment service what was given back already, and waits at most ten seconds for the answer. A service that can say and does not answer now is asked again a little later, and nothing is sent on a guess.
