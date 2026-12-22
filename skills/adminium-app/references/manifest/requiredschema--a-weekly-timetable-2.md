<!-- produced from apps/docs/src/content/docs/reference/manifest.md § requiredSchema — A weekly timetable; do not edit -->

# Manifest spec: requiredSchema — A weekly timetable

**See it before it is saved.** A dry run of a slot's or a closure's save
(`POST /api/v1/data/{connectionId}/{table}/dry-run`, or with the row's key for a change) answers with
`timetable`: the rows it would make, move, change, remove, keep (and `because` of what) or have refused
(and by which `resource`), with how many people are in each. For a closure it lists the rows made by hand
in those days too. Only rows the caller may read are listed; `elsewhere` counts the rest.
