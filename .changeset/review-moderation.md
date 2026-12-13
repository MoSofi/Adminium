---
'@adminium/server': patch
'@adminium/manifest': patch
'@adminium/meta': patch
'@adminium/widgets': patch
'@adminium/dashboard': patch
---

Reviews go out as the app's settings say. The review word's `publish` names how new reviews go out (check each first, publish at once and hold flagged ones, or publish at once) and whether the site shows reviews: while it is off no review and no total is read through the app's keys, nothing can be published, and a review taken then stays private for good. A person's own "you may show my review" and name choice are read too. A filter in eight languages reads every review as it is taken and keeps its reasons as codes (abuse, an address the refusal missed, a phone number, copied words, shouting, abuse in the name), holding a review only in "hold flagged ones"; the business's own e-mail address, domain and phone pass it and the refusal. A review published as it is taken moves the totals in the same transaction, and the reply says whether it was published or waits. Staff read why a review waits, and an Admin or the Super Admin may delete one for good with a reason (`reviews.delete`): out of the totals, a word-free audit entry, and its row never reviewed again. A shown name skips titles, and a name written without spaces shows its first character and "＊＊".

An rc version now orders below its release, so a floor of `0.4.0-rc.4` refuses `0.4.0-rc.3`. A purposed service mail whose stop link cannot be made is not sent. A stamp may say whether an order's customer was proved (`proved`). A dashboard form field's help may be given in each language, and a field may be shown only while another field holds some values.
