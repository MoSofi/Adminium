<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Public access — Pictures; do not edit -->

# Manifest spec: Public access — Pictures

### Pictures

`pictures` lists 1–4 image columns any visitor may see through the rows an entry reads: a dish's
photo on the menu, a room type's picture.

```json
{ "table": "menu_items", "methods": ["GET"], "select": ["id", "name", "price", "photo"], "pictures": ["photo"] }
```

Each is a `text` column with `semantic: "image"` (a picture column's `file` rule beside it, or none), in `select`, never writable, never personal or
kept from readers, and not one of the entry's `files`. The entry only reads rows, on the app's
`customer` key. A picture is served at `GET /api/v1/public/pictures/…` only for the row it is
attached to, cleaned once and kept beside its file, and only up to 5 MiB (5242880 bytes). So a
column listed here takes no larger file: an upload or a chosen file above 5 MiB is refused, saying
customers see the column's pictures, whatever the column's own `maxBytes` says. A `file` rule with a
larger `maxBytes` is a warning. See
[Pictures on public pages](https://docs.adminium.dev/guides/apps/public-pictures/).

On an entry read at level `verified` with a `claimedBy`, a `visibleWith` or `holds`, the same word
shows the pictures to **signed-in people only**: whoever may read the row, for as long as they may.
There a column may also be `json` with a `file` rule that takes only pictures (the photos of a post).

```json
{ "table": "posts", "methods": ["GET"], "level": "verified", "select": ["id", "title", "photos"],
  "holds": { "membership": { "table": "memberships" } }, "pictures": ["photos"] }
```

The page asks `POST /api/v1/public/picture-links/{ref}` for addresses, each also in a small size.
See [Pictures only members see](https://docs.adminium.dev/guides/apps/public-pictures/#pictures-only-members-see). Needs
Adminium 0.4.14.
