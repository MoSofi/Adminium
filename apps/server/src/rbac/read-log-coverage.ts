// SPDX-License-Identifier: MIT
/**
 * THE READ LOG'S DOORS, WRITTEN OUT.
 *
 * A read-logged table is opened by three routes, each writing the log first:
 * a list, one row and a file's content (`crud/read-log-door.ts`). Everything
 * else meets the wall, which only binds a read that asks the row test. So the
 * routes that can read WITHOUT it (those whose `ROW_COVERAGE` rules include
 * `system`, `all` or `own`) each say here why a logged row does not leave:
 *
 *  - `refused`                 a logged table is refused by name, or the wall
 *                              counts its reader as limited and leaves it out;
 *  - `reads-no-logged-table`   answers no value of a logged row (a plan, a
 *                              count, a view without logged tables);
 *  - `writes-the-log`          hands logged rows over, and logs them first.
 *
 * A job that counts a logged table (`records.expiring`, `privacy/records-expiring.ts`)
 * reads it as the system, writes the count to the log first (door `count`), and
 * sends the number and the first date alone; its line is in `JOB_ROW_COVERAGE`.
 *
 * `read-log-coverage.test.ts` fails on a route with no line here, and if
 * `throughLoggedDoor` is called from any file but {@link READ_LOG_DOOR_FILES}.
 * A mark is a claim; the doors' own suites prove what each does.
 */
export type ReadLogMark = { kind: 'refused' | 'reads-no-logged-table' | 'writes-the-log'; why: string };

/**
 * The files that may open the wall. One of them opens no row: the leave
 * figures' confidential count, a bare number of a logged table's rows for a
 * holder of its read, written to the log as the reader's count first (door
 * `count`, `widget-data/leave-figures.ts`).
 */
export const READ_LOG_DOOR_FILES: readonly string[] = ['routes/data/index.ts', 'files/read-limited.ts', 'routes/audit/index.ts', 'widget-data/leave-figures.ts'];

const refused = (why: string): ReadLogMark => ({ kind: 'refused', why });
const readsNone = (why: string): ReadLogMark => ({ kind: 'reads-no-logged-table', why });
const logs = (why: string): ReadLogMark => ({ kind: 'writes-the-log', why });

export const READ_LOG_COVERAGE: Readonly<Record<string, ReadLogMark>> = {
  'GET /api/v1/books/company/:id/entries': readsNone('An entry is made from invoices, payments and days of sales; an app may not name a read-logged table for the books.'),
  'GET /api/v1/books/entries/:id': readsNone('An entry is made from invoices, payments and days of sales; an app may not name a read-logged table for the books.'),
  'POST /api/v1/books/entries/:id/send': readsNone('An entry is made from invoices, payments and days of sales; an app may not name a read-logged table for the books.'),
  'POST /api/v1/books/entries/:id/leave-out': readsNone('An entry is made from invoices, payments and days of sales; an app may not name a read-logged table for the books.'),
  'POST /api/v1/books/entries/:id/without': readsNone('An entry is made from invoices, payments and days of sales; an app may not name a read-logged table for the books.'),
  'GET /api/v1/privacy/records/classes': readsNone('Counts a class\'s rows and reads its oldest date: no value of a logged row.'),
  'GET /api/v1/privacy/records/holds': readsNone('A held person\'s name, and from a read-logged table only for its very reader.'),
  'GET /api/v1/privacy/records/people': readsNone('A read-logged table gives no names to this list.'),
  'POST /api/v1/privacy/records/holds': readsNone('Asks whether the held person\'s row exists, and answers nothing of it.'),
  'GET /api/v1/privacy/records/files-left': logs('Each file on the page that was kept with a logged record is written to the log before its name is sent.'),
  'GET /api/v1/privacy/records/files-left/:id/picture': logs('A picture kept with a logged record is written to the log before a byte leaves.'),
  'POST /api/v1/leave/:connectionId/accountant-report': logs('The job writes each person in the file to the log before the file exists.'),
  'GET /api/v1/leave/:connectionId/absence-by-team': readsNone('Counts annual leave days and people by team: no value of a row, only a department\'s name beside its counts.'),
  'GET /api/v1/leave/:connectionId/accountant-report/:id': readsNone('The state of the caller\'s own report: no row.'),
  'GET /api/v1/leave/:connectionId/accountant-report/:id/download': logs('Each download is written to the log before a byte leaves.'),
  'GET /api/v1/privacy/records/log': logs('The page is written to the log before a title of a logged row is read.'),
  'POST /api/v1/privacy/records/sweep/retry': readsNone('Deletes or empties rows whose period is over, and answers counts.'),
  'POST /api/v1/apps/:key/people/import': refused('A read-logged person table or part is refused by name, and its rows are never looked up.'),
  'GET /api/v1/apps/:key/people/import/:id/preview': refused('A read-logged person table or part is refused by name, and its rows are never looked up.'),
  'POST /api/v1/apps/:key/people/import/:id/run': refused('A read-logged person table or part is refused by name, and its rows are never looked up.'),
  'POST /api/v1/apps/:key/people/claim-me': readsNone('Answers the key of the caller\'s own row, and no value of any row.'),
  'POST /api/v1/add-ons': readsNone('Installs, updates or removes an app as the system: answers plans and counts, never a row of a logged table.'),
  'DELETE /api/v1/add-ons/:key': readsNone('Installs, updates or removes an app as the system: answers plans and counts, never a row of a logged table.'),
  'PATCH /api/v1/add-ons/:key': readsNone('Installs, updates or removes an app as the system: answers plans and counts, never a row of a logged table.'),
  'GET /api/v1/add-ons/:key/plan': readsNone('Installs, updates or removes an app as the system: answers plans and counts, never a row of a logged table.'),
  'GET /api/v1/add-ons/:key/sample-data': readsNone('Adds or removes the app\'s own sample rows by key: no stored value is answered.'),
  'POST /api/v1/add-ons/:key/sample-data': readsNone('Adds or removes the app\'s own sample rows by key: no stored value is answered.'),
  'POST /api/v1/add-ons/:key/sample-data/remove': readsNone('Adds or removes the app\'s own sample rows by key: no stored value is answered.'),
  'POST /api/v1/add-ons/:key/sample-data/remove-plan': readsNone('Adds or removes the app\'s own sample rows by key: no stored value is answered.'),
  'GET /api/v1/add-ons/:key/uninstall-plan': readsNone('Installs, updates or removes an app as the system: answers plans and counts, never a row of a logged table.'),
  'POST /api/v1/add-ons/:key/update': readsNone('Installs, updates or removes an app as the system: answers plans and counts, never a row of a logged table.'),
  'POST /api/v1/add-ons/:key/update/plan': readsNone('Installs, updates or removes an app as the system: answers plans and counts, never a row of a logged table.'),
  'POST /api/v1/add-ons/:key/upgrade': readsNone('Installs, updates or removes an app as the system: answers plans and counts, never a row of a logged table.'),
  'POST /api/v1/add-ons/plan': readsNone('Installs, updates or removes an app as the system: answers plans and counts, never a row of a logged table.'),
  'DELETE /api/v1/apps/:key': readsNone('Installs, updates or removes an app as the system: answers plans and counts, never a row of a logged table.'),
  'GET /api/v1/apps/:key/overview': refused('A count of a table the reader is limited on is left out, and everybody is on a logged one.'),
  'GET /api/v1/apps/:key/parts/:part/open': refused('A count of a table the reader is limited on is left out, and everybody is on a logged one.'),
  'POST /api/v1/apps/:key/rename-tables': readsNone('Installs, updates or removes an app as the system: answers plans and counts, never a row of a logged table.'),
  'POST /api/v1/apps/:key/rename-tables/plan': readsNone('Installs, updates or removes an app as the system: answers plans and counts, never a row of a logged table.'),
  'GET /api/v1/apps/:key/sample-data': readsNone('Adds or removes the app\'s own sample rows by key: no stored value is answered.'),
  'POST /api/v1/apps/:key/sample-data': readsNone('Adds or removes the app\'s own sample rows by key: no stored value is answered.'),
  'POST /api/v1/apps/:key/sample-data/remove': readsNone('Adds or removes the app\'s own sample rows by key: no stored value is answered.'),
  'POST /api/v1/apps/:key/sample-data/remove-plan': readsNone('Adds or removes the app\'s own sample rows by key: no stored value is answered.'),
  'GET /api/v1/apps/:key/uninstall-plan': readsNone('Installs, updates or removes an app as the system: answers plans and counts, never a row of a logged table.'),
  'POST /api/v1/apps/:key/update': readsNone('Installs, updates or removes an app as the system: answers plans and counts, never a row of a logged table.'),
  'POST /api/v1/apps/install': readsNone('Installs, updates or removes an app as the system: answers plans and counts, never a row of a logged table.'),
  'POST /api/v1/apps/:key/instances/:slug/adopt': readsNone('Installs, updates or removes an app as the system: answers plans and counts, never a row of a logged table.'),
  'POST /api/v1/apps/plan': readsNone('Installs, updates or removes an app as the system: answers plans and counts, never a row of a logged table.'),
  'POST /api/v1/apps/save/plan': refused('Carrying rows needs a whole read of the table, and the wall counts everybody as limited on a logged one.'),
  'POST /api/v1/apps/save': refused('Carrying rows needs a whole read of the table, and the wall counts everybody as limited on a logged one.'),
  'POST /api/v1/export/zip': logs('Super Admin only: the start writes one read-log row per database with a logged table, before the file is made.'),
  'GET /api/v1/export/zip/:id': logs('Super Admin only: the start writes one read-log row per database with a logged table, before the file is made.'),
  'POST /api/v1/apps/workspace/:id/install': readsNone('Installs, updates or removes an app as the system: answers plans and counts, never a row of a logged table.'),
  'GET /api/v1/assistant/sessions/:id/turns/:turnId': readsNone('A conversation keeps what the assistant read, and the wall gave it nothing of a logged table.'),
  'GET /api/v1/assistant/sessions/current': readsNone('A conversation keeps what the assistant read, and the wall gave it nothing of a logged table.'),
  'GET /api/v1/audit': refused('An entry of a named table shows only to its exact read grant; a logged one is judged as its door would be.'),
  'GET /api/v1/audit/:id': refused('An entry of a named table shows only to its exact read grant; a logged one is judged as its door would be.'),
  'GET /api/v1/automation-runs': refused('No rule starts on a logged table, and the wall counts its reader as limited, so a run shows none of it.'),
  'GET /api/v1/automation-runs/:id': refused('No rule starts on a logged table, and the wall counts its reader as limited, so a run shows none of it.'),
  'GET /api/v1/automations': refused('A rule on a logged table is refused by name, and no rule starts on one.'),
  'POST /api/v1/automations': refused('A rule on a logged table is refused by name, and no rule starts on one.'),
  'DELETE /api/v1/automations/:id': refused('A rule on a logged table is refused by name, and no rule starts on one.'),
  'GET /api/v1/automations/:id': refused('A rule on a logged table is refused by name, and no rule starts on one.'),
  'PATCH /api/v1/automations/:id': refused('A rule on a logged table is refused by name, and no rule starts on one.'),
  'POST /api/v1/automations/:id/duplicate': refused('A rule on a logged table is refused by name, and no rule starts on one.'),
  'POST /api/v1/automations/:id/test': refused('A rule on a logged table is refused by name, and no rule starts on one.'),
  'POST /api/v1/connect/return': readsNone('Reads and changes the schema: no row, and a logged table gives no figures.'),
  'POST /api/v1/connect/complete': readsNone('Reads and changes the schema: no row, and a logged table gives no figures.'),
  'POST /api/v1/connections/:id/generate': readsNone('Reads and changes the schema: no row, and a logged table gives no figures.'),
  'POST /api/v1/connections/:id/introspect': readsNone('Reads and changes the schema: no row, and a logged table gives no figures.'),
  'GET /api/v1/connections/:id/schema': refused('The row-count estimate of a table the reader is limited on is left out, and everybody is on a logged one.'),
  'POST /api/v1/connections/:id/schema/adopt': readsNone('Reads and changes the schema: no row, and a logged table gives no figures.'),
  'POST /api/v1/connections/:id/schema/apply': readsNone('Reads and changes the schema: no row, and a logged table gives no figures.'),
  'POST /api/v1/connections/:id/schema/plan': readsNone('Reads and changes the schema: no row, and a logged table gives no figures.'),
  'GET /api/v1/connections/:id/schema/snapshots': refused('The row-count estimate of a table the reader is limited on is left out, and everybody is on a logged one.'),
  'GET /api/v1/connections/:id/schema/snapshots/:snapshotId': refused('The row-count estimate of a table the reader is limited on is left out, and everybody is on a logged one.'),
  'DELETE /api/v1/connections/:id/tables/:table/adjust': refused('A logged table is refused by name: no ledger or price rule takes its rows.'),
  'PUT /api/v1/connections/:id/tables/:table/adjust': refused('A logged table is refused by name: no ledger or price rule takes its rows.'),
  'PATCH /api/v1/connections/:id/tables/:table/adjust/switch': refused('A logged table is refused by name: no ledger or price rule takes its rows.'),
  'DELETE /api/v1/connections/:id/tables/:table/postings/:posting': refused('A logged table is refused by name: no ledger or price rule takes its rows.'),
  'PUT /api/v1/connections/:id/tables/:table/postings/:posting': refused('A logged table is refused by name: no ledger or price rule takes its rows.'),
  'PATCH /api/v1/connections/:id/tables/:table/postings/:posting/switch': refused('A logged table is refused by name: no ledger or price rule takes its rows.'),
  'GET /api/v1/data/:connectionId/:table/availability': refused('A logged table is refused by name: its times are not read whole.'),
  'GET /api/v1/designer/live': readsNone('Builds an app and writes the rows it loads: reads no row of a logged table back.'),
  'PUT /api/v1/designer/live': readsNone('Builds an app and writes the rows it loads: reads no row of a logged table back.'),
  'GET /api/v1/exports': refused('A logged table is refused by name, so no file of it exists to list or open.'),
  'POST /api/v1/exports': refused('A logged table is refused by name, so no file of it exists to list or open.'),
  'GET /api/v1/exports/:id': refused('A logged table is refused by name, so no file of it exists to list or open.'),
  'GET /api/v1/exports/:id/download': refused('A logged table is refused by name, so no file of it exists to list or open.'),
  'GET /api/v1/imports': refused('A file brought in to a logged table is refused by name.'),
  'POST /api/v1/imports': refused('A file brought in to a logged table is refused by name.'),
  'GET /api/v1/imports/:id': refused('A file brought in to a logged table is refused by name.'),
  'GET /api/v1/imports/:id/error-report': refused('A file brought in to a logged table is refused by name.'),
  'POST /api/v1/imports/upload': refused('A file brought in to a logged table is refused by name.'),
  'POST /api/v1/landing/:addOn/draft': refused('A logged table reads as limited to everybody, so it is left out or refused.'),
  'GET /api/v1/landing/:addOn/forms': refused('A logged table reads as limited to everybody, so it is left out or refused.'),
  'GET /api/v1/landing/:addOn/funnels/:key/rule': refused('A logged table reads as limited to everybody, so it is left out or refused.'),
  'GET /api/v1/apps/:key/landing-pages': refused('A logged table reads as limited to everybody, so its pages are left out.'),
  'GET /api/v1/landing/live-pages': refused('A logged table reads as limited to everybody, so it is left out or refused.'),
  'POST /api/v1/leads/:key/search': readsNone('Reads through the view without logged tables.'),
  'POST /api/v1/leads/:key/add': readsNone('Reads through the view without logged tables.'),
  'POST /api/v1/leads/:key/people': readsNone('Reads through the view without logged tables.'),
  'GET /api/v1/leads/:key/notes': readsNone('Reads through the view without logged tables.'),
  'GET /api/v1/leads/:key/tell-preview': readsNone('Reads through the view without logged tables.'),
  'POST /api/v1/ledgers/:addOn/:ledger/proofs/lift': refused('A logged table is read whole by nobody here, so its people are nobody\'s to lift.'),
  'POST /api/v1/ledgers/:addOn/:ledger/catch-up': refused('A logged table is refused by name: no ledger takes its rows.'),
  'POST /api/v1/ledgers/:addOn/:ledger/close': refused('A logged table is refused by name: no ledger takes its rows.'),
  'POST /api/v1/ledgers/:addOn/:ledger/make-items': refused('A logged table is refused by name: no ledger takes its rows.'),
  'GET /api/v1/ledgers/:addOn/:ledger/postings': refused('A logged table is refused by name: no ledger takes its rows.'),
  'GET /api/v1/ledgers/waiting': refused('A logged table is refused by name: no ledger takes its rows.'),
  'GET /api/v1/ledgers/:addOn/:ledger/sources': refused('A logged table is refused by name: no ledger takes its rows.'),
  'GET /api/v1/llm/runs': readsNone('A logged table gives no figures to a run, and a run changes the schema and pages only.'),
  'POST /api/v1/llm/runs': readsNone('A logged table gives no figures to a run, and a run changes the schema and pages only.'),
  'GET /api/v1/llm/runs/:id': readsNone('A logged table gives no figures to a run, and a run changes the schema and pages only.'),
  'POST /api/v1/llm/runs/:id/apply': readsNone('A logged table gives no figures to a run, and a run changes the schema and pages only.'),
  'GET /api/v1/llm/runs/:id/diff': readsNone('A logged table gives no figures to a run, and a run changes the schema and pages only.'),
  'POST /api/v1/llm/runs/:id/execute': readsNone('A logged table gives no figures to a run, and a run changes the schema and pages only.'),
  'GET /api/v1/llm/runs/:id/prompt': readsNone('A logged table gives no figures to a run, and a run changes the schema and pages only.'),
  'POST /api/v1/llm/runs/:id/response': readsNone('A logged table gives no figures to a run, and a run changes the schema and pages only.'),
  'POST /api/v1/llm/runs/:id/undo/:token': readsNone('A logged table gives no figures to a run, and a run changes the schema and pages only.'),
  'POST /api/v1/llm/yours-assist/undo': readsNone('A logged table gives no figures to a run, and a run changes the schema and pages only.'),
  'POST /api/v1/me/person-link/confirm': readsNone('Reads the linked person row as the system to judge the link, and answers only its key: no value of the row leaves.'),
  'POST /api/v1/me/summaries/:ruleId/send': refused('A summary reads through the view without logged tables.'),
  'POST /api/v1/payments/memberships/action': readsNone("Moves a membership and mirrors it into the member's rows as the system; answers done, never a row's values."),
  'POST /api/v1/payments/memberships/preview': readsNone('Answers what an upgrade makes due and what each period costs after it, never a row.'),
  'POST /api/v1/payments/memberships/end-every': readsNone('Queues the bulk end; answers that it is queued, never a row.'),
  'POST /api/v1/payments/memberships/rehearse': readsNone("Walks a test membership on; answers done, never a row's values."),
  'POST /api/v1/payments/memberships/request': readsNone("An owner's decision on a serious reason: ends or keeps the membership and mirrors it as the system; answers the request from Adminium's own store, never a logged row's values."),
  'POST /api/v1/payments/memberships/trials-early': readsNone('Moves trials and mirrors them as the system; answers how many, never a row.'),
  'POST /api/v1/payments/payables/check': refused('Needs every row, and the wall counts everybody as limited on a logged table.'),
  'POST /api/v1/payments/payables': refused('Needs every row, and the wall counts everybody as limited on a logged table.'),
  'PATCH /api/v1/payments/payables/:id': refused('Needs every row, and the wall counts everybody as limited on a logged table.'),
  'GET /api/v1/privacy/embeds': refused('A logged table gives the snippet maker no choices to offer.'),
  'GET /api/v1/analytics/overview': readsNone('Builds the automatic board\'s cards from the schema only: no row of a source table is read here; each card is read later through the widget-data door, which logs it.'),
  'GET /api/v1/analytics/activity': readsNone('Reads the looks kept in the meta store under a customer\'s row key: no source row, no value of a logged row.'),
  'POST /api/v1/privacy/find': logs('Writes one read-log row per logged row it found, or named somebody from, before it answers.'),
  'POST /api/v1/privacy/what-stays': readsNone('Runs the same search and answers kinds and counts: no value of a logged row.'),
  'POST /api/v1/privacy/exports': logs('The job writes one read-log row per logged row, before the file exists.'),
  'GET /api/v1/privacy/exports/:id/download': logs('A file that holds logged rows is logged again at each download, before a byte is sent.'),
  'POST /api/v1/privacy/erase/preview': readsNone('Answers what would go, as kinds and counts: no value of a logged row.'),
  'POST /api/v1/privacy/erase': readsNone('Empties a person\'s rows in place and answers counts: no value of a logged row leaves.'),
  'POST /api/v1/privacy/staff/erase/preview': readsNone('Answers what would go, as kinds and counts: no value of a logged row.'),
  'POST /api/v1/privacy/staff/erase': readsNone('Empties the rows of their account in place and answers counts: no value of a logged row leaves.'),
  'POST /api/v1/privacy/staff/exports': logs('The job writes one read-log row per logged row of theirs, before the file exists.'),
  'GET /api/v1/sms/marketing/runs/:id/people': refused('A read-logged table is no audience: opening it is refused by name, so no run holds its people.'),
  'POST /api/v1/project/actions/:id': readsNone('Owner code reads through the view without logged tables, and rows chosen meet the wall.'),
  'GET /api/v1/public-endpoints': readsNone('Public entries read through the view without logged tables; set up here, with no row shown.'),
  'DELETE /api/v1/public-endpoints/:connectionId/:ref': readsNone('Public entries read through the view without logged tables; set up here, with no row shown.'),
  'PUT /api/v1/public-endpoints/:connectionId/:ref': readsNone('Public entries read through the view without logged tables; set up here, with no row shown.'),
  'POST /api/v1/public-endpoints/:connectionId/:ref/rename': readsNone('Public entries read through the view without logged tables; set up here, with no row shown.'),
  'POST /api/v1/public-endpoints/check': readsNone('Public entries read through the view without logged tables; set up here, with no row shown.'),
  'GET /api/v1/scheduled-reports': refused('A report of a logged table is refused by name.'),
  'POST /api/v1/scheduled-reports': refused('A report of a logged table is refused by name.'),
  'DELETE /api/v1/scheduled-reports/:id': refused('A report of a logged table is refused by name.'),
  'PATCH /api/v1/scheduled-reports/:id': refused('A report of a logged table is refused by name.'),
  'POST /api/v1/workspaces/:id/save/plan': refused('Carrying rows needs a whole read of the table, and the wall counts everybody as limited on a logged one.'),
  'POST /api/v1/workspaces/:id/save': refused('Carrying rows needs a whole read of the table, and the wall counts everybody as limited on a logged one.'),
  'DELETE /api/v1/users/:id': readsNone('Counts the rows that name a person before a delete: no row is shown.'),
  'GET /api/v1/users/:id/rows': readsNone('Counts the rows that name a person: no row is shown.'),
  'POST /api/v1/users/:id/rows/hand-over': readsNone('Moves a staff column\'s value by key: no value of a logged row is answered.'),
  'POST /api/v1/desk/:connectionId/:table/customers/:id/export-facts': readsNone('Counts what a customer\'s download will hold, and the code and dates of their newest privacy request: no value of a note or a message.'),
  'POST /api/v1/desk/:connectionId/:table/requests': readsNone('The trusted door: a key opens a request and is answered whether it was made, whether it waits for its confirm press, and its code: no value of any row is shown.'),
  'POST /api/v1/desk/:connectionId/:table/customers/:id/export-notes': logs('Each note shown, and the ticket it is on, is written to the log first where the desk\'s notes or tickets table declares one.'),
  'POST /api/v1/chat/:addOn/conversations/:id/ticket': readsNone('The desk makes a ticket from what the chat holds and answers its key, code and a count of lines: no value of another row.'),
};
