<!-- produced from apps/docs/src/content/docs/reference/errors.md § Codes met outside a request — Points to check; do not edit -->

# Error codes: Codes met outside a request — Points to check

### Points to check

What installing an app or an add-on answers when its [points](https://docs.adminium.dev/reference/manifest/#points-to-check) lead nowhere, and
what the routes under `/points` answer.

| Status | Code | Meaning |
|---|---|---|
| `422` | `VALIDATION_FAILED` with `details.reason: "POINT_PLACE_MISSING"` | A point names a word (`words:<part>:<key>`) the package does not have. `details.issues` lists each. Nothing was installed or changed. |
| `409` | `POINT_CHANGED` | The point has another revision than the one that was read, or is gone. `details.rev` is the one now (`null` when gone). Nothing was marked: read it again. |
| `403` | `FORBIDDEN` | The install is not one this person looks after, or is not there: the two are not told apart. |
