<!-- produced from apps/docs/src/content/docs/guides/apps/status-pages.md § Send the link; do not edit -->

# A status page by private link: Send the link

An outbox names the kinds of message that carry the link, and their templates print
`{{status_link}}`:

```json
"outbox": {
  "links": { "job": "job_id" },
  "statusLinks": [{ "kind": "job_ready", "page": "repair" }]
}
```

Adminium makes the link as the message goes. Every message about one row carries the same link. A
message whose link would open nothing is not sent, and its row says why: the row is gone, the page
has closed, or strangers cannot reach the server. That last one is a server with no public address,
one that is not `https`, one on a private network or on this computer, one with network features
switched off, and the desktop app. **Copy link** refuses with the same reason.

The link goes only to an address on the row itself, or on the row of its `person`. So the page's
table must link to the table the outbox reads the address from, and name that link as `person`. A
message somebody typed another address into, one to an address from the settings or to staff, one to
somebody else the row links (a supplier), and one to the person the row belonged to before, is not
sent with a link. A test mail to staff shows where the link would be, and it opens nothing.

A **text** may carry the link too, to a page that shows no personal data. A text is read on a
locked screen and kept by the carrier, so a page with a `personal` entry is refused for a text.
