<!-- produced from apps/docs/src/content/docs/reference/errors.md § Public API codes; do not edit -->

# Error codes: Public API codes

| Code | Status | When | params |
|---|---|---|---|
| `PUBLIC_NOT_GUARDIAN` | 403 | A guardian's request for a student (`x-adminium-public-for`) that no active link of theirs reaches: not linked, still invited, ended, or proved on one side only. Never more. | — |
| `PUBLIC_SEATS_REFUSED` | 409 | A seat a buyer hands out or frees, refused: the purchase is not open (`closed`), every seat is held (`full`), today's invitations are spent (`invites`), the address holds a seat already (`taken`), or a taken seat moved as often as a period allows (`moved`). | `reason` |
| `PUBLIC_NOT_HOLDING` | 403 | The entry is open only to members (or to people holding a row the app keeps: an enrolment, a ticket), and the signed-in person holds none, or the row asked for is one their plan does not cover. Never more. | — |
| `PUBLIC_WRITE_REFUSED` | 400, or 409 | A write refused. See [below](https://docs.adminium.dev/reference/errors/#a-refused-write). | several shapes |
| `PUBLIC_WRITE_REJECTED` | 400 | A project hook refused the write. Its `message` is the project's own text, meant for people. | none |
| `PUBLIC_SLOT_FULL` | 409 | The time asked for has no room left. | `column` |
| `PUBLIC_SLOT_BUSY` | 409 | The write lost a race. Send it again in a moment. | none, or the row's place |
| `PUBLIC_SOLD_OUT` | 409 | What a line asks for is sold out. | `column`, and the row's place |
| `PUBLIC_NO_ROOM` | 409 | No room of the type asked for is free on one of the nights. | `column`, `night` |
| `PUBLIC_TOO_EARLY` | 409 | The guest's own row is not yet inside the window its change needs. | `at`, `from` |
| `PUBLIC_TOO_LATE` | 409 | Too close to the time for this change online. | `at` when known |
| `PUBLIC_PRICE_CHANGED` | 409 | The write came to another price than the one the guest was shown. Nothing was written. | `total`, `lines` |
| `LEGAL_VERSION_MOVED` | 409 | The legal texts version an order sent is not one the install takes now: texts were published while the page was open. Nothing was written. Read the texts again, show them, and let the customer press again. | `latest` |
| `PUBLIC_MEDIA_EXPIRED` | 410 | A film's signed link ran out, or its key was revoked: ask for a new link and play on from the second it reached. | |
| `PUBLIC_MEDIA_SESSION_ENDED` | 401 | The session a film's link was made for has ended (signed out, or every session of the person was ended): sign in again, then ask for a new link. | |
| `LEGAL_VERSION_FIXED` | 409 | A change that names another legal texts version than the one the row was placed under: by anybody but the customer, or (from 0.3.89) by the customer to an older version. | `column` |
| `PUBLIC_LIMIT_REACHED` | 409 | As many as may be made online have been made. See [below](https://docs.adminium.dev/reference/errors/#limits-reached). | none |
| `PUBLIC_CLAIM_NO_MATCH` | 403 | A lookup that matched no row. | none |
| `PUBLIC_CLAIM_UNAVAILABLE` | 403 | The key has no claim or identity for this, or the identity declares no "delete my details". | none |
| `PUBLIC_DOCUMENT_BEING_MADE` | 409 | The record's document is being made. Ask again in a few seconds. | none |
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
