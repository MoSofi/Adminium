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

### A message that may go without its link

A shop whose server only its own network reaches still wants to say "we have your bike". Say
`"orWithout": true` on the entry, and the message goes also where nobody could open the link, with
`{{status_link}}` empty:

```json
"statusLinks": [{ "kind": "job_ready", "page": "repair", "orWithout": true }]
```

It goes without the link only where strangers cannot reach the server, a public demo included. Every
other reason still stops it: the row is gone, the page is off or has closed, or the address is not
the person's own. The message's `error` column then reads "Sent without its status link: it would
open for nobody, because …" beside the status `sent`, so name that column.

Write the template so that it holds without the link:

```json
{ "block": "email.text", "showWhen": { "var": "status_link" },
  "otherwise": "Ring us to hear how far it is.",
  "data": { "text": "Follow it here: {{status_link}}" } },
{ "block": "email.button", "data": { "label": "See how far it is", "url": "{{status_link}}" } }
```

- A block with `showWhen` or `onlyWith` on `status_link` is left out, and one with `onlyWithout` is
  sent only then.
- A button whose address is `{{status_link}}` alone is left out.
- `{{status_link|}}` prints nothing. In a text it is the only way: `{{appName}}: your bike is ready.
  {{status_link|}}`.

Where the words need the link, as in "Follow it here: {{status_link}}" in a block of its own, the
message is not sent, as without `orWithout`. Checking the manifest warns of such a template, by
language, and the same holds for words somebody changes later.

A **text** may carry the link too, to a page that shows no personal data. A text is read on a
locked screen and kept by the carrier, so a page with a `personal` entry is refused for a text.
