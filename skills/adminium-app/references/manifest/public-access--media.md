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
stops playing the column, the person may no longer read the row (a membership that ended, a row
hidden; from 0.4.14) or the file leaves the row. A link the player is refused for (`410
PUBLIC_MEDIA_EXPIRED`, `401 PUBLIC_MEDIA_SESSION_ENDED`) is asked for again, and played from the
second it reached. The page keeps a person's place with `PUT /public/media/positions` every half
minute or so, and reads it back with `GET /public/media/positions`. See
[the REST API](https://docs.adminium.dev/reference/rest-api/#films-recordings-and-captions). Needs Adminium 0.4.0-rc.16.

A film kept on a video service (YouTube, Vimeo, Bunny, Mux, Wistia, Loom, Cloudflare Stream)
plays in that service's own player in a frame. The owner switches each on in Admin › Settings ›
Video players (`PUT /api/v1/settings/media`, `{ "players": ["vimeo"] }`); a customer page Adminium
serves frames only the players switched on (within half a minute of the switch), and loads media
from this server and its file stores.

A media column may instead hold a film kept by a streaming video service the server's operator
set up (`ADMINIUM_VIDEO_URL`, Adminium Video on adminium.app; needs Adminium 0.4.8). The editor
asks `POST /api/v1/video/uploads` (`connectionId`, `table`, `column`, `recordId`) for an upload
address, sends the file there with a `PUT`, and writes the reply's `id` (`vid_…`) into the column.
The column takes only a film uploaded for that record. The link's reply then says
`"kind": "provider"`: its `state` is `processing` until the service has made the film, and once
`ready` its `hlsUrl` is the film's HLS address with a token the server signed, until `expiresAt`.
Ask again before then and play on from the second reached. `thumbnailUrl` is the film's picture and
`storyboardUrl` its small pictures for the time bar (WebVTT). A file's link says `"kind": "file"`.

A film no record holds any more (its record took another or was deleted, or the upload was never
saved) is taken off the service by the daily files sweep, `files.unattachedHours` (a day) after the
sweep first found it so. The service may keep it some days longer as "recently deleted".

A video already kept as a file (one Adminium Studio rendered, one uploaded before) goes to the
service by a pull link instead: `POST /api/v1/video/from-file` with the same fields and the file's
`fileId`. The service fetches the file itself, by a presigned address when the file is in a
bucket, else by a link to this server signed for that file and an hour (this needs
`ADMINIUM_PUBLIC_ORIGIN`). The reply's `id` goes into the column the same way.

The public client's player does all of this for one column of one row
(`@adminium/public-client/player`, with `@videojs/html` 10 in the app's own build):
`mountPlayer(element, { client, target: { ref, rowId, column }, captions, title })` plays a file or
an HLS film in Video.js's default skin (quality, speed, captions, keyboard keys, screen-reader
labels, pictures over the time bar), says "being prepared", "hours used up" or "signed out" in the page's language, renews the
link before it ends, and keeps the person's place.
