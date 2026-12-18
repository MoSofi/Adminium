<!-- produced from apps/docs/src/content/docs/guides/apps/course-gates.md § Which Adminium each word needs; do not edit -->

# Courses held by enrolments, credits and classes: Which Adminium each word needs

| What the manifest uses | From |
|---|---|
| A `holds` condition other than `in`, more than four, `through` or `after` | 0.4.0-rc.16 |
| `holds.requires`, `holds.via`, `holds.changes` | 0.4.0-rc.16 |
| `files` on an entry with `holds` | 0.4.0-rc.16 |
| The filters `not-after-now` and `not-before-now` | 0.4.0-rc.16 |
| More than 64 `publicAccess` entries | 0.4.0-rc.16 |
| `holds:@:enrol` in a role | 0.4.0-rc.16 |
| An entry's `name`, `visibleWith.entry`, `holds.via.entry` | 0.4.0-rc.19 |
| A row held through two others (`via` through a `via`) | 0.4.0-rc.19 |
| `enrol` on an entry | 0.4.0-rc.19 |
| `rules.linkBy` | 0.4.0-rc.19 |
| The formulas `shortName` and `initials` | 0.4.0-rc.19 |

The first `holds` (a membership, `rows` with `in` conditions) needs 0.4.0-rc.13, as before.
