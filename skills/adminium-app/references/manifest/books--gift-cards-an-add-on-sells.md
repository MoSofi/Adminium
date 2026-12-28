<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Books — Gift cards an add-on sells; do not edit -->

# Manifest spec: Books — Gift cards an add-on sells

### Gift cards an add-on sells

`takings` and `drawers` are an app's words. An add-on that sells gift cards on a page of its own says `books.cards`
instead, and nothing else (needs Adminium 0.4.23): one entry a day, of its own.

```json
"books": {
  "cards": {
    "table": "card_ledger", "amount": "amount", "at": "at", "source": "source_table",
    "way": { "column": "books_way", "money": ["cash", "card"], "other": ["corrected", "ended"], "elsewhere": ["app"] },
    "balances": { "table": "gift_cards", "amount": "balance" }
  }
}
```

| Field | Rule |
|---|---|
| `table`, `amount`, `at` | One row for each change of what is owed on cards: `amount` grows it or shrinks it. The table links to its card once. |
| `way` | How a row's money came. Every state of `column` stands in one of these lists: `money` (against that way of paying; a state for "paid another way" belongs here too, for money came), `other` (no money: a correction, a card that ended; all of it goes to one line), `elsewhere` (an app books it with its order) and `brought` (needs 0.4.24: value taken over from another system; the books hold it already, however old its row is and whichever table it names). |
| `source` | The column (`rules.tableRef`) that says which table a row came from. A row with no way that came from an app's table is that app's. |
| `balances` | What is left on each card. It gives the sum owed at the start, and proves every month: the start and everything booked since must be what is left. |

A row that says no way and comes from no app is named to the owner and never booked: nobody can tell where its money went.
