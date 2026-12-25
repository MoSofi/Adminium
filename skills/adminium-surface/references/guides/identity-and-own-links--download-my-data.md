<!-- produced from apps/docs/src/content/docs/guides/apps/identity-and-own-links.md § Download my data; do not edit -->

# Guests, their details and their own links: Download my data

With `"download": true` on the same identity entry, a guest downloads what the install keeps about
them: `GET /api/v1/public/account/data`, with `downloadMyData()` in the client, as a `.zip` (a JSON
and a CSV file per kind of record, within this app's install only). A row under their address with
another person's name on it is left out, and `read-me.txt` says which rows were found by the address
alone. It asks for a mailbox proved in the last 10 minutes, as deleting does (`403`
`PUBLIC_CODE_STEP_UP`). Needs Adminium 0.4.0-rc.17.
