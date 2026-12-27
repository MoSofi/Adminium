---
"@adminium/server": patch
---

- A refund no longer starts by itself for a cancellation that owes none. In earlier versions this could happen when somebody saved a record at the moment another person cancelled it or put it on hold: the save took the cancellation for its own. It concerns apps that give money back by themselves: Bookings, Clinic Desk, Online Shop, Event Ticketing, Hotel Reservations and Online Ordering. If several people work on bookings or orders at once, look through the refunds Payments → Activity says "started by itself after a cancellation", and compare each with what that cancellation should have given back by your rules.
- Where cancelling one record cancels another, the refund goes by the sum as the save leaves it, not as it was before.
- A price or a rate that depends on a number (from 10 pieces, from 7 nights) is picked by the number as it is saved, also when another save changed the record in between. A price typed by hand stays.
