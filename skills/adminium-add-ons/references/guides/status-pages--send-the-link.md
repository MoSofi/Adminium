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
has closed, or the server has no public address.

A **text** may carry the link too, to a page that shows no personal data. A text is read on a
locked screen and kept by the carrier, so a page with a `personal` entry is refused for a text.
