<!-- produced from apps/docs/src/content/docs/reference/errors.md § Public API codes; do not edit -->

# Error codes: Public API codes

| Code | Status | When | params |
|---|---|---|---|
| `PUBLIC_MEDIA_EXPIRED` | 410 | A film's signed link ran out, or its key was revoked: ask for a new link and play on from the second it reached. | |
| `PUBLIC_MEDIA_SESSION_ENDED` | 401 | The session a film's link was made for has ended (signed out, or every session of the person was ended): sign in again, then ask for a new link. | |
| `LEGAL_VERSION_FIXED` | 409 | A change that names another legal texts version than the one the row was placed under: by anybody but the customer, or (from 0.3.89) by the customer to an older version. | `column` |
| `PUBLIC_LIMIT_REACHED` | 409 | As many as may be made online have been made. See [below](https://docs.adminium.dev/reference/errors/#limits-reached). | none |
| `PUBLIC_CLAIM_NO_MATCH` | 403 | A lookup that matched no row. | none |
| `PUBLIC_CLAIM_UNAVAILABLE` | 403 | The key has no claim or identity for this, or the identity declares no "delete my details". | none |
| `PUBLIC_CLAIM_LEVEL` | 403 | The session found the person but has not confirmed the emailed code, on an entry that needs it. | none |
| `PUBLIC_CLAIM_NO_EMAIL` | 409 | The person has no address a code could go to. | none |
| `PUBLIC_CLAIM_LOCKED` | 403 | Too many wrong codes for this person today. | none |
| `PUBLIC_CODE_TOO_SOON` | 429 | A code went a moment ago. | `retryAfter` |
| `PUBLIC_CODE_LIMIT` | 429 | This session has asked for as many codes as it may. | none |
| `PUBLIC_CODE_LOCKED` | 429 | The last code died of wrong tries; the session waits. | `retryAfter` |
| `PUBLIC_CODE_WRONG` | 403 | Not the code. | `triesLeft` |
| `PUBLIC_CODE_EXPIRED` | 410 | No code is open: expired, used or replaced. | none |
| `PUBLIC_CODE_STEP_UP` | 403 | Changing the address or deleting one's details needs a code confirmed, or a link pressed, in the last few minutes. | none |
| `PUBLIC_CODE_UNAVAILABLE` | 503 | No email can go from this server right now. See [below](https://docs.adminium.dev/reference/errors/#no-email-can-go). | none |
| `PUBLIC_EMAIL_CHANGE_LIMIT` | 429 | The address was changed today already. | none |
| `LINK_EXPIRED` | 410 | A sign-in link or a shared link that opens nothing any more: used, expired, stopped or given a new code. | none |

The sign-in codes are covered step by step in [An app's public
access](https://docs.adminium.dev/guides/apps/public-access/#the-emailed-code). The rest of this section takes the write
codes one at a time.
