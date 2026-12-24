<!-- produced from apps/docs/src/content/docs/guides/apps/public-pictures.md § Pictures only members see; do not edit -->

# Pictures on public pages: Pictures only members see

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
