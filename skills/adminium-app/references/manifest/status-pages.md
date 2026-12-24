<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Status pages; do not edit -->

# Manifest spec: Status pages

`statusPages` gives each row of a table a page that whoever holds the row's private link opens, with
no account ("is my bike ready?"). Adminium draws and serves it, for an app and an add-on alike. See
[A status page by private link](https://docs.adminium.dev/guides/apps/status-pages/) for an example and for what staff do
with the links. It needs `"compatibility": { "minAdminiumVersion": "0.4.14" }`.

| Field | Meaning |
| --- | --- |
| `id` | The page's name in this manifest, kebab-case |
| `table` | The table one row of which a link opens. Not one that is private, read by the people it names, read-logged or special |
| `title` | The page's heading, one text a language |
| `steps.column` | The choice column that says how far the row is. `steps` may be left out where `lines.steps` says it |
| `steps.path` | One to ten steps in order: `in` (the values that mean this step), `label`, and `at` (a day or a moment column: when it was reached). From 0.4.16 a step that was passed and has no time in its `at` is left out: nobody reached it. One without `at` is ticked |
| `steps.stopped` | Up to six ways it ends otherwise, spelled the same: cancelled, not delivered |
| `show` | Up to 16 values: `column`, `label`, `to` (the end of a window that starts in `column`), and `personal: true` for a column that holds personal data |
| `lines` | Rows of a child table under it: `table`, `via` (its link to the page's table), and `show`, up to five columns. `steps`, spelled as the page's own on columns of that table, says how far each line is. At most 100 rows are drawn |
| `language` | The column that holds the reader's language |
| `answers` | Something sent that its reader says yes or no to, line by line. See [below](https://docs.adminium.dev/reference/manifest/#answers) |
| `pay` | `table`, one of the app's [payable](https://docs.adminium.dev/reference/manifest/#payments) tables, and `via`, its link to the page's table: what is due is shown, with a button to the pay page |
| `person` | The link to whose row it is. The page's link stops when the row becomes somebody else's |
| `until` | `after`: a day or moment column that may be empty. The link works until `days` days (1 to 365, 30 when left out) after it is filled, and never for more than a year from when it was made |

A manifest declares at most four. A secret, a code, a staff column, a file, a link to another row
and a `json` column are never shown. A column holding personal data without `personal: true` is
refused.

`outbox.statusLinks` names the kinds of message that carry the link: `{ "kind": "job_ready", "page":
"repair" }`, up to 96. The kind's template prints `{{status_link}}`, and no other template may. The
outbox needs a link to the page's table (`outbox.links`); where it has several, `link` names the
one. A kind sent as a text may carry it when the page has no `personal` entry. `"orWithout": true`
sends the message with `{{status_link}}` empty where strangers cannot reach the server, and its
`error` column says so beside `sent`; for any other reason, or in words that
[need the link](https://docs.adminium.dev/guides/apps/status-pages/#a-message-that-may-go-without-its-link), it is not sent.

### Answers

`answers` on a status page asks the reader for a yes or a no to each line of something that was sent.
The guide [explains it with an example](https://docs.adminium.dev/guides/apps/status-pages/#ask-for-an-answer).

| Field | Meaning |
| --- | --- |
| `table`, `via` | What was sent, and its link to the page's table or to the table of the page's `lines`. The link is never empty |
| `title` | The card's heading, one text a language |
| `state` | `column`, `open` (the states it waits for an answer in) and `to` (the state an answer moves it to). The table's [`states`](https://docs.adminium.dev/reference/manifest/#states) allow the move, lock each of these states and lock the lines. Nothing else in the manifest may lead to `to` |
| `version` | A number or text column that says which version it is |
| `seal` | A text column with a `hashOf` [stamp](https://docs.adminium.dev/reference/manifest/#stamps), made as the row enters an `open` state, over every column the page shows of it and of its lines, except the pictures |
| `validUntil` | A day (it still counts, on the business's clock) or a moment. Empty means no end |
| `while` | `column` and `in`: the states of the row it hangs from in which it is still answered |
| `show` | Up to six values above the lines, as in the page's own `show` |
| `lines` | `table`, `via`, `orderBy`; `title` and `note` (texts), `marks` (up to three choice columns), `pictures` (a file column that takes only pictures); `gross`, and `net` with `tax`; `choose.unless`: the lines that only say something. At most 60 are answered |
| `before` | An amount on the row it hangs from: what was agreed to earlier |
| `button` | `orderWork` or `acceptQuote`: which words the button that makes the contract carries |
| `say` | `call`, `question`, or both |
| `upTo` | An amount in a settings table: what a link may agree to under one row, all its answers together. Over it the page asks for a call. An empty setting means no limit |
| `terms` | A text in a settings table: the `https` address of the business's terms, linked above the button |
| `record` | `table`, `row` (its link to the row the answer hangs from), `of` (its link to what was answered, may be empty), and `lines` with `table`, `via` and `of` |

The record's two tables have these columns, by these names, and may have worked-out ones beside them.
No role, public entry, rule, import or seed may write them, and none of these columns has a rule that
fills it (a `formula`, a `copy`, a `stamp`). Where the app has [`people`](https://docs.adminium.dev/reference/manifest/#people), its `copies` name
`name`, `question` and `sent_to`, so that they go when the person is erased.

| Record | Type |
| --- | --- |
| `kind` | enum: `answered`, `call`, `question` |
| `channel` | enum: `link`, `counter`, `phone`, `message` |
| `said_at` | moment |
| `version`, `seal` | as on what was answered; `seal` is a text of 64. Both may be empty |
| `net`, `tax`, `gross` | money or decimal, may be empty |
| `currency` | text of 3 or more, may be empty: what the amounts were in |
| `lines_yes`, `lines_no` | int, may be empty |
| `button` | text of 120 or more, may be empty: the very words that were pressed |
| `language` | text of 10 or more, may be empty |
| `question` | text of 500 or more, may be empty, marked `personal` |
| `sent_to` | text of 80 or more, may be empty, marked `personal`: the address the link was last sent to, most of it hidden |
| `copied_at`, `copied_by` | moment, and text of 36 or more, may be empty: who copied the link last before the answer |
| `noted_by`, `name` | texts of 36 and 120 or more, may be empty: which member of staff noted it, and whose word it was (`name` is marked `personal`) |
| `once` | text of 64, unique |

| Record line | Type |
| --- | --- |
| `chosen` | bool |
| `title` | text of 200 or more |
| `net`, `tax`, `gross` | money or decimal, may be empty |
