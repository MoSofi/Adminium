<!-- produced from apps/docs/src/content/docs/reference/errors.md § Staff and API-key write codes — Uploads the operator checks; do not edit -->

# Error codes: Staff and API-key write codes — Uploads the operator checks

### Uploads the operator checks

With [`ADMINIUM_PACKAGE_REVIEW=operator`](https://docs.adminium.dev/self-hosting/env-vars/#adminium_package_review), a
package uploaded by hand is held until the server's operator has checked its bytes
([how it works](https://docs.adminium.dev/self-hosting/for-other-people/#uploads-the-operator-checks)):

| Code | Status | When | details |
|---|---|---|---|
| `SERVER_CODE_NOT_ALLOWED` | 403 | Under trial mode or the hosted profile, an uploaded package with a part that would run on the server: a provider's server half, an event's server half, or code that decides inside a save. Refused once its manifest is read; nothing is kept | `question` (`serverCodeUploads`), `reason` (`trial-mode`, `hosted-mode`), `parts` (each `provider:<contract>`, `decides:<contract>` or `event:<name>`) |
| `UPLOAD_LIMIT_REACHED` | 429 | The installation's uploads of the last 24 hours are used (`ADMINIUM_PACKAGE_UPLOADS_PER_DAY`, 10 by default) | `limit`, `retryAfter` (seconds) |
| `PACKAGE_UNDER_REVIEW` | 409 | Installing or updating to a version the operator has not passed yet, or has refused. The version that is installed stays live | `kind` (`add-on`, `app`), `key`, `version`, `state` (`pending`, `refused`, `unreviewed`), `reason` (the operator's words on a refusal, or null) |

An upload of other bytes under a version that is installed is `409` `CONFLICT` with
`details.reason: "VERSION_INSTALLED"`: give the new package a new version, so the installed one
stays live while it is checked.
