// SPDX-License-Identifier: MIT
/**
 * A PICTURE OF A LINE ON A STATUS PAGE: the handle the page asks for it with.
 *
 * A file column is never shown by a status page; the pictures of what is
 * asked are. The page is given a handle for each: signed, bound to the link
 * (or to the member of staff) it was drawn for, to the line, the column and
 * the file, and dead after ten minutes. It is sent in a body beside the link's
 * token, never in an address. When it comes back the row is read again and
 * must still name that very file, under something the page asks now.
 */
import { createHmac, timingSafeEqual } from 'node:crypto';

import { filesRepo, type MetaDb, type StoredFile } from '@adminium/meta';
import type { Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { fetchByPk, pkLabel } from '../crud/records.js';
import { fileIdsIn } from '../files/column-values.js';
import { pkOfRowKey, rowKeyOf } from '../payments/payables.js';
import { pictureFileFits } from '../public-api/picture-serve.js';
import { parentsOf, readCards, type CardScope } from './cards.js';
import type { LiveStatusPage } from './pages.js';

export const PICTURE_HANDLE_MS = 10 * 60_000;
export const PICTURE_HANDLE_MAX = 1_024;

const sign = (key: Buffer, scope: CardScope, payload: string): Buffer => createHmac('sha256', key).update(JSON.stringify(['picture', scope, payload]), 'utf8').digest();

export function pictureHandle(key: Buffer, scope: CardScope, lines: ResolvedTable, line: Row, file: string, now: number): string {
  const payload = Buffer.from(JSON.stringify([rowKeyOf(lines, line), file, now + PICTURE_HANDLE_MS]), 'utf8').toString('base64url');
  return `${payload}.${sign(key, scope, payload).toString('base64url')}`;
}

/** The file a handle opens now, or null: a handle of another page, one that ran out, a picture that is gone. */
export async function pictureOf(deps: { meta: MetaDb; db: Kysely<SourceDatabase>; key: Buffer; now: number }, live: LiveStatusPage, pageRow: Row, scope: CardScope, handle: string): Promise<{ file: StoredFile; column: string } | null> {
  const column = live.answers?.word.lines.pictures;
  if (live.answers === null || column === undefined || handle.length > PICTURE_HANDLE_MAX) return null;
  const [payload = '', given = ''] = handle.split('.');
  const [expected, sent] = [sign(deps.key, scope, payload), Buffer.from(given, 'base64url')];
  if (sent.length !== expected.length || !timingSafeEqual(sent, expected)) return null;
  // Signed here, so it is what was written here.
  const [rowKey, fileId, until] = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as [string, string, number];
  if (deps.now >= until) return null;
  const { lines } = live.answers;
  const pk = pkOfRowKey(lines, rowKey);
  const row = pk === null || lines.columns.get(column)?.file === undefined ? undefined : await fetchByPk(deps.db, lines, pk);
  if (row === undefined || !fileIdsIn(row[column]).includes(fileId)) return null;
  // Still a line of something the page shows open: one taken back, or moved to another row, shows its pictures no more.
  const cards = await readCards(deps.db, live, await parentsOf(deps.db, live, pageRow));
  if (!cards.open.some((card) => String(card.asked[live.answers!.table.primaryKey[0]!]) === String(row[live.answers!.word.lines.via]))) return null;
  const file = await filesRepo(deps.meta).findById(fileId);
  return pictureFileFits(file, { connectionId: live.connectionId, tableId: lines.id, entityId: pkLabel(lines, pk!) }) ? { file, column } : null;
}
