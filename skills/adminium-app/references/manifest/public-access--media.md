<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Public access — Media; do not edit -->

# Manifest spec: Public access — Media

### Media

`media` lists 1–8 file columns a page plays in a `<video>`, an `<audio>` or a `<track>`: a lesson's
film, a recorded class, its captions.

```json
{ "table": "lessons", "methods": ["GET"], "select": ["id", "title", "film", "captions"],
  "claimedBy": { "table": "students", "column": "student_id" }, "media": ["film", "captions"] }
```

Each is a `text` column with a [`file` rule](https://docs.adminium.dev/reference/manifest/#files-in-a-column), in `select` and never writable.
On an entry a person signs in to (a `claim`, `claimedBy`, `visibleWith` or `holds`) a film plays
for a session only. On any other entry it plays for anyone, and that entry only reads rows, on the
app's `customer` key, with no `unlockBy` or `level`, and its media columns are never personal, kept
from readers or uploaded into by guests.

A player sends no header, so a page asks for a link first:
`POST /api/v1/public/media/{ref}/{rowId}/{column}`, with the key and the person's session, for the
file the column of that row names, read as `GET /public/files` reads it. The reply's `data.path` is set as
the player's source on the API's origin; it lasts the film's length and half an hour (three hours
when its length is unknown), and is refused once the session ends, the key is revoked, the entry
stops playing the column or the file leaves the row. A link the player is refused for (`410
PUBLIC_MEDIA_EXPIRED`, `401 PUBLIC_MEDIA_SESSION_ENDED`) is asked for again, and played from the
second it reached. The page keeps a person's place with `PUT /public/media/positions` every half
minute or so, and reads it back with `GET /public/media/positions`. See
[the REST API](https://docs.adminium.dev/reference/rest-api/#films-recordings-and-captions). Needs Adminium 0.4.0-rc.16.

A film kept on a video service (YouTube, Vimeo, Bunny, Mux, Wistia, Loom, Cloudflare Stream)
plays in that service's own player in a frame. The owner switches each on in Studio › Settings ›
Video players (`PUT /api/v1/settings/media`, `{ "players": ["vimeo"] }`); a customer page Adminium
serves frames only the players switched on (within half a minute of the switch), and loads media
from this server and its file stores.
