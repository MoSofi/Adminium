---
"@adminium/server": patch
"@adminium/manifest": patch
---

A list of files a signed-in person reads back: an entry's `files` may name a `json` column holding a list of files (a learner's on a hand-in), and `GET /public/files/<entry>/<row>/<column>?file=<id>` serves the one asked for among those the row holds. Word `publicAccess.files.list`, from 0.4.0-rc.20. A change of a list column keeps the files the row already holds (it was refused `file-not-here` when nothing else read the stored row), and a written list answers as an array on SQLite too.
