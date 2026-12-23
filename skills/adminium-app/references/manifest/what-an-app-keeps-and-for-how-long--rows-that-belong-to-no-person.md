<!-- produced from apps/docs/src/content/docs/reference/manifest.md § What an app keeps, and for how long — Rows that belong to no person; do not edit -->

# Manifest spec: What an app keeps, and for how long — Rows that belong to no person

### Rows that belong to no person

A class without `person` keeps rows that are nobody's: a class's recordings, removed on their day.
They are swept as any class's, and no hold keeps them, since a hold is placed on a person. Such a
class neither bundles (`then: "bundle"` is a person's year) nor names a `law`.

```json
{ "key": "recordings",
  "label": { "en-US": "Recorded live classes" },
  "tables": ["recordings"],
  "keep": { "n": 1, "unit": "days", "from": ["remove_on"] },
  "then": "delete" }
```

Needs Adminium 0.4.0-rc.17 (the word `recordClasses.noPerson`); an earlier Adminium refuses a class
with no `person`.
