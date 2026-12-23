<!-- produced from apps/docs/src/content/docs/reference/manifest.md § What an app keeps, and for how long — What waits a week; do not edit -->

# Manifest spec: What an app keeps, and for how long — What waits a week

### What waits a week

Rows of a `delete`, `empty` or `bundle` class go in the night after their period ends, day by day and
without a word, once the class and its period have stood for a week. Everything else that is due is
said first and goes seven days later:

- everything the first week after an app is installed, or after a class or its period is changed;
- rows that should have gone before: an earlier version could not delete them, a file of old rows was
  read in, or what kept them is gone.

**Privacy → Records** shows how many rows of which tables go on which day, the audit log has a line
(`privacy.records.counted`), and whoever may change the period gets a notice, but not for five rows or
fewer unless the class or its period is new. Until that day they can keep the rows longer or place a
hold. The day never moves, and only the rows that were said go on it. Rows that turn up meanwhile are
said next, once that day has come: at most one notice a week for each class. A night that failed or did
not run changes nothing: what was said still goes, and so does what fell due in the last seven days.

A class with `law` is never kept for less than its own `keep`: the page takes no shorter period.
