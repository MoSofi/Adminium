<!-- produced from apps/docs/src/content/docs/guides/add-ons-with-tables.md § A table only named roles read; do not edit -->

# Add-ons that keep tables of their own: A table only named roles read

A role that may use every table reads your add-on's tables too: Viewer, Editor, Admin, and any role an owner made like
them. For a table such as working hours or absences that is too many people. Give it `access`:

```json
{ "ref": "hours", "access": "named", "columns": [ … ] }
```

Only a role that names the table then reaches it: one of your own (`"table:@hours:read"` in its `permissions`), an app's
role through its [`tables`](https://docs.adminium.dev/reference/manifest/#a-role-on-an-add-ons-tables), or one the owner gives the table under
**Roles & permissions**. That holds for lists, search, exports, the activity log, the generic record pages and the
assistant, for live updates, imports and scheduled reports, and for what a role is told through a link: how many such rows
hang off a record is said only to a role that reads the table. An endpoint, a scope or an API key over it is made only by
somebody who reads it. A Super Admin still reads it. The mark stays when the add-on is uninstalled and its tables are kept.

- **Say it from the first release that has the table.** When a later release adds it to a table that is in use, the
  update's check lists the table with every role in use that loses it, and what it loses. Pressing **Update** goes on.
  Through the API, send the check's `tablesClosedMark` as `tablesClosed`; without it, or with another list's, the update
  is refused with `TABLES_CLOSED` before anything moves. The same holds for an app's install or update that brings the
  add-on along.
- **Taking it off opens the table again** to every role that may use all tables. The check lists that the same way, and
  the update waits for the same word. A table the owner closed stays closed.
- **Who reads a row's history** ([`history`](https://docs.adminium.dev/reference/manifest/#who-reads-a-rows-history)) is asked about in the same
  list: a release that adds or drops `"history": "named"` lists the table with the roles that read it, as an entry of its own
  whose one action is `history`.
- **A public endpoint made before stays**, and goes on showing what it shows: whoever looks after the public API decides
  about it.
- **Give your own roles the table in the same release**, or nobody but a Super Admin reads it.
- Needs Adminium 0.4.17.

What an app asks for past it is left out and named. As the owner, you see each role's hold with its
columns on the install check, under the add-on's row ("…'s roles get 6 of its tables"). An app
update that would let its roles do more with an add-on's tables shows what is new and asks before
it is given. An add-on update that narrows its `appGrants` narrows what the apps' roles hold at
once; one that widens them lists each app's role that would get more, and asks before it is given
(Admin's **Update** button allows it; through the API, `"roleTables": true`, or the update is
refused with `ROLE_TABLES_WIDER`).
