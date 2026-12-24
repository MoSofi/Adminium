---
title: Pictures on public pages
description: How an app shows staff-uploaded pictures, such as a show's poster or a dish's photo, to every visitor, what Adminium cleans out of them first, and what a page puts in an img tag.
---

A box office shows each show's poster, and a restaurant's menu shows each dish. Staff upload the
picture in the staff screens, and every visitor sees it on the app's public pages. An `<img>` sends
no key and no session, so these pictures are served by a route of their own. It asks for neither,
and serves a picture only when the app declared it public and the row it belongs to is one anyone
may read.

## Declaring them

A picture lives in an **image column**: a text column with `"semantic": "image"`, which holds the
file Adminium keeps for it. Give it a file rule that takes pictures only, and it is a **picture
column**: staff upload or choose its picture in the dashboard, and a sample row may give it one of
the bundle's pictures (`{ "@asset": "<label>" }`).

```json
{ "ref": "poster", "type": "text", "nullable": true, "semantic": "image",
  "rules": { "file": { "accept": ["png", "jpeg", "webp", "gif"], "maxBytes": 5242880 } } }
```

`5242880` is 5 MiB, the largest picture served to visitors (see [Sizes and types](#sizes-and-types)).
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
| The entry | Is for every visitor: no `claim`, `claimedBy` or `visibleWith`. For signed-in people, see [Pictures only members see](#pictures-only-members-see); a person's own files are `files` ([Files and documents](/guides/apps/public-access/#files-and-documents)). |
| `key` | The app's `customer` key. |
| Each column | Text with `semantic: "image"`; a file rule beside it takes pictures only. |
| Each column | In `select`, when the entry has one. |
| Each column | Not written by the entry (`writable` or `defaults`). |
| Each column | Not in the entry's `files`. |
| Each column | Not kept from readers: not a secret, not a code, not a shared link's code. |
| Each column | Not personal data (`personal: true`). |

See the [manifest reference](/reference/manifest/#pictures).

## What a page puts in `<img src>`

`/public/config` says where the key's pictures are, and which columns of each entry are pictures:

```json
{ "data": { "pictures": "/api/v1/public/pictures/pbk_01J9Z6Q4M2V8XK3T7B5N0R4WQE", "refs": { "boxoffice_events": { "pictures": ["poster"] } } } }
```

The address is built from the key's id, never its token. An app that runs as several instances has
a key for each, so each instance's pictures have their own addresses. A picture's full address
names the entry, the row, the column and the file:

```text
GET /api/v1/public/pictures/{keyId}/{ref}/{rowId}/{column}/{fileId}
```

The row's column holds the file, either as its id (`file_…`) or as its content address
(`…/api/v1/files/file_…/content`). `@adminiumjs/public-client` turns the value into the address:

```ts
import { pictureUrl } from '@adminiumjs/public-client';

const config = await client.config();
const { data: events } = await client.list('boxoffice_events');
for (const event of events) {
  const src = pictureUrl(baseUrl, config, 'boxoffice_events', event.id, 'poster', event.poster);
  // null: no picture Adminium keeps (empty, or a link elsewhere). Show the page's own tile.
}
```

`pictureUrl` answers null when the entry shows no picture in that column, or the value names no
file Adminium keeps.

## When a picture is served

The file id alone is never enough: ids are handed out in order, so a neighbour's is easy to guess.
A picture is served only when all of these hold at the time it is asked for:

- **The key** is live, is the app's customer key, and is not bound to a staff screen.
- **The entry** is one of the key's reads that shows this column as a picture to every visitor.
- **The row** is read through the entry's own filters: a show not yet published or a dish off
  the menu is no row at all. Its column names exactly this file, so the address of a picture
  since replaced answers nothing.
- **The file** is live, on the key's own database, and attached to this very row. Adminium
  attaches a file to the row whose column is saved with it, through the staff screens or the data
  API. A file id another row's column was made to name is nothing.
- **The bytes** are a picture, within the sizes [below](#sizes-and-types).

Every refusal is the same `404` `PUBLIC_REF_NOT_FOUND`: which rule said no is nobody's business.

While the public API, the app or its customer side is off, the answer is `503`
(`PUBLIC_API_DISABLED`, `APP_DISABLED`, `SURFACE_OFF`), and `PUBLIC_KEY_OFF` while the key's switch
in the settings row is off.

## Cleaned once, and kept

Staff upload what their camera made. Before a stranger's browser gets it, Adminium reads the file
again and takes out what the camera wrote beside the picture: where it was taken (a kitchen, a
home), the device, comments and XMP.

| Type | What is kept |
|---|---|
| JPEG | The image, its JFIF block, colour profile and Adobe colour block. Nothing after the image's end, and between the scans of a progressive picture the same blocks go as before the first. |
| PNG | Its pixels, palette, transparency, colour chunks, physical size and an animation's frames. Any other chunk goes, including text, time, Exif, a content credential and private chunks: a chunk Adminium does not know is one it cannot vouch for. |
| WebP | Its image (lossy, lossless, alpha), extended header, animation and colour profile. Exif, XMP and any unknown chunk go. |
| GIF | Its frames and its loop. Comments and other application blocks go. |

A picture is cleaned **once**, the first time anyone asks for it. The cleaned copy is kept beside
the original file, in the same storage, and served from there after that, even after a restart or
from another server. It goes when the original does. The original is never changed.

At most two pictures are cleaned at once on a server, and one for any one visitor. A request past
that is answered `503` `PUBLIC_UPSTREAM_UNAVAILABLE` with `Retry-After: 1`.

## Caching

A picture is served for any page to show, and for browsers and caches to keep:

| Header | Value |
|---|---|
| `cache-control` | `public, max-age=604800, immutable`: a week |
| `etag` | `"p2-"` and a SHA-256 of the bytes served, never of the original |
| `content-disposition` | `inline`, named after the column (`poster.jpg`), never the name staff gave the file |
| `access-control-allow-origin` | `*` |
| `cross-origin-resource-policy` | `cross-origin` |
| `content-security-policy` | `default-src 'none'; sandbox` |
| `x-content-type-options` | `nosniff` |
| `referrer-policy` | `no-referrer` |

A browser that sends the tag back in `If-None-Match` gets `304`, answered before the picture is
opened and without counting against the key. The address never changes for a given picture: a new
picture is a new file, and so a new address.

The `p2-` prefix is the version of the cleaning. When the cleaning changes, the prefix changes, and
browsers fetch each picture once more.

## Sizes and types

| Rule | Limit |
|---|---|
| Type | PNG, JPEG, WebP or GIF, by what the file's bytes are. SVG is never served: it can carry script. |
| File size | 5 MiB (5242880 bytes) at most. |
| Picture size | 8192 pixels a side at most. |
| Frames | 500 at most in an animation (or scans in a progressive JPEG). Every frame lies inside the picture. |

A picture outside these is not served, and answers `404`. A photo resized for the web is far
smaller than any of them.

The file size is held where the picture is chosen, so a picture staff save is one visitors see. A
column listed in `pictures` takes no file over 5 MiB, whatever its own `maxBytes` says: an upload
or a picture chosen with **Choose existing…** is refused with "Customers see these pictures, so each
can be at most 5 MB." The validator warns about a picture column whose `maxBytes` is larger, and the
Designer always writes `5242880`. A picture saved before this rule (or written by a door that is not
a person's) and over the limit still answers `404`; the server's log says why.

## Pictures only members see

The photos in a members' post, or of a course's lesson, are for the people who may read that row, and
for as long as they may. Name them in `pictures` on an entry read at level `verified` with a
`claimedBy`, a `visibleWith` or `holds` (Adminium 0.4.14):

```json
{ "table": "posts", "methods": ["GET"], "level": "verified", "select": ["id", "title", "cover", "photos"],
  "filters": [{ "column": "hidden", "op": "eq", "value": false }],
  "holds": { "membership": { "table": "memberships" } },
  "pictures": ["cover", "photos"] }
```

The rules above hold, but two: the entry is one people sign in to, and a column may also be `json`
with a file rule that takes only pictures (`"maxCount"` says how many). `pictureUrl` answers null for
these columns.

`/public/config` leaves out every entry with `holds`, and with it the `memberPictures` of the doors a
member's pictures mostly come from: it is read by anybody, and says nothing of what a membership
opens. Keep the list of those entries and their picture columns in your page. You wrote them in the
manifest, so you know them.

An `<img>` sends no session, so the page asks for addresses first, once for a whole page of rows:

```ts
const { data: posts } = await client.list('posts_verified');
const links = await client.pictureLinks('posts_verified', 'photos', posts.map((post) => post.id));
for (const link of links) {
  // link.id: the row · link.n: which of its pictures · link.small: 640 pixels at most, for the list
  image.src = link.small;
}
```

**An address is no permission.** Each time a browser asks for the picture, Adminium asks again whether
the person who was given it is still signed in, and may still read the row: the entry's filters, its
claim, its parent, and what the person holds. A picture is gone within two seconds of a membership
ending, a post being hidden, or a picture being replaced. The reader's own browser keeps a copy, and
asks before it shows it again.

An address passed on is worth little: it shows the picture only inside a page of the app, only while
the person it was made for may see it, and for ten to fifteen minutes. Somebody determined can still
save a picture they can see, as they could photograph their screen. For a picture shown later than
`expiresAt`, ask again.

**The small size** is a WebP of at most 640 pixels on its longer side. Adminium makes it the first
time it is asked for, and keeps it beside the file. A GIF, a picture already that small, one of more
than 12.5 million pixels (4032 × 3024 still fits) and a JPEG of more than 50 scans have none: `small`
then shows the picture as it is. For photos of newer phones, let your page shrink them before the
upload. The picture is shown as it is too while the server is busy making others, or when one takes
longer than 4 seconds; the small one is then made another time.

**Films** (`media`) are asked again the same way, for every piece Adminium sends itself. Where another
service sends the film, somebody put out keeps the address they already have for a while: 5 minutes
with S3 storage, and with a video service the film's length and 30 minutes more. A new address is
refused at once.

A page on another website address than Adminium's must send its origin with its pictures, as browsers
do unless told not to: do not set `Referrer-Policy: no-referrer` on it.

## Rate limits

| What | Limit |
|---|---|
| One visitor | 1,200 pictures a minute, counted before the key is looked up |
| One signed-in person | 120 requests a minute for the addresses of one entry's pictures, apart from reading its list |
| The whole key | 6,000 pictures a minute, every visitor together. A `304` does not count. |

Over a limit, the answer is `429` `PUBLIC_RATE_LIMITED` with `Retry-After`. An address that keeps
naming keys that do not exist is refused before the lookup. See the
[REST API reference](/reference/rest-api/) and the [errors reference](/reference/errors/).

## Upgrading

Pictures cleaned by an earlier version carry an older tag, so each browser fetches each picture
once more after the upgrade.
