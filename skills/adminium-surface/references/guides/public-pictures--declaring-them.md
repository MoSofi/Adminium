<!-- produced from apps/docs/src/content/docs/guides/apps/public-pictures.md § Declaring them; do not edit -->

# Pictures on public pages: Declaring them

A picture lives in an **image column**: a text column with `"semantic": "image"`, which holds the
file Adminium keeps for it. Give it a file rule that takes pictures only, and it is a **picture
column**: staff upload or choose its picture in the dashboard, and a sample row may give it one of
the bundle's pictures (`{ "@asset": "<label>" }`).

```json
{ "ref": "poster", "type": "text", "nullable": true, "semantic": "image",
  "rules": { "file": { "accept": ["png", "jpeg", "webp", "gif"], "maxBytes": 5242880 } } }
```

`5242880` is 5 MiB, the largest picture served to visitors (see [Sizes and types](https://docs.adminium.dev/guides/apps/public-pictures/#sizes-and-types)).
A column visitors see takes no larger picture, so give it that `maxBytes` or less.

A read-only entry of the guests' key names its image columns in `pictures`:

```json
{ "table": "events", "methods": ["GET"], "select": ["id", "name", "starts_at", "poster"], "pictures": ["poster"] }
```

The validator refuses `pictures` unless all of these hold:

| Field | Rule |
|---|---|
| `pictures` | 1 to 6 columns of the entry's table (1 to 4 before Adminium 0.3.91). |
| The entry | Only reads rows: `methods` is `["GET"]`, and it is not an availability entry. |
| The entry | Is for every visitor: no `claim`, `claimedBy` or `visibleWith`. For signed-in people, see [Pictures only members see](https://docs.adminium.dev/guides/apps/public-pictures/#pictures-only-members-see); a person's own files are `files` ([Files and documents](https://docs.adminium.dev/guides/apps/public-access/#files-and-documents)). |
| `key` | The app's `customer` key. |
| Each column | Text with `semantic: "image"`; a file rule beside it takes pictures only. |
| Each column | In `select`, when the entry has one. |
| Each column | Not written by the entry (`writable` or `defaults`). |
| Each column | Not in the entry's `files`. |
| Each column | Not kept from readers: not a secret, not a code, not a shared link's code. |
| Each column | Not personal data (`personal: true`). |

See the [manifest reference](https://docs.adminium.dev/reference/manifest/#pictures).
