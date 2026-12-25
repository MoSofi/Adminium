<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Add-on manifests — An add-on with tables of its own; do not edit -->

# Manifest spec: Add-on manifests — An add-on with tables of its own

```json
{ "table": "requests", "methods": ["POST"], "level": "verified",
  "heldBy": { "address": "email" },
  "writable": ["kind", "reward_id", "client_key"],
  "writableValues": { "kind": ["join", "swap", "leave"] },
  "select": ["id", "kind"], "appColumn": "app",
  "clientKey": "client_key", "requires": ["client_key"], "perPerson": { "day": 20 } }
```

- The install refuses the address column in `writable`, `writableValues`, `defaults`, `requires` or
  `select`, a level other than `verified`, `from`, and every word that says in another way who the
  person is or makes more than the one row (`claimedBy`, `identity`, `shareLink`, `children`,
  `anonymous`, `humanCheck` and others). What may stand beside it: `writable`, `writableValues`,
  `defaults`, `requires`, `requiresWhen`, `select`, `agrees`, `appColumn`, `clientKey`, `perPerson`,
  `requireSetting`, `requirePayments` and `module`.
- No other entry reads the table without the same `heldBy`, on whatever browser key (a screen a staff
  member signs in and a row's own link may), and no other entry writes the address column: nobody
  could tell a typed address from a proved one.
- Somebody with no session, with a session that only found them, or with a row's own link gets the
  answer of an unknown ref. A body that names the address column is refused with `400`.
- A retry key (`clientKey`) replays the row to the person who added it, and to nobody else. Where the
  table has `postings`, so that a row takes or gives something, the entry names one and asks for it in
  `requires`: a press sent twice then counts once.
- The server puts no limit on it by itself: say one with `perPerson`.
- An owner who allowed the add-on's public entries before is asked again: until they say yes, no key
  gains the create.

**Rows seen with a held row.** From 0.4.17 on, a read may hang on an entry with `heldBy`, so a member
sees the months their points came from:

```json
{ "table": "lots", "methods": ["GET"], "level": "verified",
  "visibleWith": { "table": "members", "via": "member_id" },
  "select": ["id", "month", "points_left"] }
```

It is one step from the held row, `GET` alone, at level `verified`, with a `select`, and serves no
files. Where the held row still waits for its day (`from`), so do the rows below it.

**Spending what you hold, with no code in the browser.** A read like this shows only a code's last
characters. The holder names a row instead, by typing `held:<key>` where a code goes:

- on a price rule's codes, when the add-on's `adjuster.vouchers.held` names the voucher's holder
  column. Only a row with a holder is found, and the add-on holds it to the proved customer. At the
  desk, a row with no holder may be named too, where the add-on says so (`vouchers.unheld`, see
  [the price question](https://docs.adminium.dev/reference/manifest/#the-price-question));
- on a `lookup` that names `held`, the address column of the codes table. The row is found only when
  that column holds the address this session proved.

Every miss is the answer an unknown code gets. Both need 0.3.71.

#### A shopper's own link

The add-on's link key may open a row as the row's own link (`"own": true`): a link mailed only to
the row's own address (`address`) or handed once to whoever made the row. Such a link reads its
row and may change it in place, so a shopper who saves a design and comes back keeps one design,
one code and one mailed link:

```json
"publicKeys": { "customiser-link": {} },
"publicAccess": [
  { "table": "designs", "methods": ["POST"], "writable": ["base_id", "values", "email"],
    "select": ["id", "code"], "humanCheck": true, "appColumn": "app", "shareLink": "link_token" },
  { "table": "designs", "key": "customiser-link", "methods": ["GET", "PATCH"],
    "select": ["id", "base_id", "values", "state"], "writable": ["base_id", "values"],
    "writableWhen": { "state": ["draft"] },
    "claim": { "by": "token", "column": "link_token", "own": true, "address": "email" } }
]
```

The create through each app's key answers the new row's own link once (`shareLink`): its code,
the add-on's key name, and a session already open on the row through that key, so the page that
saved the design changes it with no claim. The mailed link opens the same row from any device
(`POST /api/v1/public/claim/token`).

A change through the link writes only the columns its entry names, and only while the row holds
one of the values `writableWhen` lists for a column: every such entry names one (an ordered design
is the order's, never the shopper's to change). The column an entry holds to its app
(`appColumn`), the link's own code, its end, its stop and the address it is mailed to are never
written through it, and an `enum` it may set lists its values (`writableValues`). The link makes
no row (`POST`), reaches no row but its own, and a column it does not name is refused `400`. The
human check and a change's `limits` work as on an app's entries. Needs Adminium 0.3.43.

The same entry may also remove its row (`"methods": ["GET", "PATCH", "DELETE"]`): a shopper deletes
their own saved draft (`DELETE /api/v1/public/records/<ref>/<id>`, with the link's session). It is
held to the same `writableWhen` states (an ordered design answers `404`, as a design that is not
there), asks no reason, and reaches no row but its own. The row's files go to the bin as a staff
delete sends them, and a message about it lets go of it (a mailed link stays in the log as sent).
Only an add-on's own link removes a row: `DELETE` on any other entry is refused. Needs Adminium
0.3.43.

#### A row read by its code, by whoever the app signed in

An add-on's entry on each app's key may be read by a session of that app's own sign-in alone
(`level`), and then opens one row by its own code (`unlockBy` with `self`), never a list:

```json
{ "table": "designs", "methods": ["GET"], "select": ["id", "values", "state"], "appColumn": "app",
  "level": "lookup", "unlockBy": { "header": true, "column": "code", "self": true, "length": 16 } }
```

A guest who found their order again reads its lines, each with the code of the design it names
(the app's own entry, read with the order), and opens each design by sending that code in the
`x-adminium-code` header with the session. With no session it is the one `404`; a code no design
of this app has answers an empty list, and counts as a guess. The code is never shown back, and a
shared link's code is never looked up this way. Needs Adminium 0.3.43.

Such a read may show [personal](https://docs.adminium.dev/reference/manifest/#column-rules) columns it selects (a shopper's words on the
design) when the code is 16 characters long (`length: 16`): that is 80 bits of secret, as hard to
find by trying as a shared link's, and whoever holds it holds that one row, as a verified claim
does. A shorter code, or a code of another row that unlocks this one (`unlockBy` without `self`),
shows none: an entry that selects a personal column there is refused where it is written
(`ENDPOINT_PII_NOT_PROVED`). Needs Adminium 0.3.43.

#### Rows that expire

A table of the add-on's own may let its rows go some days after a moment of theirs:

```json
{ "ref": "designs", "expire": { "after": "updated_at", "days": 90,
                                "unless": { "column": "state", "equals": "ordered" } } }
```

| Field | Rule |
|---|---|
| `after` | A `timestamptz` or `date` column of the table: the moment a row's age is counted from. |
| `days` | 1–3650. |
| `unless` | `{ "column", "equals" }`: a row whose column holds the value is kept, however old. An `enum` column's value is one of its values. |
