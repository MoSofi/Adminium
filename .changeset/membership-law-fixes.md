---
"@adminium/server": patch
"@adminium/meta": patch
"@adminium/legal-kit": patch
"@adminium/public-client": patch
"@adminium/dashboard": patch
---

Memberships meet two consumer laws. The public cancel page asks what § 312k BGB asks: the type of cancellation (ordinary, or extraordinary with its reason), the name and address, the plan, and the end day (the earliest possible unless a later day is named). `cancelForm` takes `kind`, `reason` and `endsOn`, and answers `receivedAt` and what was sent, so the page can show it to save; the receipt quotes it all back. A later day ends the membership at the first period's end on or after it (a pay link renews until then, `ends_on`); an extraordinary cancellation ends at its earliest end meanwhile; Super Admins are told the reason, and other payment managers only that a request waits for the owner. The receipt asks the member not to send a doctor's note or name an illness by e-mail. Legal-kit adds `CANCEL_PAGE_WORDS` ("Verträge hier kündigen", "jetzt kündigen") and `checkCancellation`. For memberships made from 1 January 2027 the UK subscription rules apply when the shop country is the United Kingdom, or as the Memberships settings say (`ukRules`): Adminium sends the end-of-contract notice on every cancel and withdrawal, and a reminder before a trial with a card is first charged; `available()` answers `ukRules`, and each plan's `minimumTotal` and `reminderDays` for the join page's key information. Meta wave 0232.
