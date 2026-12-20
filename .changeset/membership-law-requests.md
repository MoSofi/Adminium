---
"@adminium/server": patch
"@adminium/meta": patch
"@adminium/legal-kit": patch
"@adminium/public-client": patch
"@adminium/manifest": patch
"@adminium/dashboard": patch
---

Memberships finish their consumer-law fixes. A cancellation for a serious reason now waits in Studio → Payments → Memberships as a request that only an owner (Super Admin) reads and decides: accept it (end now with the unused part refunded, or on the day the member asked) or refuse it with a reason; the member is mailed the decision (`membership-cancel-decision`), and the ordinary end stands meanwhile. Staff record a cancellation that came by letter or e-mail on the member panel with the moment it arrived, which sets the end. A membership cancelled on the cancel page is marked so, and its member is mailed three days before the end that signing in keeps it (`membership-form-ending`); the page's new `member` field (the member's first name) tells apart two memberships one person pays for, and a membership whose member row holds the address is matched too. Under the UK subscription rules Adminium also sends the reminder before each renewal the rules name (every six months, every longer renewal, 60 days before a yearly one; `membership-renewal-reminder`) and the renewal cooling-off notice after a yearly renewal or a trial's first charge (`membership-cooling-off`), opens `withdraw` for those 14 days with a pro-rata refund, and holds the app's own mails these replace. Two new settings: a dearer price needs the member's yes (`priceConsent`, by default for a shop in Germany: the price is offered by `membership-price-offer` and moves only once the member calls `memberships.acceptPrice`), and the US second price notice 7 to 30 days before a new price is charged (`usNotices`, by default for a shop in the United States; `membership-price-notice`). `mine()` answers `priceOffer` and `coolingOffUntil`. Meta wave 0235.
