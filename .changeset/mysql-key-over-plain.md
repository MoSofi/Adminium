---
'@adminium/adapter-mysql': patch
'@adminium/server': patch
---

A MySQL server that signs a user in with `caching_sha2_password` over a plain connection, which the driver no longer completes without TLS, is reported as a TLS problem by its error code, with a hint to add `ssl` to the connection string. It used to be matched on the driver's wording.
