---
"@adminium/server": minor
"@adminium/meta": minor
"@adminium/public-client": minor
"@adminium/i18n": patch
---

A media column can hold a film kept by a streaming video service (`video-provider@1`). With `ADMINIUM_VIDEO_URL`, `ADMINIUM_VIDEO_API_KEY` and `ADMINIUM_VIDEO_WEBHOOK_SECRET` set (adminium.app sets them on a deployment whose video is on), a lesson editor asks `POST /api/v1/video/uploads` for an upload address for one record's column, the browser sends the file straight to the service, and the service's signed webhook (`POST /api/v1/integrations/video/webhook`) says when the film is ready. The film's `vid_` id is written into the column, and the column takes only a film uploaded for that record. `POST /public/media/...` then hands out the service's HLS address with a token this server signs itself, for the film's length and half an hour and never past the session; it says `processing` until the film is ready. The server makes its signing key at the service once and keeps the private half sealed. "Sign out everywhere" tells the service to refuse that person's tokens. The service's origin is added to `media-src`, `connect-src` and `img-src` on an app's customer pages only. A film no record holds any more is taken off the service by the daily files sweep, `files.unattachedHours` after the sweep first found it so. `mediaLink()` in the public client now answers `kind: 'file'` or `kind: 'provider'`.
