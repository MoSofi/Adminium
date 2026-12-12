<!-- produced from apps/docs/src/content/docs/guides/apps/counting-visits.md § Rows marked counted; do not edit -->

# Counting what visitors look at: Rows marked counted

Say `counted` on an entry of `access.json`'s `publicAccess`, with the name its rows go by on the
Visitors tab:

```json
{
  "table": "products",
  "methods": ["GET"],
  "select": ["id", "name", "price"],
  "counted": "Products"
}
```

Then each time the app's customer side reads **one row** of that entry, the server counts a view
of that row. The Visitors tab shows them as "Products: views" (a tile) and "Top: Products" (the
most looked-at rows, each by its own name, with the views per day). Two apps or two entries that
count are shown together as "Views on your apps". While no installed app marks an entry, the tab
shows an empty **Product views** tile that says how one gets there.

What is counted, exactly:

- **A read of one row**, by its key: `client.get(ref, id)`, which is
  `GET /api/v1/public/records/<ref>/<id>`, counted after the row was found. A list is never
  counted, nor a row that is not there.
- **Only from the app's own customer side**: a same-origin request on a host one of the app's
  customer surfaces answers. A call from a script on another site, or from a server, is not.
- **Only while Tracking counts page views at that place.** At Off, or for a place the owner left
  out, nothing is counted.
- **The row's key is the thing counted.** A key longer than 64 characters is not counted.

The name is one line of 1 to 40 characters. `adminium app check` refuses `counted`:

- on an entry that does anything but read (its `methods` must be `["GET"]`);
- on an `availability` entry (it answers no row);
- on an entry a person must prove, sign in for, or claim (`claim`, `claimedBy`, `visibleWith`,
  `level`): a look at a person's own order is that person's, never a product view;
- under the `site` and `forms` keys, which are read through their own doors.

`counted` needs `compatibility.minAdminiumVersion` in `manifest/app.json` to be `0.3.98` or later.

**A signed-in customer.** When the owner turns on "What a signed-in customer looked at" in
Tracking, a look by a signed-in customer is also kept on that customer's own row, at most 500 of
them. It is kept only after the customer said yes to "Link to my account", in every country (the
[visit banner](https://docs.adminium.dev/guides/apps/counting-visits/#the-visit-banner-on-a-customer-side) on the app's own screens is where they say it), and
it is found and erased with the person (see [A person's data](https://docs.adminium.dev/guides/email/privacy/)). The owner
reads it at `GET /api/v1/analytics/activity`.
