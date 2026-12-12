<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Public access — A consent tick; do not edit -->

# Manifest spec: Public access — A consent tick

### A consent tick

A public entry that takes a tick ("Email me about new shows") says so with `consent`:

```json
{ "table": "orders", "methods": ["PATCH"], "writable": ["opt_in"], "claimedBy": { "table": "customers", "column": "customer_id" },
  "consent": { "column": "opt_in", "purpose": "newsletter",
               "wording": { "version": 2, "text": { "en-US": "Email me about new shows", "de-DE": "Schreibt mir zu neuen Shows" } } } }
```

`column` is a `bool` of the entry's table that the entry writes (`writable`), on a create or a
change. `purpose` is `newsletter` or `surveys`. `wording` is the sentence shown beside the box, in
several languages with `en-US` among them, and its `version` (raise it when the words change): the
consent log keeps the version and the language shown, never a text the request sends. The tick is
kept for the person the entry finds by address (`identity`), whose rows it writes (`claimedBy`), or
the row itself on a [people](https://docs.adminium.dev/reference/manifest/#people) table's own entry; that table is declared in `people`. A box
left unticked writes nothing: it takes back no earlier yes. Needs Adminium 0.3.38.

A tick given (a create with it, or a change that turns it on) adds one row to the consent log from
the form: the sentence in the person's language (their `people` `language` column, else the
browser's languages, else `en-US`) and its version, the network address and the browser. It is the
person's, never the order's, and then sets their `consent` column when it mirrors the same
purpose. A signed-in guest's tick is always their own: their create is linked to them whatever
address they type.

#### A tick confirmed by e-mail (double opt-in)

In Germany a newsletter yes counts only once the person confirms it by a click in an e-mail, and
across the EU and the EEA a confirmed yes is how a business proves the consent the GDPR asks it to
prove. A tick asks for that with `confirm` (needs Adminium 0.3.83):

```json
"consent": { "column": "news", "purpose": "newsletter", "confirm": "by-country",
             "wording": { "version": 1, "text": { "en-US": "Send me news and offers", "de-DE": "Schickt mir Neuigkeiten und Angebote" } } }
```

| `confirm` | When the tick waits for the click |
|---|---|
| `true` | Always. |
| `"by-country"` | Where the business is in the EU or the EEA (the 27 EU countries, Iceland, Liechtenstein and Norway). The business's country is the shop country its owner set (Studio › Payments › Pay page). With none set, the database's time zone tells it: a zone of one of those countries (`Europe/Berlin`, `Europe/Paris`, `Atlantic/Canary`, `Indian/Reunion`…) asks. With neither set, it asks. Elsewhere the tick counts at once, as without `confirm`. |

A tick that waits writes nothing to the consent log, and the write keeps its column off: a create
writes `false`, and a change leaves the column as it was (a yes already there stays a yes, and is not
asked again). A moment later Adminium mails the person's address (the `email` of their `people`
entry, as their row holds it then) its own sign-up confirmation, in the language they ticked in (their
`language` column, else the browser's, else the server's), with one button. Opening the link
changes nothing; pressing **Confirm** on the page it opens adds the yes to the consent log with the
time it was confirmed, the sentence and version shown, and the network address and browser of the
tick itself. Then the person's `consent` column, and the tick's own column on the row it was on, are
set, each as a change of its row: an outbox producer `onChange` (to `true`) and your rules hear it
after the click. So a welcome mail belongs on `onChange`, never on an `onCreate` that reads the tick.

The mail is the built-in **Sign-up confirmation** (the one a form's sign-up sends; reword it under
Email templates). It needs a mail server, and the page its button opens (`/m/s/`) must open: the
server's public address is an `https` address the internet reaches (not `http://`, not `localhost`
or a private address) and network features are on. Without them nothing is mailed, the tick is
dropped (nothing logged, its column stays off; the person can tick again once it works), and the
app's install check says so and why (`NO_EMAIL_CONFIRM`). At most one
goes to an address a day (a form's sign-ups count too), and ten an hour from one network address;
none goes to a person whose confirmed yes already stands. The link works for 30 days, and a newer
mail to the same person retires it. A "no" the person gave earlier, or the do-not-email list, does
not stop the mail: their click proves the mailbox, overrules the "no" and takes the address off the
list. A person's data (Privacy › Person) lists their ticks, waiting or confirmed, with the network
address and browser of the tick and of the click; erasing the person deletes them, and the preview
counts them. A public write answers the same whatever the address.

`confirm` is for a box that means yes, kept for a person whose `people` entry names an `email`.
