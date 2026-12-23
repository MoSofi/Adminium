<!-- produced from apps/server/openapi.json (paths under /api/v1/public); do not edit -->

# The public API: every route

Every request carries the browser key: `Authorization: Bearer <publishable key>`. A customer screen
does not call these by hand: `@adminiumjs/public-client` wraps them. This table is for checking
that a route exists and what it answers.

| Method | Path | What | Answers |
|---|---|---|---|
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
| `POST` | `/api/v1/public/passes/enter` |  | 200, 400, 401, 403, 404, 409, 429, 503 |
| `GET` | `/api/v1/public/passes/{id}` |  | 200, 400, 401, 403, 404, 409, 429, 503 |
| `GET` | `/api/v1/public/payments/available` |  | 200, 401, 429, 503 |
| `POST` | `/api/v1/public/payments/start` |  | 200, 401, 403, 404, 409, 429, 503 |
| `GET` | `/api/v1/public/payments/state` |  | 200, 401, 404, 429, 503 |
| `POST` | `/api/v1/public/picture-links/{ref}` |  | 200, 400, 401, 403, 404, 429, 503 |
| `GET` | `/api/v1/public/pictures/{keyId}/{ref}/{rowId}/{column}/{fileId}` |  | 404, 429, 503 |
| `GET` | `/api/v1/public/proofs/{table}/{id}` |  | 200, 400, 401, 403, 404, 409, 413, 415, 422, 429, 503, 507 |
| `POST` | `/api/v1/public/proofs/{table}/{id}` |  | 200, 400, 401, 403, 404, 409, 413, 415, 422, 429, 503, 507 |
| `DELETE` | `/api/v1/public/proofs/{table}/{id}` |  | 200, 400, 401, 403, 404, 409, 413, 415, 422, 429, 503, 507 |
| `GET` | `/api/v1/public/records/{ref}` |  | 200, 401, 404, 429, 503 |
| `POST` | `/api/v1/public/records/{ref}` |  | 200, 201, 400, 401, 403, 404, 409, 429, 503 |
| `POST` | `/api/v1/public/records/{ref}/batch` |  | 200, 400, 401, 403, 404, 429, 503 |
| `POST` | `/api/v1/public/records/{ref}/dry-run` |  | 200, 400, 401, 403, 404, 409, 429, 503 |
| `GET` | `/api/v1/public/records/{ref}/{id}` |  | 200, 401, 404, 429, 503 |
| `PATCH` | `/api/v1/public/records/{ref}/{id}` |  | 200, 400, 401, 404, 409, 429, 503 |
| `PUT` | `/api/v1/public/records/{ref}/{id}` |  | 200, 400, 401, 404, 409, 429, 503 |
| `DELETE` | `/api/v1/public/records/{ref}/{id}` |  | 200, 400, 401, 404, 429, 503 |
| `GET` | `/api/v1/public/records/{ref}/{id}/calendar` |  | 200, 401, 403, 404, 429, 503 |
| `POST` | `/api/v1/public/records/{ref}/{id}/dry-run` |  | 200, 400, 401, 404, 409, 429, 503 |
| `POST` | `/api/v1/public/records/{ref}/{id}/new-link` |  | 202, 401, 403, 404, 409, 429, 503 |
| `GET` | `/api/v1/public/records/{ref}/{id}/quiz` |  | 200, 400, 401, 403, 404, 409, 429, 503 |
| `POST` | `/api/v1/public/records/{ref}/{id}/quiz/attempts` |  | 200, 201, 400, 401, 403, 404, 409, 429, 503 |
| `GET` | `/api/v1/public/records/{ref}/{id}/quiz/attempts/{n}` |  | 200, 400, 401, 403, 404, 409, 429, 503 |
| `PUT` | `/api/v1/public/records/{ref}/{id}/quiz/attempts/{n}/answers` |  | 200, 400, 401, 403, 404, 409, 429, 503 |
| `POST` | `/api/v1/public/records/{ref}/{id}/quiz/attempts/{n}/hand-in` |  | 200, 400, 401, 403, 404, 409, 429, 503 |
| `GET` | `/api/v1/public/records/{ref}/{id}/quiz/attempts/{n}/result` |  | 200, 400, 401, 403, 404, 409, 429, 503 |
| `GET` | `/api/v1/public/records/{ref}/{id}/review` |  | 200, 401, 403, 404, 429, 503 |
| `POST` | `/api/v1/public/records/{ref}/{id}/review` |  | 201, 400, 401, 403, 404, 409, 429, 503 |
| `POST` | `/api/v1/public/records/{ref}/{id}/withdraw` |  | 201, 401, 403, 404, 409, 422, 429, 503 |
| `POST` | `/api/v1/public/review-link` |  | 200, 401, 403, 404, 429, 503 |
| `POST` | `/api/v1/public/review-link/take` |  | 201, 400, 401, 403, 404, 409, 429, 503 |
| `POST` | `/api/v1/public/seats/{ref}/{id}/remove` |  | 200, 400, 401, 403, 404, 409, 429, 503 |
| `POST` | `/api/v1/public/seats/{ref}/{id}/take` |  | 200, 401, 403, 404, 409, 429, 503 |
| `GET` | `/api/v1/public/session` |  | 200, 401, 403, 429, 503 |
| `DELETE` | `/api/v1/public/session` |  | 200, 401, 429, 503 |
| `POST` | `/api/v1/public/session/alive` |  | 200, 401, 403, 429, 503 |
| `GET` | `/api/v1/public/session/devices` |  | 200, 401, 403, 404, 429, 503 |
| `DELETE` | `/api/v1/public/session/devices/{id}` |  | 200, 401, 403, 404, 429, 503 |
| `POST` | `/api/v1/public/session/renew` |  | 200, 401, 403, 409, 429, 503 |
| `POST` | `/api/v1/public/session/revoke-all` |  | 200, 401, 403, 404, 429, 503 |
| `GET` | `/api/v1/public/texts` |  | 200, 401, 403, 429, 503 |
| `GET` | `/api/v1/public/texts/standing` |  | 200, 401, 403, 404, 429, 503 |
| `POST` | `/api/v1/public/uploads` |  | 200, 400, 401, 403, 404, 413, 415, 422, 429, 503, 507 |
