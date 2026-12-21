<!-- produced from apps/server/openapi.json (paths under /api/v1/public); do not edit -->

# The public API: every route

Every request carries the browser key: `Authorization: Bearer <publishable key>`. A customer screen
does not call these by hand: `@adminiumjs/public-client` wraps them. This table is for checking
that a route exists and what it answers.

| Method | Path | What | Answers |
|---|---|---|---|
| `GET` | `/api/v1/public-api` |  | 200 |
| `PUT` | `/api/v1/public-api` |  | 200 |
| `GET` | `/api/v1/public-api/stats` |  | 200 |
| `GET` | `/api/v1/public-endpoints` |  | 200 |
| `POST` | `/api/v1/public-endpoints/check` |  | 200 |
| `PUT` | `/api/v1/public-endpoints/{connectionId}/{ref}` |  | 200 |
| `DELETE` | `/api/v1/public-endpoints/{connectionId}/{ref}` |  | 200 |
| `POST` | `/api/v1/public-endpoints/{connectionId}/{ref}/rename` |  | 200 |
| `GET` | `/api/v1/public-keys` |  | 200 |
| `POST` | `/api/v1/public-keys` |  | 201 |
| `DELETE` | `/api/v1/public-keys/{id}` |  | 200 |
| `PUT` | `/api/v1/public-keys/{id}/classrooms` |  | 200 |
| `GET` | `/api/v1/public-keys/{id}/reveal` |  | 200 |
| `POST` | `/api/v1/public-keys/{id}/rotate` |  | 200 |
| `GET` | `/api/v1/public-scopes` |  | 200 |
| `POST` | `/api/v1/public-scopes` |  | 201 |
| `PATCH` | `/api/v1/public-scopes/{id}` |  | 200 |
| `DELETE` | `/api/v1/public-scopes/{id}` |  | 200 |
| `DELETE` | `/api/v1/public/account` |  | 200, 401, 403, 404, 409, 429, 503 |
| `GET` | `/api/v1/public/account/data` |  | 401, 403, 404, 429, 503 |
| `GET` | `/api/v1/public/add-ons/{key}/settings` |  | 200, 401, 403, 404, 429, 503 |
| `GET` | `/api/v1/public/assets/{keyId}/{ref}/{rowId}/{column}/{fileId}` |  | 404, 429, 503 |
| `GET` | `/api/v1/public/availability/{ref}` |  | 200, 400, 401, 403, 404, 429, 503 |
| `GET` | `/api/v1/public/calendar-feed` |  | 200, 401, 403, 404, 429, 503 |
| `DELETE` | `/api/v1/public/calendar-feed` |  | 200, 401, 403, 404, 429, 503 |
| `POST` | `/api/v1/public/calendar-feed/renew` |  | 200, 401, 403, 404, 429, 503 |
| `GET` | `/api/v1/public/challenge` |  | 200, 400, 401, 403, 429, 503 |
| `POST` | `/api/v1/public/claim` |  | 200, 401, 403, 429, 503 |
| `POST` | `/api/v1/public/claim/code` |  | 200, 400, 401, 403, 404, 409, 429, 503 |
| `POST` | `/api/v1/public/claim/link` |  | 202, 400, 401, 403, 429, 503 |
| `POST` | `/api/v1/public/claim/link/peek` |  | 200, 401, 403, 410, 429, 503 |
| `POST` | `/api/v1/public/claim/link/resend` |  | 202, 401, 403, 429, 503 |
| `POST` | `/api/v1/public/claim/link/verify` |  | 200, 401, 403, 409, 410, 429, 503 |
| `POST` | `/api/v1/public/claim/row-confirm/peek` |  | 200, 401, 403, 410, 429, 503 |
| `POST` | `/api/v1/public/claim/row-confirm/take` |  | 200, 401, 403, 410, 429, 503 |
| `POST` | `/api/v1/public/claim/row-link/renew` |  | 202, 401, 403, 429, 503 |
| `POST` | `/api/v1/public/claim/token` |  | 200, 401, 403, 404, 410, 429, 503 |
| `POST` | `/api/v1/public/claim/verify` |  | 200, 401, 403, 404, 410, 429, 503 |
| `GET` | `/api/v1/public/config` |  | 200, 401, 403, 429, 503 |
| `POST` | `/api/v1/public/desk/files` |  | 200, 400, 401, 403, 404, 413, 415, 422, 429, 503, 507 |
| `GET` | `/api/v1/public/desk/help/files/{id}` |  | 401, 403, 404, 429, 503 |
| `GET` | `/api/v1/public/desk/help/popular` |  | 200, 400, 401, 403, 404, 409, 429, 503 |
| `GET` | `/api/v1/public/desk/help/search` |  | 200, 400, 401, 403, 404, 409, 429, 503 |
| `GET` | `/api/v1/public/desk/requests` |  | 200, 400, 401, 403, 404, 409, 429, 503 |
| `POST` | `/api/v1/public/desk/requests` |  | 200, 400, 401, 403, 404, 409, 429, 503 |
| `POST` | `/api/v1/public/desk/requests/confirm-again` |  | 202, 400, 401, 403, 404, 409, 429, 503 |
| `POST` | `/api/v1/public/desk/requests/withdraw` |  | 200, 400, 401, 403, 404, 409, 429, 503 |
| `GET` | `/api/v1/public/desk/requests/{code}` |  | 200, 400, 401, 403, 404, 409, 429, 503 |
| `GET` | `/api/v1/public/desk/requests/{code}/files/{id}` |  | 401, 403, 404, 429, 503 |
| `POST` | `/api/v1/public/desk/requests/{code}/reopen` |  | 200, 400, 401, 403, 404, 409, 429, 503 |
| `POST` | `/api/v1/public/desk/requests/{code}/reply` |  | 200, 400, 401, 403, 404, 409, 429, 503 |
| `POST` | `/api/v1/public/desk/requests/{code}/solve` |  | 200, 400, 401, 403, 404, 409, 429, 503 |
| `GET` | `/api/v1/public/documents` |  | 200, 400, 401, 404, 429, 503 |
| `POST` | `/api/v1/public/documents/render` |  | 200, 201, 400, 401, 403, 404, 429, 503 |
| `GET` | `/api/v1/public/documents/{id}` |  | 200, 401, 404, 429, 503 |
| `GET` | `/api/v1/public/documents/{id}/content` |  | 401, 404, 429, 503 |
| `POST` | `/api/v1/public/documents/{id}/email` |  | 200, 401, 404, 429, 503 |
| `POST` | `/api/v1/public/enrol/{ref}/{id}` |  | 200, 201, 400, 401, 403, 404, 409, 429, 503 |
| `GET` | `/api/v1/public/files/{ref}/{rowId}/{column}` |  | 401, 403, 404, 429, 503 |
| `GET` | `/api/v1/public/guardians` |  | 200, 401, 403, 404, 429, 503 |
| `POST` | `/api/v1/public/guardians/{id}/accept` |  | 200, 401, 403, 404, 409, 429, 503 |
| `POST` | `/api/v1/public/guardians/{id}/end` |  | 200, 401, 403, 404, 409, 429, 503 |
| `POST` | `/api/v1/public/guardians/{id}/prove` |  | 200, 401, 403, 404, 409, 429, 503 |
| `GET` | `/api/v1/public/legal` |  | 200, 401, 403, 429, 503 |
| `GET` | `/api/v1/public/legal/versions/{number}` |  | 200, 401, 403, 404, 429, 503 |
| `PUT` | `/api/v1/public/media/positions` |  | 200, 401, 403, 404, 429, 503 |
| `GET` | `/api/v1/public/media/positions` |  | 200, 400, 401, 403, 404, 429, 503 |
| `GET` | `/api/v1/public/media/{*}` |  | 401, 403, 404, 410, 429, 503 |
| `POST` | `/api/v1/public/media/{ref}/{rowId}/{column}` |  | 200, 401, 403, 404, 429, 503 |
| `POST` | `/api/v1/public/memberships/accept-price` |  | 200, 400, 401, 403, 404, 409, 429, 503 |
| `GET` | `/api/v1/public/memberships/available` |  | 200, 400, 401, 403, 404, 409, 429, 503 |
| `POST` | `/api/v1/public/memberships/cancel` |  | 200, 400, 401, 403, 404, 409, 429, 503 |
| `POST` | `/api/v1/public/memberships/cancel-form` |  | 202, 400, 401, 403, 404, 409, 429, 503 |
| `POST` | `/api/v1/public/memberships/change` |  | 200, 400, 401, 403, 404, 409, 429, 503 |
| `POST` | `/api/v1/public/memberships/join` |  | 200, 400, 401, 403, 404, 409, 429, 503 |
| `POST` | `/api/v1/public/memberships/manage` |  | 200, 400, 401, 403, 404, 409, 429, 503 |
| `GET` | `/api/v1/public/memberships/mine` |  | 200, 400, 401, 403, 404, 409, 429, 503 |
| `POST` | `/api/v1/public/memberships/pause` |  | 200, 400, 401, 403, 404, 409, 429, 503 |
| `POST` | `/api/v1/public/memberships/pause-preview` |  | 200, 400, 401, 403, 404, 409, 429, 503 |
| `POST` | `/api/v1/public/memberships/pay` |  | 200, 400, 401, 403, 404, 409, 429, 503 |
| `POST` | `/api/v1/public/memberships/preview` |  | 200, 400, 401, 403, 404, 409, 429, 503 |
| `POST` | `/api/v1/public/memberships/resume` |  | 200, 400, 401, 403, 404, 409, 429, 503 |
| `POST` | `/api/v1/public/memberships/start` |  | 200, 400, 401, 403, 404, 409, 429, 503 |
| `POST` | `/api/v1/public/memberships/undo-cancel` |  | 200, 400, 401, 403, 404, 409, 429, 503 |
| `POST` | `/api/v1/public/memberships/withdraw` |  | 200, 400, 401, 403, 404, 409, 429, 503 |
| `GET` | `/api/v1/public/payments/available` |  | 200, 401, 429, 503 |
| `POST` | `/api/v1/public/payments/start` |  | 200, 401, 403, 404, 409, 429, 503 |
| `GET` | `/api/v1/public/payments/state` |  | 200, 401, 404, 429, 503 |
| `GET` | `/api/v1/public/pictures/{keyId}/{ref}/{rowId}/{column}/{fileId}` |  | 404, 429, 503 |
| `GET` | `/api/v1/public/records/{ref}` |  | 200, 401, 404, 429, 503 |
| `POST` | `/api/v1/public/records/{ref}` |  | 200, 201, 400, 401, 403, 404, 409, 429, 503 |
| `POST` | `/api/v1/public/records/{ref}/batch` |  | 200, 400, 401, 403, 404, 429, 503 |
| `POST` | `/api/v1/public/records/{ref}/dry-run` |  | 200, 400, 401, 403, 404, 409, 429, 503 |
| `GET` | `/api/v1/public/records/{ref}/{id}` |  | 200, 401, 404, 429, 503 |
