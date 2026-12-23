<!-- produced from apps/docs/src/content/docs/guides/apps/identity-and-own-links.md § Delete my details — Stopping own links too; do not edit -->

# Guests, their details and their own links: Delete my details — Stopping own links too

### Stopping own links too

A ticket's link in an old email still opens the ticket after its holder deleted their details.
With `forget.links: true`, the delete first gives every own link of the person's rows a new code:
every order and ticket that points at them, through any entry that claims it or finds them by
address. Every session those links opened ends, told `forgotten`. If one cannot be stopped, the
answer is `409` `PUBLIC_WRITE_REFUSED` and nothing is forgotten, so the guest can try again.

It is the app's choice. Without it, the rows' own links keep working.
