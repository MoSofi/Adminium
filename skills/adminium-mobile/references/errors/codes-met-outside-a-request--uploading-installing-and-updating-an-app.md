<!-- produced from apps/docs/src/content/docs/reference/errors.md § Codes met outside a request — Uploading, installing and updating an app; do not edit -->

# Error codes: Codes met outside a request — Uploading, installing and updating an app

### Uploading, installing and updating an app

The app routes (`/api/v1/apps/upload`, `/apps/plan`, `/apps/install`, `/apps/:key/update`) answer
these refusals with the staff envelope. A refusal said in `details.reason` comes with the code
`VALIDATION_FAILED`, `CONFLICT` or `FORBIDDEN` around it. Nothing is written.

| Status | Code | When |
|---|---|---|
| `422` | `VALIDATION_FAILED`, `details.reason: "VERSION_OLDER"` | The file is older than the version a database here runs. `details.installed` lists each database and its version. Upload the newer file, or nothing. |
| `422` | `VALIDATION_FAILED`, `details.reason: "LINEAGE_DIFFERS"` | A self-made app saved somewhere else under a key this server already has. The key names one app across the whole server, so this is refused for every database. `details.connectionName` says where the other one is. Save it again with another key. |
| `422` | `VALIDATION_FAILED`, `details.reason: "IS_WORKSPACE_FILE"` | The file sent to `/apps/upload` is a workspace file. Send it to `/apps/upload-workspace`. |
| `422` | `VALIDATION_FAILED`, `details.reason: "PAGE_SLUG_UNANSWERED"` | An install sent no choice for a page whose address is taken (see above). `details.page` names it. |
| `409` | `CONFLICT`, `details.reason: "ONE_VERSION_PER_APP"` | Another database runs another version of the app (see above). `details.installed` and `details.connectionId` say which. |
| `409` | `CONFLICT`, `details.reason: "BARE_ADDRESS_TAKEN"` | The install asked for the app's plain addresses (`bareAddress: true`), and another copy of the app has them. Install this one under its own addresses. |
| `409` | `APP_UPDATE_INCOMPLETE` | An update stopped after its version moved. `details.stage` says where it stopped, with `from`, `to` and `cause`. Nothing was undone and the earlier pages are still there: send the same update again to finish it. `GET /apps` shows it on the copy as `unfinishedUpdate`. |
| `409` | `SCHEMA_DRIFT` | The install's check no longer matches: a table, or an add-on the app works with, changed since it was made. `details.changed` is `"database"` or `"add-ons"` (from 0.3.52), with `expected` and `actual`. Check again, then install from the new check. |
| `422` | `VALIDATION_FAILED`, `details.reason: "ROLE_GRANTS_ADDED"` | An update whose roles are given what the running version's were not: finding and erasing people's data (`privacy:@:people`), or an add-on's settings. `details.privacyGrants` and `details.addOnGrants` list them. Check the update and send it again with `"roleGrants": true`, or keep the running version. From 0.3.47. |
| `422` | `VALIDATION_FAILED`, `details.reason: "PUBLIC_WIDER"` | An update (of an app, of an add-on, or an app's install or update that brings an add-on along) that would let visitors see or do more through a public endpoint a key already uses. `details.publicWider` lists each endpoint with the columns and methods it adds, the columns visitors could newly fill (`writes`, from 0.4.17), whether a filter or a limit was loosened (`rows`), and everything else that would be wider, a change at a time (`changes`, from 0.4.17): its `kind`, the `word` of the entry that changed, and the `columns` and `values` it is about. A word this server has no rule for is listed as `other`. Check the update and send it again with `"publicWider": true`, or keep the running version. Only someone who may manage API keys may allow it (otherwise `403`). |
| `422` | `VALIDATION_FAILED`, `details.reason: "ROLE_TABLES_WIDER"` | An update whose roles may do more with an add-on's tables than the running version's could. `details.roleTables` lists each role, table and what is new. Check the update and send it again with `"roleTables": true`, or keep the running version. |
| `422` | `VALIDATION_FAILED`, `details.reason: "TABLES_CLOSED"` | An update of an add-on (or an app's install or update that brings one along) that keeps a table from roles in use that reach it today, or opens one to them (`opens`); or that does so with the history of its rows (the one action `history`). `details.tablesClosed` lists each table with the roles, what each loses or gains, and how many people and API keys hold it. Look at the list and send the update again with its `details.tablesClosedMark` as `tablesClosed`, or keep the running version. A mark is good for the list it came with: another version, or a role given to somebody since, is asked about anew. From 0.4.17. |
| `409` | `APP_REQUIRED_BY` | An uninstall of an app another app on the same database needs (`apps.requires`). `details.apps` names them. Uninstall those first. |
| `403` | `FORBIDDEN`, `details.reason: "INSTANCE_PERMISSION"` | `instance: true` was sent to apply the file's look and words by someone who may not manage server settings. Send it without, or ask someone who can. |
| `403` | `FORBIDDEN`, `details.reason: "SAVED_PART_PERMISSION"` | The file brings report documents, invoice layouts, scheduled reports or payments, and the installer lacks the right to make them here. `details.permission` names it. |
