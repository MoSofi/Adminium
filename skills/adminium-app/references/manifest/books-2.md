<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Books; do not edit -->

# Manifest spec: Books

**A test payment is never booked,** and takes no real order with it: an order with real money in it, or money taken at the
door, is a sale. An order whose only money is a test payment is none, whatever state it is moved to. It stands among what
was left out, as `test-payment`, with its sum. Real money makes it a sale by itself; else the owner can say that it was a
real sale, and the books keep who said so and when. That can be taken back.

**Write the day of everything.** An order, a payment, a refund or a drawer without its day belongs to no day of the books.
It is listed beside the months until its day is entered. So fill `sold.at`, a refund's `at` and a drawer's `at` in the same
save as the rest, and give older rows theirs in an update of the app.

**What a person sees to by hand** (a change while corrections are off, a deleted sale, a row too far back) is closed with
their name, the moment and a note. It counts as entered: it never goes by itself later, and only what changes after it does.
