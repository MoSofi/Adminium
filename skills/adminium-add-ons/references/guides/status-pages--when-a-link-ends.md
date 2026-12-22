<!-- produced from apps/docs/src/content/docs/guides/apps/status-pages.md § When a link ends; do not edit -->

# A status page by private link: When a link ends

- `until` names a moment of the row, such as `collected_at`. The link works for `days` days after
  it (30 when left out). While the moment is empty the link works on: a repair that is finished and
  not yet collected keeps its page. The moment is read each time: emptied again on the day the
  link closed, it opens the page again; after the next night it does not, and a new link is needed.
- No link works for more than a year after it was made.
- The link ends at once when the row is deleted or given to another person, when staff end it or
  make a new one, and when the app or add-on is removed. While it is switched off, its links open
  nothing.
- **Two records of one customer.** The person is a row, not a name: moving a repair from a duplicate
  customer to the right one stops the link the customer has. The record says so, and the next copy or
  message makes a new link.
- **A person who is erased** takes their links along: those of their own rows, and those of every row
  whose `person` they are. The row stays as the business keeps it, and the erasure's preview and
  result count the links.
  A customer who deletes their own details through the app's `forget` takes them along too. So does
  a guest whose address stands on the row itself, also on a row the law keeps. A page that names no
  `person` cannot say whose a row is: there every row that links to an erased one loses its link,
  which is one more reason to say `person`.

A link that has ended, a wrong one and one that never existed all open the same page, "This link
doesn't work any more".
