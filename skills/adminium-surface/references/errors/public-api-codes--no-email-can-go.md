<!-- produced from apps/docs/src/content/docs/reference/errors.md § Public API codes — No email can go; do not edit -->

# Error codes: Public API codes — No email can go

### No email can go

`503` `PUBLIC_CODE_UNAVAILABLE` is said when email is not set up, or the message cannot be sent:
asking for a code, changing an address, asking for a sign-in link, and asking for a new link to a
row. A sign-in link is also refused so while the app has no public address it could open (Adminium
0.4.15). It is the same for every address, so it says nothing of whose it is. For a new link to a row it is said before anything changes, so the guest keeps the link they have.
