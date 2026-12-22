---
"@adminium/server": patch
---

An app's staff pages may send a film to the video service: with `ADMINIUM_VIDEO_URL` set, its origin is in `connect-src` on `/apps/<key>/[<surface>/]staff/…`, so a lesson editor's browser can `PUT` to the address `POST /api/v1/video/uploads` hands it. Only `connect-src`, only from the environment; every other page keeps its policy.
