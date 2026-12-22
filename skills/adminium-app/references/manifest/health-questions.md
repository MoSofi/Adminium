<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Health questions; do not edit -->

# Manifest spec: Health questions

`health` lets an app ask its people about their health, through a forms add-on that keeps the answers in a
[special](https://docs.adminium.dev/reference/manifest/#special-data) table of its own. See
[Health questions and other special data](https://docs.adminium.dev/guides/apps/health-questions/). Needs Adminium 0.4.9.

```json
"health": {
  "addOn": "forms",
  "consents": {
    "table": "health_consents", "person": "person_id", "answer": "answer_id",
    "version": "consent_version", "givenBy": "given_by_id", "confirmedAt": "confirmed_at" },
  "page": "/me/about-you",
  "age": { "born": "born_on", "own": { "table": "settings", "column": "consent_age" }, "alone": 18 },
  "kept": {
    "by": [
      { "table": "memberships", "person": "person_id",
        "open": { "column": "status", "in": ["active", "paused"] }, "ended": "ended_at" },
      { "table": "order_lines", "person": "person_id",
        "until": { "via": "order_id", "from": "paid_at", "days": "valid_days" } },
      { "table": "bookings", "person": "person_id", "until": "starts_at",
        "open": { "column": "state", "in": ["booked", "attended"] } } ],
    "days": 30, "months": 12 }
}
```

| Field | Rule |
|---|---|
| `addOn` | The forms add-on, named in `addOns.requires` or `addOns.suggests`. |
| `consents` | One of the app's tables, `special` with `subject` the same as `person`. `person`: a unique link to the people who sign in. `answer`: a nullable text column with `rules.addOnLink` to the add-on's table of answers, which roles reach the answers through (`host`). `version`: int. `givenBy`: a nullable link to the same people, the guardian who answered. `confirmedAt`: `timestamptz`. Any other column is nullable or has a default: Adminium alone makes and removes the rows. |
| `page` | Optional. The path on the app's customer side where a person sees their answers, such as `/me/about-you`: no query, no fragment. It is in the reminder's link, so a path that says `health` is refused. The [reminder](https://docs.adminium.dev/guides/apps/health-questions/#the-reminder) leads there; without it, to the first page. |
| `age.born` | A `date` column of the people. |
| `age.own` | From which age a person has a say: 0–18, or an int column of the app's settings row. An empty setting counts as `alone`. |
| `age.alone` | From which age they decide alone: 13–21. |
| `kept.by` | 1–8 sources that hold somebody's answers. A row holds them while `open` says so, and stopped at `ended` (`timestamptz`). Or it holds them up to and including `until`: a `date`, the day of a `timestamptz`, or `{ "via", "from", "days" }`, so many days (a number, or an int column of the row) on from a moment of the row, or of the row its link `via` points at; an empty moment holds nothing. `open` beside `until` counts only the rows in those states. |
| `kept.days` | Days (1–90) after the last of them ended that the answers are deleted; with none, after they were given or last confirmed. Also how long answers wait for a second yes. |
| `kept.months` | Months (1–12) after they were last confirmed that the answers are deleted. |

A guardian answers through the links the key's [`guardians`](https://docs.adminium.dev/guides/apps/school-people/) names. An app whose
key names none takes no answers for anybody under `alone`.

**The add-on's side.** A forms add-on names the table in its block, `"addOn": { "forms": { …, "health":
"health_answers" } }`, and lets its forms table's `kind` hold `health`. The table is
`"special": { "subject": "person_key" }`, with `"unique": [["app", "person_table", "person_key"]]` and
these columns, which Adminium alone writes:

| Column | Type |
|---|---|
| `form_id` | link to the forms |
| `app` | text, 80 |
| `person_table`, `person_key` | text, 64 and 200 |
| `given_by` | text, 200, nullable: the guardian's key |
| `language` | text, 10 |
| `asked`, `values` | json: the questions as they were asked, and the answers |
| `consent_wording`, `consent_version` | text, 2000, and int |
| `given_at` | timestamptz |
| `agreed_at`, `confirmed_at`, `reminded_at` | timestamptz, nullable |
