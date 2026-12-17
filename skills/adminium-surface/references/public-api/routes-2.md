<!-- produced from apps/server/openapi.json (paths under /api/v1/public); do not edit -->

# The public API: every route

Every request carries the browser key: `Authorization: Bearer <publishable key>`. A customer screen
does not call these by hand: `@adminiumjs/public-client` wraps them. This table is for checking
that a route exists and what it answers.

| Method | Path | What | Answers |
|---|---|---|---|
| `GET` | `/api/v1/public/texts` |  | 200, 401, 403, 429, 503 |
| `GET` | `/api/v1/public/texts/standing` |  | 200, 401, 403, 404, 429, 503 |
| `POST` | `/api/v1/public/uploads` |  | 200, 400, 401, 403, 404, 413, 415, 422, 429, 503, 507 |
