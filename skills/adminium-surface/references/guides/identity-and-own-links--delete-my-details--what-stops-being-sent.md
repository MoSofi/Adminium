<!-- produced from apps/docs/src/content/docs/guides/apps/identity-and-own-links.md § Delete my details — What stops being sent; do not edit -->

# Guests, their details and their own links: Delete my details — What stops being sent

### What stops being sent

A message about a person who deleted their details is not sent, even one queued with its address
before they did (a reminder due later, a batch waiting for its window). As each message goes, the
person is read as they are now:

- a message to the outbox's recipient who is forgotten is marked skipped, whatever address it
  names;
- a message to an address a row holds (a ticket's holder) is skipped when that address is a copy
  of a forgotten person's.

A person counts as forgotten when the forget's `stamp` is filled or, with no stamp, when the
address the outbox reads is emptied.
