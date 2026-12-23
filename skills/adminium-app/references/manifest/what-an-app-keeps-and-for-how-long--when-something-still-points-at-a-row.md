<!-- produced from apps/docs/src/content/docs/reference/manifest.md § What an app keeps, and for how long — When something still points at a row; do not edit -->

# Manifest spec: What an app keeps, and for how long — When something still points at a row

### When something still points at a row

A row that is due may still be named by another. From Adminium 0.4.12, a `delete` class deals with
it like this, and one row that stays never stops the others:

| What points at the row | What happens |
|---|---|
| A link that may be empty (`nullable`): an e-mail in the app's outbox, a note | The link is emptied and the row goes. The record that held the link stays. An e-mail about the row that was still waiting is skipped. Nobody is e-mailed, no rule runs and no history line is written because of it. |
| A row of the same class | It goes first, whatever order `tables` lists. If it is not due yet, or its person is on hold, the row waits for it. |
| A link that can't be empty, from a table outside the class | The row stays. **Privacy → Records** shows how many stay and which records need them, and everybody who may change the period gets one notice. |
| A link a record class follows in `from`, or names in `person` | It is never emptied, or its own row would never be due. The row stays until that one is gone. |

So list a row's own lines in the same class: an order with its `order_lines`, a conversation with its
messages. Left out, they keep the order for good. Before 0.4.12 the first row something pointed at
stopped its whole class, every night.

A row's files go to the bin with it, as those of any deleted row do.
