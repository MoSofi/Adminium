// SPDX-License-Identifier: MIT
/**
 * A BOOKING TOLD once its save has committed, as every row Adminium writes is:
 * the audit, live screens, the app's e-mails, its rules, and what it handed to
 * an add-on's ledger. One way for the person's door, the desk's and Adminium's
 * own jobs; only who made it differs.
 */
import type { MetaDb } from '@adminium/meta';
import type { FastifyInstance, FastifyRequest } from 'fastify';

import { afterRecordWrite, publishChildWrite, tellRowBelow } from '../crud/after-record-write.js';
import type { PostedOutcome } from '../crud/ledger-write.js';
import type { Row } from '../crud/mask.js';
import { pkLabel } from '../crud/records.js';
import type { ResolvedTable } from '../crud/identifiers.js';
import { tellPostings } from '../ledgers/announce.js';
import type { BookAt } from './at.js';

/** Who a booking is told to be made by. */
export type BookTeller =
  | { by: 'door'; keyId: string }
  | { by: 'desk'; request: FastifyRequest }
  | { by: 'job' };

export interface TellDeps {
  /** Absent in a test that writes rows alone: nobody is told. */
  app?: FastifyInstance | undefined;
  meta: MetaDb;
}

const SYSTEM = { id: null, label: 'Bookings', kind: 'system' } as const;

export async function tellBooked(
  deps: TellDeps,
  at: Pick<BookAt, 'connectionId' | 'view'>,
  teller: BookTeller,
  change: { table: ResolvedTable; action: 'create' | 'update'; before: Row | null; after: Row | null; postings?: readonly PostedOutcome[] | undefined; below?: readonly { table: ResolvedTable; row: Row }[] | undefined },
): Promise<void> {
  const { app } = deps;
  if (app === undefined || (change.after ?? change.before) === null) return;
  const { table } = change;
  const row = (change.after ?? change.before)!;
  const pk = Object.fromEntries(table.primaryKey.map((column) => [column, row[column]]));
  const origin = teller.by === 'door' ? ('public' as const) : teller.by === 'desk' ? ('dashboard' as const) : ('automation' as const);
  const actor = teller.by === 'door' ? { id: null, label: `public:${teller.keyId}`, kind: 'api-key' as const } : SYSTEM;
  await afterRecordWrite(app, {
    request: teller.by === 'desk' ? teller.request : null,
    ...(teller.by === 'desk' ? {} : { actor }),
    meta: deps.meta,
    connectionId: at.connectionId,
    table,
    action: change.action,
    entity: { connectionId: at.connectionId, table: table.id, pk, label: pkLabel(table, pk) },
    before: change.before,
    after: change.after,
    origin,
  });
  for (const child of change.below ?? []) {
    publishChildWrite(app, { connectionId: at.connectionId, table: child.table, action: 'create', pk: Object.fromEntries(child.table.primaryKey.map((column) => [column, child.row[column]])), row: child.row });
    await tellRowBelow(app, { connectionId: at.connectionId, table: child.table, row: child.row, origin, request: teller.by === 'desk' ? teller.request : null });
  }
  await tellPostings(app, { connectionId: at.connectionId, view: at.view, postings: change.postings, origin, ...(teller.by === 'desk' ? { request: teller.request } : { actor: SYSTEM }) });
}
