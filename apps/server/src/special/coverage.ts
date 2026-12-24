// SPDX-License-Identifier: MIT
/**
 * WHAT EACH WAY THROUGH THE READ LOG'S WALL DOES WITH A SPECIAL ROW, written
 * out. A read-logged row leaves by the routes marked `writes-the-log`
 * (`rbac/read-log-coverage.ts`) and by the files that may open the wall; a
 * special row leaves by three of them alone. A test fails on a route or a file
 * that is there and has no line here, so the next one is thought about before
 * it ships.
 */

/** The routes that hand logged rows over: how a special one is not among them. */
export const SPECIAL_AT_LOGGED_ROUTES: Readonly<Record<string, string>> = {
  'POST /api/v1/leave/:connectionId/accountant-report': 'Reads the tables a leave word names, and no word of another table may name a special one.',
  'GET /api/v1/leave/:connectionId/accountant-report/:id/download': 'Sends the file made of the leave tables.',
  'GET /api/v1/privacy/records/log': "Says who opened whose and when: a special row's title is never read, and whose it is comes from the people's own table.",
  'GET /api/v1/privacy/records/files-left': "A file kept with a row of a special table is never listed: the look leaves it out and says that the table is kept apart (`files/left/look.ts`).",
  'GET /api/v1/privacy/records/files-left/:id/picture': 'Sends only a logo or a page\'s picture that is on that list, so never a file of a special row.',
  'POST /api/v1/export/zip': 'The special tables of a copied database are emptied and their files left out before the file is packed (`special/archive.ts`).',
  'GET /api/v1/export/zip/:id': 'Sends the file the start made, with no special row in it.',
  'POST /api/v1/privacy/find': 'Searches the view without special tables.',
  'POST /api/v1/privacy/exports': 'Says how many rows are kept apart and where the person reads them, and holds none (`special/person.ts`).',
  'GET /api/v1/privacy/exports/:id/download': 'Sends the file the job made, with no special row in it.',
  'POST /api/v1/privacy/phone/exports': 'Finds rows in the view without special tables.',
  'POST /api/v1/privacy/child/exports': 'Finds rows in the view without special tables.',
  'POST /api/v1/privacy/staff/exports': 'Finds rows in the view without special tables.',
  'POST /api/v1/desk/:connectionId/:table/customers/:id/export-notes': "Reads the tables a desk word names, and no word of another table may name a special one.",
};

/** The files that may open the wall: what each lets a special row do. */
export const SPECIAL_AT_DOOR_FILES: Readonly<Record<string, string>> = {
  'routes/data/index.ts': 'One row, or a list asked for by whose it is, to a signed-in person who reaches it as their own or is the owner (`special/wall.ts`).',
  'files/read-limited.ts': "The content of a row's file, to whoever may open the row; its name, its list and its copies meet the wall.",
  'routes/audit/index.ts': "Opens no row: whether an entry about one is shown is judged for the owner alone, and it holds no value.",
  'widget-data/leave-figures.ts': 'Counts the rows of the one table a leave word names, which a special one never is.',
};

/**
 * Where special rows are read, written or removed beside the wall, by the
 * doors made for them: nobody else runs a statement on one.
 */
export const SPECIAL_ROW_FILES: readonly string[] = [
  'health/store.ts',
  'health/sweep.ts',
  'routes/privacy/records.ts',
  'routes/public/proofs.ts',
  'special/archive.ts',
  'special/older.ts',
  'special/person.ts',
  'special/proofs.ts',
  'special/remove.ts',
  'special/rows.ts',
];
