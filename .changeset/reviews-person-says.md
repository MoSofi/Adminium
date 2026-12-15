---
'@adminium/server': patch
---

A review can now carry its person's own say. Where the review word's `publish` asks the person (`mayPublish`, `showAs`), a page may send `mayShow` and `showName` with the review, through the row's own review and through a mail's review link. That say decides whether the review may be published and whether it shows the person's name, whatever the row said before. It is written to the columns those paths end at, in the same transaction as the take. Publishing now re-reads the person's yes on the row, so a review is not published if it was taken before the page asked, or if its person took the yes back. A page that sends neither works as before: the row decides.
