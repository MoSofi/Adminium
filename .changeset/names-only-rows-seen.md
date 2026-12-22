---
"@adminium/server": patch
"@adminium/manifest": patch
---

What a customer names is a row they may see, in an app written for this version. When a create, a change or a replace points at another row (a post, a voucher), that row must be one an entry of the same key shows the person: its filters, its owner, its parent and what it is open for are all asked, and a row they may not see gets the same answer as one that does not exist. A change is asked only about what it names anew. This holds for every entry of an app whose `minAdminiumVersion` is 0.4.12 or later; an app written for an older Adminium keeps what it takes today, and the manifest check warns where such a create or change could tell somebody which hidden rows there are.

- Raising an app's `minAdminiumVersion` to 0.4.12: the manifest check names every column a customer writes that points at a table no entry of that key reads, since each such value is refused from then on.
- For every app: where a list shows the rows of the address a person proved (`heldBy`), a create that is checked takes only those rows. Until now it took any row of that table.
- The manifest check no longer takes a list with `filters` for one that shows every row.
