<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Public access — Download my data; do not edit -->

# Manifest spec: Public access — Download my data

### Download my data

`"download": true` on an identity entry that signs people in by email lets a person download what
the install keeps about them (`GET /api/v1/public/account/data`, `downloadMyData()` in the client),
with a code confirmed or a link pressed in the last ten minutes, else `403` `PUBLIC_CODE_STEP_UP`.
The answer is a `.zip` with a JSON and a CSV file per kind of record: what the privacy download in
Admin finds under the person's proved address, within this app's install only (their own row,
the rows that name them, what the consent log holds of them), without the rows that carry another
person's name. It is never kept by a browser or a
cache, and the audit keeps the counts, never the rows. Needs Adminium 0.4.0-rc.17 (the word
`publicAccess.download`).
