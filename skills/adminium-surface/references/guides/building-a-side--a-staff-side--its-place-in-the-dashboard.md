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

The app's section of the sidebar is the manifest's to shape too. A generated page that the staff
side replaces can be [kept off the sidebar](https://docs.adminium.dev/reference/manifest/#a-page-kept-off-the-sidebar)
(`"offRail": true` in its `nav`): it still opens by its address and is still found by search, for
whoever may view it. An entry that is not a page ([`navLinks`](https://docs.adminium.dev/reference/manifest/#navlinks))
opens a screen of the staff side, or the dashboard's Automations or Emails showing only what the
app brought, or the app's own settings. And a table's records can open on the staff side wherever
Adminium links to one, a notice, its email, a search hit: see
[Where a record opens](https://docs.adminium.dev/reference/manifest/#where-a-record-opens).
