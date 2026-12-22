---
"@adminium/server": patch
---

An S3 storage destination takes large files in parts: from 64 MiB a file is a multipart upload, in parts of 16 MiB or more (never more than 10,000), each sent with its own length and hash, and the upload is taken back when a part is refused. A request the bucket answers with 429, 500, 502, 503 or 504, or a connection that drops, is tried again up to three times; a refusal (a 403, a wrong signature, an address the network guard refuses) is not. `ADMINIUM_STORAGE_URL` now also gives a new key to the destination that holds the same bucket (the same endpoint, bucket and prefix), so a host that rotates a bucket's key can hand the new one over on the next boot; anything else about an existing destination is still left as it is.
