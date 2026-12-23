---
"@adminium/add-on-contracts": patch
"@adminium/dashboard": patch
"@adminium/i18n": patch
"@adminium/server": patch
---

Staff can change the plan of a member whom a payment service bills: the change is booked at the service for the next renewal, as the member's own change is. Before, it was always refused as if the service were away. Where the member must approve the change at the service (PayPal), nothing is booked and staff are told to ask them. A change taken back leaves the member at the price they pay, not at the plan's price of today, and previewing an upgrade no longer makes a price at the service.

A member moved to a plan's new price is charged it from the day they were told, at a bank-debit service too. A payment add-on may say how many days before a renewal it makes its charge (`priceChangeLeadDays`, 3 to 28, else 3), and the new price reaches it that early, but never so early that a renewal before that day takes it. The member's price on record stays the old one until a period at the new one is paid. If a charge was already made at the old price, the day moves on to the next renewal, and the membership is no longer marked for a person to look at.
