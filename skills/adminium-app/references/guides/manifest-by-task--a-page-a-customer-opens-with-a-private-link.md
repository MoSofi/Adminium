<!-- produced from apps/docs/src/content/docs/guides/apps/manifest-by-task.md § A page a customer opens with a private link; do not edit -->

# A manifest, task by task: A page a customer opens with a private link

`statusPages` gives a row a page that says how far it is, and `outbox.statusLinks` puts its link in
a mail or a text as `{{status_link}}`:

```json
"statusPages": [{
  "id": "repair", "table": "jobs", "title": { "en-US": "Your repair" },
  "steps": { "column": "state", "path": [
    { "in": ["working"], "label": { "en-US": "On the stand" } },
    { "in": ["ready"], "label": { "en-US": "Ready to collect" }, "at": "ready_at" }
  ] },
  "until": { "after": "collected_at" }
}]
```

To have an estimate or a cost plan answered line by line on the same page, add `answers`: see
[Ask for an answer](https://docs.adminium.dev/guides/apps/status-pages/#ask-for-an-answer).

Guide: [A status page by private link](https://docs.adminium.dev/guides/apps/status-pages/). Reference:
[Status pages](https://docs.adminium.dev/reference/manifest/#status-pages).
