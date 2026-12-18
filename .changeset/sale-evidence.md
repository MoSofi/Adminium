---
'@adminium/server': patch
'@adminium/manifest': patch
'@adminium/meta': patch
'@adminium/add-on-contracts': patch
---

Sale evidence from the payment service (plan 92 LA16). The payment contract may say the country the service knows the payer by (`paidWith.country`: a card's issuing country, a PayPal account's) and the fee it kept (`CheckoutState.fee`). Adminium keeps both on the payment and writes them to the app's payments table where it names `payments.country` and `payments.fee`, columns no one else fills: a third party's word on where the buyer is, for EU VAT, and the fee line a ledger needs.
