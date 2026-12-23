<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Public access — Limits on what one person makes; do not edit -->

# Manifest spec: Public access — Limits on what one person makes

### Limits on what one person makes

`perPerson` limits how many rows one signed-in person makes through an entry (from 0.4.14):

```json
{ "table": "posts", "methods": ["GET", "POST"], "level": "verified",
  "claimedBy": { "table": "people", "column": "person_id" },
  "perPerson": { "hour": 20, "day": 100 } }
```

`hour` (1–1000) is the last 60 minutes and `day` (1–5000) the last 24 hours; give one or both. The
count belongs to the person's own row, so a second device or a new sign-in shares it, and to the
table: another entry of the key that makes the same rows is held to it too, by the smallest number
any of them says, and so are rows made as `children` of another create, each counted. A guardian who
writes for a child counts as the child. A create that is refused, a retry of one that went through,
and a quote count nothing. The check warns where an entry without a sign-in makes the same rows with
no limit of its own.

Over it, the create is refused `409` `PUBLIC_LIMIT_REACHED` with `params.per`, `hour` or `day`. The
entry needs `POST` and a sign-in (`claimedBy`, `visibleWith`, `holds` or `level`), and takes no
`BATCH`, `enrol` or `book`. Where a session is optional, `perPerson` counts who is signed in and
`anonymous` counts who is not. `anonymous` counts on an entry that always needs a sign-in are never
reached, and the check warns of them.
