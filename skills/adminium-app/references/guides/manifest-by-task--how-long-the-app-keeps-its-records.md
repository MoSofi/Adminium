<!-- produced from apps/docs/src/content/docs/guides/apps/manifest-by-task.md § How long the app keeps its records; do not edit -->

# A manifest, task by task: How long the app keeps its records

`record-classes.json` groups tables that are kept for one period and then deleted or emptied:

```json title="manifest/record-classes.json"
[
  { "key": "personnel-file", "label": { "en-US": "Personnel file" },
    "tables": ["employee_documents"], "person": { "employee_documents": "employee_id" },
    "keep": { "n": 2, "unit": "years", "from": ["employee_id", "left_on"] }, "then": "delete" }
]
```

`from` follows links to a date; a row with no date is never due. The owner may change the period,
never what happens at its end. Needs `0.3.80`.

Reference: [What an app keeps, and for how long](https://docs.adminium.dev/reference/manifest/#what-an-app-keeps-and-for-how-long).
