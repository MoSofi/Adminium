---
"@adminium/server": patch
"@adminium/manifest": patch
---

Fixed: invoices without tax in the books. Since 0.4.22, an invoice marked "Reverse charge" or "Exempt" as a whole was held back with "the lines of the invoice do not add up to its sums" when its lines still had a tax rate. After the update Adminium looks at each of these again within about an hour. Where invoices go to the books by themselves, it then goes by itself. Where you say yes to each, it waits for your yes. One you left out stays out: put it back only if you have not entered it by hand. If you entered one by hand, leave it out before you update.

One thing the update does not mend: an invoice with a line that has a reason for no tax and still shows a rate may be in your books already with that line as a sale at 19 % (or your rate) with no tax. The total and the tax are right, only the kind of sale is wrong. To find them, look in the app for invoices since you began to send them to your books that have a line with both a reason for no tax and a tax rate above 0. In your books, move the net amount of that line from the taxed sales to the tax-free sales, and do the same in a credit note for that invoice. If a tax return for that month has gone out, check the taxed sales in it. New invoices go to the right place.

For add-ons: an invoice shape can say that its tax is worked out once for each rate (`lines.taxBy` in `books.document`).
