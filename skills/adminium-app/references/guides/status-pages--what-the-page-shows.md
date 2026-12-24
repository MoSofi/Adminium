<!-- produced from apps/docs/src/content/docs/guides/apps/status-pages.md § What the page shows; do not edit -->

# A status page by private link: What the page shows

The manifest names a table, the steps of one of its choice columns, and the few values the page
shows. This is a repair:

```json title="manifest.json"
"statusPages": [
  {
    "id": "repair",
    "table": "jobs",
    "title": { "en-US": "Your repair", "de-DE": "Ihre Reparatur" },
    "steps": {
      "column": "state",
      "path": [
        { "in": ["waiting"], "label": { "en-US": "Booked in" } },
        { "in": ["working", "testing"], "label": { "en-US": "On the stand" } },
        { "in": ["ready"], "label": { "en-US": "Ready to collect" }, "at": "ready_at" },
        { "in": ["collected"], "label": { "en-US": "Collected" }, "at": "collected_at" }
      ],
      "stopped": [{ "in": ["cancelled"], "label": { "en-US": "Cancelled" } }]
    },
    "show": [
      { "column": "bike", "label": { "en-US": "Bike" } },
      { "column": "total", "label": { "en-US": "Price" } },
      { "column": "from_at", "to": "to_at", "label": { "en-US": "Pickup window" } }
    ],
    "lines": {
      "table": "parts", "via": "job_id",
      "show": [{ "column": "name", "label": { "en-US": "Part" } }, { "column": "state", "label": { "en-US": "State" } }]
    },
    "language": "language",
    "person": "customer_id",
    "until": { "after": "collected_at", "days": 30 }
  }
]
```

The page shows the business's name and logo, the title, the steps with the one it stands at, the
values, and the lines. A value that is empty is left out. A state no step names (a draft) shows no
step as reached. A step that says when it was reached (`at`) and has no time was passed over, and is
left out: a repair that never waited for parts doesn't show that it did. A choice is shown by its label in the reader's language, on the row and in a line
alike.

### Several things under one link

A customer who brings three bikes gets one link, not three. The page is then of the visit, and each
bike is one of its lines with `steps` of its own:

```json
{
  "id": "visit",
  "table": "visits",
  "title": { "en-US": "Your visit" },
  "show": [{ "column": "total", "label": { "en-US": "Total" } }],
  "lines": {
    "table": "jobs", "via": "visit_id",
    "steps": {
      "column": "state",
      "path": [
        { "in": ["waiting"], "label": { "en-US": "Received" }, "at": "received_at" },
        { "in": ["ready"], "label": { "en-US": "Ready" }, "at": "ready_at" }
      ]
    },
    "show": [{ "column": "bike", "label": { "en-US": "Bike" } }, { "column": "price", "label": { "en-US": "Price" } }]
  },
  "person": "customer_id",
  "until": { "after": "collected_at" }
}
```

Each line shows the step it is at and when it got there; the reader opens it to see every step. With
one line only, its steps are drawn in full at the top. The page's own `steps` may be left out, as
here, or say how far the visit as a whole is. A `money` column is written as an amount, on the row and
on a line. A line is on the page while it is linked to the row: moved to another visit, it is on that
one's page from then on.

The reader sees the page in the language the row's `language` column names, or else in their
browser's, and can change it. Times are on the business's clock.
