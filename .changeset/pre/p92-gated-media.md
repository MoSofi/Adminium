---
'@adminium/server': patch
'@adminium/manifest': patch
'@adminium/meta': patch
---

A course's films play for the person signed in to it. An app entry may now name `media`: file columns a page plays in a `<video>`, an `<audio>` or a `<track>`. The page asks `POST /public/media/{ref}/{row}/{column}` for a link bound to the key, the session, the row, the column and the file, lasting the film's length and half an hour; the player plays it in pieces with no header, from this server or, for an S3 store, from a minutes-long address made again for each request. The link stops when the session ends, the key is revoked or the file leaves the row, and a link changed in any part is refused. An open entry's films play for anyone. `PUT/GET /public/media/positions` keep where a person stopped. The owner switches on the video services a customer page may frame (YouTube, Vimeo, Bunny, Mux, Wistia, Loom, Cloudflare Stream) with `PUT /api/v1/settings/media`. A column of films and recordings may take files up to 2 GiB. The words need Adminium 0.4.0-rc.16.
