<!-- produced from apps/docs/src/content/docs/reference/manifest.md § What an app keeps, and for how long — What waits a week; do not edit -->

# Manifest spec: What an app keeps, and for how long — What waits a week

### What waits a week

Rows of a `delete`, `empty` or `bundle` class go in the night after their period ends. Rows that
should have gone earlier are counted first: more than five of them the first time Adminium 0.4.12
looks at a class, any at all after the owner made the period shorter, and later on more than a tenth
of the class's rows within a week. Nothing goes then for seven days. **Privacy → Records** shows how
many rows of which tables go on which day, whoever may change the period gets a notice, and until
that day they can keep them longer or place a hold.

A class with `law` is never kept for less than its own `keep`: the page takes no shorter period.
