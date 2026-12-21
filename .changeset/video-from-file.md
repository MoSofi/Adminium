---
"@adminium/server": patch
"@adminium/i18n": patch
---

A video already kept as a file (one Adminium Studio rendered) can be handed to the video service: `POST /api/v1/video/from-file` names the record, its file column and the file, and the service fetches the file itself, by a presigned address when the file is in a bucket, else by a link to this server signed for that one file and an hour (`GET /api/v1/integrations/video/pull/<token>`, which needs `ADMINIUM_PUBLIC_ORIGIN`). The person needs `update` on the record, and the file must be a video they uploaded or one of that record's own. The reply's `vid_` id goes into the column as an upload's does.
