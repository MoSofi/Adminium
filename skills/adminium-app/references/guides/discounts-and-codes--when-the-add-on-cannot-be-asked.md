<!-- produced from apps/docs/src/content/docs/guides/apps/discounts-and-codes.md § When the add-on cannot be asked; do not edit -->

# Discounts, codes and refunds worked out by Adminium: When the add-on cannot be asked

| The add-on is… | A save that would ask the price |
|---|---|
| not installed, or not connected to this app | saves at the order's own price; only a typed code is refused |
| switched off for the rule by the owner | the same: nothing is asked, only a typed code is refused |
| connected, and switched off for the app by the owner | see [Switched off for a while](https://docs.adminium.dev/guides/apps/discounts-and-codes/#switched-off-for-a-while) |
| connected, and being updated, or its code cannot be loaded | refused (`POSTING_REFUSED`, reason `add-on-unavailable`), an order with no code included |

Money fails closed: when something is wrong with the add-on, an order is never saved at a price
nobody worked out. The owner's switch is the way through.

### Switched off for a while

An owner may switch the add-on off for an app on its page and leave it connected. The app goes on
selling:

- **An order that has nothing of the add-on** is saved, changed, paid, cancelled and refunded as if
  the add-on were not connected.
- **An order that has something of it** (a code, an offer that applied, a reduction staff gave)
  keeps it as it stands. It can be paid, placed and cancelled, things can be added to it at their
  own price, and a line can become more of the same.
- **Nothing new is put on.** A typed code, a gift card, a card or a pack to be made, a reduction by
  hand: refused with `POSTING_REFUSED`, reason `add-on-off`, on the column it was sent in.
- **What would need the reduction worked out again is refused** with reason `add-on-keeps`: taking a
  line or a code off such an order, fewer of a thing, another customer, giving part of it back.
  Giving all of it back works.

What an order used in that time is written down as waiting. Once the add-on is on again, **Record
them now** on its rules page counts it, once. An order made while the add-on was off is priced with
the offers again the next time its lines change.

This is for an add-on that lowers prices, and for the cards, packs and points it keeps. From
Adminium 0.4.17; before it, every such save was refused.
