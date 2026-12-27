<!-- produced from apps/docs/src/content/docs/guides/apps/building-a-side.md § A staff side — Its place in the dashboard; do not edit -->

# Building an app's screens: A staff side — Its place in the dashboard

### Its place in the dashboard

`nav.json` lists the screens the staff side offers the dashboard's sidebar:

```json
[
  { "id": "jobs", "path": "", "label": "Jobs", "icon": "wrench" },
  { "id": "done", "path": "done", "label": "Done" }
]
```

`path` is the address of that screen inside the side, without its first slash: `""` is the first
page, `"done"` is the page at `/done`. It is added to wherever the side is opened, so it never
starts with `/`. `icon` is a [Lucide](https://lucide.dev) icon name. Each entry needs a page at
its address: see [Pages and their addresses](https://docs.adminium.dev/guides/apps/building-a-side/#pages-and-their-addresses).

A screen only some roles use names the right it needs in `requires`, as a manifest role grants it:
one of the app's own table rights (`"table:@settings:update"`) or `"app:@:staff"`. From Adminium
0.3.89 the sidebar, the search and the app's own entry offer that row only to someone who holds the
right on that install. The screen still opens by its address, so it says what it needs to anyone
else. An older server ignores `requires` and offers the row to everybody who may open the staff side.

```json
[
  { "id": "jobs", "path": "", "label": "Jobs", "icon": "wrench" },
  { "id": "look", "path": "look", "label": "Look", "icon": "palette", "requires": "table:@settings:update" }
]
```

From Adminium 0.3.91 `requires` may also name:

- **One of the app's roles**, `"role:@manager"`: the key of a role the manifest declares. The row
  is offered to whoever holds that role on that install, and to Super Admin. Nobody else holds it,
  whatever rights they have: use it to tell a manager from a box office that holds the same table
  rights.
- **A write of one column**, `"column:@settings.theme:update"` (or `:create`): the table right, and
  that column among what the role may write. A role whose `limits` on the table name `writable`
  (`creatable` for `:create`) without that column does not hold it; a role with the table right and
  no column limit there does, and so does Super Admin.

Give the screen where the owner picks the customer side's look the `id` `skin` or `look`: the app's
page in Admin links to it, beside the skin of each customer surface.

A role, table or column the install does not have offers the row to nobody. A server of 0.3.89 or
0.3.90 cannot read these two forms and offers such a row to nobody, so an app that names one sets
`compatibility.minAdminiumVersion` to `0.3.91`; `app build` before 0.3.91 refuses them.

```json
[
  { "id": "skin", "path": "skin", "label": "Skin", "icon": "palette", "requires": "column:@settings.theme:update" },
  { "id": "staff", "path": "staff", "label": "Staff", "icon": "users", "requires": "role:@manager" }
]
```

The app's section of the sidebar is the manifest's to shape too. A generated page that the staff
side replaces can be [kept off the sidebar](https://docs.adminium.dev/reference/manifest/#a-page-kept-off-the-sidebar)
(`"offRail": true` in its `nav`): it still opens by its address and is still found by search, for
whoever may view it. An entry that is not a page ([`navLinks`](https://docs.adminium.dev/reference/manifest/#navlinks))
opens a screen of the staff side, or the dashboard's Automations or Emails showing only what the
app brought, or the app's own settings. And a table's records can open on the staff side wherever
Adminium links to one, a notice, its email, a search hit: see
[Where a record opens](https://docs.adminium.dev/reference/manifest/#where-a-record-opens).
