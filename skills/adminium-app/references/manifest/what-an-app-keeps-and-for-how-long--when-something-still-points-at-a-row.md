<!-- produced from apps/docs/src/content/docs/reference/manifest.md § What an app keeps, and for how long — When something still points at a row; do not edit -->

# Manifest spec: What an app keeps, and for how long — When something still points at a row

### When something still points at a row

A row that is due may still be named by another. From Adminium 0.4.14, a `delete` class deals with
it like this, and one row that stays never stops the others. The rule is that a kept record is kept
whole: a link is emptied only where nobody promised to keep the record that holds it, or where that
record is kept for no longer than the row it names.

| What points at the row | What happens |
|---|---|
| A link that may be empty (`nullable`): a note, a table the owner made | The link is emptied and the row goes. The record that held the link stays. Nobody is e-mailed, no rule runs and no history line is written because of it; the audit log says how many links of which tables were emptied. |
| A row of the same class | Its link is never emptied, or an answer would stand there as a question. It goes first, whatever order `tables` lists. If it is not due yet, or its person is on hold, the row waits for it. Rows that name each other go together, once all of them are due. If it has no date at all, it never goes: so the row stays for ever, and is shown and told like the ones below. |
| A row of a table with [`keep.law`](https://docs.adminium.dev/reference/manifest/#kept-by-law), or of a class with `law` or `while` | Its link is never emptied: a payment says what it was for as long as the payment is there. The row stays with it, as in the two lines below. |
| An e-mail in the app's own outbox, whether it was sent or waits | Its link is emptied, however long the app keeps the outbox. The e-mail keeps its words; one that was still waiting is skipped. Only one to somebody on hold keeps its link. |
| A row of another class that is kept longer than this one | Its link is not emptied either. The row waits until that one has gone in its own time. |
| A link that can't be empty, or is not emptied, from a table of another class that deletes | The row waits until that one has gone in its own time. **Privacy → Records** shows how many rows wait and for which records. Nobody is told. |
| A link that can't be empty, or is not emptied, from a table in no class, or in one that only empties | The row stays, for ever as things are. **Privacy → Records** shows how many stay and which records need them, and everybody who may change the period gets one notice. |
| A link a record class follows in `from`, or names in `person` | It is never emptied, or its own row would never be due. The row waits until that one is gone. |
| Any link of a row that is somebody's on hold | It is left as it is until the hold is lifted, also in a table no class names, and the row it points at stays as long. |

So list a row's own lines in the same class: an order with its `order_lines`, a conversation with its
messages. Left out, they keep the order for good. Before 0.4.14 the first row something pointed at
stopped its whole class, every night.

A total ([`rollup`](https://docs.adminium.dev/reference/manifest/#column-rules)) that counted the rows is added up again as they go, and the totals
above it. A total in a record that is kept for longer than its rows stays as it was, as does one in a
row of somebody on hold: an invoice goes on saying what it came to. Where such a total must go on
matching its rows, keep the rows as long as the record.

A record in no class at all is kept for ever and has no period to compare, so its totals **are** added
up again. A customer's balance that adds up old movements changes when those movements go. Where it
must not, leave the movements out of every class, or keep them as long as the balance is needed.

A row's files go to the bin with it, as those of any deleted row do, and a file goes when a class
empties the column that names it. Files whose rows were deleted by an earlier version are counted on
**Privacy → Records**; nothing deletes them by itself.
