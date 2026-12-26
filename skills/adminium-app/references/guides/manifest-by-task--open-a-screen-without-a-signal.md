<!-- produced from apps/docs/src/content/docs/guides/apps/manifest-by-task.md § Open a screen without a signal; do not edit -->

# A manifest, task by task: Open a screen without a signal

A person's own day, on their phone: name the routes, the tables they need there, and for how long.

```json
"frontends": [
  { "side": "staff", "kind": "spa", "entry": "index.html",
    "offline": { "routes": ["/my-tours"], "reads": ["departures", "guests"], "hours": 36, "rows": 500 } }
]
```

Guide: [Pages that open without a signal](https://docs.adminium.dev/guides/apps/without-a-signal/). Reference:
[Pages that open without a signal](https://docs.adminium.dev/reference/manifest/#pages-that-open-without-a-signal).
