<!-- produced from apps/docs/src/content/docs/reference/errors.md § Codes met outside a request — Your own copy of an app; do not edit -->

# Error codes: Codes met outside a request — Your own copy of an app

### Your own copy of an app

`POST /api/v1/apps/:key/fork` and `POST /api/v1/apps/:key/fork/customer-build` (from 0.3.83, see
[Your own copy of an app](https://docs.adminium.dev/guides/your-own-copy/)) refuse before anything is written. `GET /apps/:key/fork`
says the same reasons in `offer.app.reason` and `offer.customer.reason`.

| Status | Code | When |
|---|---|---|
| `403` | `OFF_BY_OPERATOR`, `details.question: "ownBuilds"` | Trial mode, the hosted profile, or an operator who switched own builds off. The build upload also asks `packageUploads`. |
| `403` | `FORBIDDEN`, `details.reason: "FORK_SUPER_ADMIN"` | Only a Super Admin makes an own copy or uploads its build. |
| `409` | `CONFLICT`, `details.reason: "FORK_SEVERAL_INSTALLS"` | The app is installed on more than one database (`details.installs`). An own copy runs on one: remove the others first. |
| `422` | `VALIDATION_FAILED`, `details.reason: "FORK_OWN_APP"` | The app is yours already: it runs from the project folder, or you made it. |
| `422` | `VALIDATION_FAILED`, `details.reason: "FORK_NO_CUSTOMER_SIDE"` | A copy of the customer screens of an app that has none. |
| `409` | `CONFLICT`, `details.reason: "FORK_UNFINISHED"` | The install, or an update of it, stopped part way. Finish it first. |
| `409` | `CONFLICT`, `details.reason: "ALREADY_FORKED"` | That kind of copy (`details.kind`) is made already. |
| `422` | `VALIDATION_FAILED`, `details.reason: "FORK_NAME_MISMATCH"` | `confirm` is not the app's name. |
| `409` | `CONFLICT`, `details.reason: "FORK_NOT_MADE"` | A build was uploaded before the customer screens were made your own. |
| `422` | `VALIDATION_FAILED`, `details.reason: "FORK_BUILD_REFUSED"` | The build was not taken. `details.problem` says why, with `details.path` for a file: `OUTSIDE_SIDE` (not under `customer/`), `HIDDEN_FILE`, `DEPENDENCIES` (`node_modules`), `FILE_TYPE` (not a file a browser loads), `NO_INDEX` (no `customer/index.html`), `NOT_A_BUILD` (no `customer/` at all, or an empty body), or one of the package reader's own (`NOT_GZIP`, `COMPRESSED_TOO_LARGE`, `UNCOMPRESSED_TOO_LARGE`, `PATH_TRAVERSAL`, `FORBIDDEN_ENTRY_TYPE`…). |

Once the whole app is your own copy, the app routes refuse what would put the publisher's app back:

| Status | Code | When |
|---|---|---|
| `422` | `VALIDATION_FAILED`, `details.reason: "PUBLISHER_CHANGED"` | An upload, install or update of the publisher's file over your copy. Your own file (publisher `local`) goes over it. The publisher's file of exactly the version you run is taken only to put back files the server lost. |
| `409` | `CONFLICT`, `details.reason: "FORKED"` | A download from the catalogue (`/apps/download`), or an install of the app on another database (with either kind of copy). |
