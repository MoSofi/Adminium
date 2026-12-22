<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Status pages; do not edit -->

# Manifest spec: Status pages

`statusPages` gives each row of a table a page that whoever holds the row's private link opens, with
no account ("is my bike ready?"). Adminium draws and serves it, for an app and an add-on alike. See
[A status page by private link](https://docs.adminium.dev/guides/apps/status-pages/) for an example and for what staff do
with the links. It needs `"compatibility": { "minAdminiumVersion": "0.4.11" }`.

| Field | Meaning |
| --- | --- |
| `id` | The page's name in this manifest, kebab-case |
| `table` | The table one row of which a link opens. Not one that is private, read by the people it names, read-logged or special |
| `title` | The page's heading, one text a language |
| `steps.column` | The choice column that says how far the row is. `steps` may be left out where `lines.steps` says it |
| `steps.path` | One to ten steps in order: `in` (the values that mean this step), `label`, and `at` (a day or a moment column: when it was reached) |
| `steps.stopped` | Up to six ways it ends otherwise, spelled the same: cancelled, not delivered |
| `show` | Up to 16 values: `column`, `label`, `to` (the end of a window that starts in `column`), and `personal: true` for a column that holds personal data |
| `lines` | Rows of a child table under it: `table`, `via` (its link to the page's table), and `show`, up to five columns. `steps`, spelled as the page's own on columns of that table, says how far each line is. At most 100 rows are drawn |
| `language` | The column that holds the reader's language |
| `person` | The link to whose row it is. The page's link stops when the row becomes somebody else's |
| `until` | `after`: a day or moment column that may be empty. The link works until `days` days (1 to 365, 30 when left out) after it is filled, and never for more than a year from when it was made |

A manifest declares at most four. A secret, a code, a staff column, a file, a link to another row
and a `json` column are never shown. A column holding personal data without `personal: true` is
refused.

`outbox.statusLinks` names the kinds of message that carry the link: `{ "kind": "job_ready", "page":
"repair" }`, up to 96. The kind's template prints `{{status_link}}`, and no other template may. The
outbox needs a link to the page's table (`outbox.links`); where it has several, `link` names the
one. A kind sent as a text may carry it when the page has no `personal` entry.
