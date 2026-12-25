<!-- produced from apps/docs/src/content/docs/guides/apps/sample-data.md § Rows that name each other; do not edit -->

# Sample data: Rows that name each other

List tables parents first: a row's `{ "@ref": "…" }` names a row before it. The one exception is a
link that may be empty. It may name a row further down, so a member can name their mandate and the
mandate its member. The rules are in the
[manifest reference](https://docs.adminium.dev/reference/manifest/#rows-that-name-each-other). Needs Adminium 0.4.17.
