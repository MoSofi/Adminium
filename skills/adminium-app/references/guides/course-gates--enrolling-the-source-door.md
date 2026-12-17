<!-- produced from apps/docs/src/content/docs/guides/apps/course-gates.md § Enrolling: the source door; do not edit -->

# Courses held by enrolments, credits and classes: Enrolling: the source door

Outside the public door, making a row of a source's `table`, or moving a column a source reads, is
for a person with the app's enrol right. An app gives it in a role:

```json
"roles": [{ "key": "registrar", "name": "Registrar", "permissions": ["holds:@:enrol", "table:@enrolments:create", "table:@enrolments:update"] }]
```

The dashboard, a bulk edit, an undo and a person's own import are asked; a person without the right
gets `403 FORBIDDEN` with `reason: "NO_HOLDS_ENROL_ACCESS"`. The Super Admin passes. Not asked: the
payments engine, the memberships door, the app's own rules and actions, and its sample rows. A
removal opens nothing, so the table's delete grant is enough. Writing the same value again is no
move. Only an app's role may give `holds:@:enrol`, and only when one of its entries holds by `rows`.
