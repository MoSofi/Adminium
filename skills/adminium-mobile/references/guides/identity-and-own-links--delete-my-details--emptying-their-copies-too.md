<!-- produced from apps/docs/src/content/docs/guides/apps/identity-and-own-links.md § Delete my details — Emptying their copies too; do not edit -->

# Guests, their details and their own links: Delete my details — Emptying their copies too

### Emptying their copies too

An order or a booking often keeps its own copy of the name and address it was made with. Without
`forget.copies` those copies stay after the person deletes their details. With it, the delete also
empties each copy the app declares in `people[].copies` with a `via` link:

- **Only rows linked to the person.** A row is found by that link to their own row, never by an
  address or a name. A row that holds the same typed address with no link is left alone.
- **In one transaction** with their own row: all of it happens or none does.
- **A file goes with the copy that named it** (Adminium 0.4.15): a picture they sent in is deleted
  for good, as when staff erase them, and so is one on their own row in `forget.columns`. A file
  that belongs to another row, that another row or column still names, or that staff attached, stays.
- **Tables the law keeps stay whole** (`keep`): invoices, payments and the like keep what they hold.
- **Nothing else runs.** No state moves, no booking is judged again, no mail or rule fires. The key,
  the links and the row's other columns stay.
