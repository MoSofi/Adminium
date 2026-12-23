// SPDX-License-Identifier: MIT
/**
 * A RULE RUN ABOUT A SAMPLE ROW.
 *
 * Sample people are staff who cannot sign in (status `sample`), and a rule
 * hands a row to nobody who cannot sign in: a person suspended, removed, or a
 * sample. On the sample itself that turned a sample job's sign-off into a
 * failed write, as its aftercare call must have an owner and the job's rep
 * is a sample person. So a rule's write may name a sample person when, and
 * only when, the row the run is about is a sample row: a real row is never
 * handed to somebody who does not exist.
 *
 * What such a run makes is sample too: each row it creates is entered in the
 * lists that name the row it ran from (`listMadeRow`), so "Remove sample
 * data" takes it with them — but not one that names somebody real, by a link
 * or by the address or name written in it. A row a real person wrote is never
 * entered.
 */
import type { User } from '@adminium/meta';

import { listMadeRow, sampleListsNaming, saysSample, type SampleList } from '../apps/sample-ledger.js';
import type { ResolvedTable } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import type { ActionContext } from './actions/types.js';

/** One look for each read of a run's record (a step reads the record again, and asks again). */
const looked = new WeakMap<object, Promise<SampleList[]>>();

function listsNaming(meta: ActionContext['meta'], source: NonNullable<ActionContext['source']>): Promise<SampleList[]> {
  const pk = Object.fromEntries(source.table.primaryKey.map((column) => [column, source.row[column] ?? (source.record.pk as Row)[column]]));
  return sampleListsNaming(meta, source.db, source.connectionId, source.table, pk).catch(() => []);
}

/** The sample lists that name the row this run is about; none for a real row, a removed row or a run about no row. */
export function sampleListsOfRun(ctx: Pick<ActionContext, 'meta' | 'source'>): Promise<SampleList[]> {
  const source = ctx.source;
  if (source === null || source.removed === true) return Promise.resolve([]);
  let found = looked.get(source);
  if (found === undefined) {
    found = listsNaming(ctx.meta, source);
    looked.set(source, found);
  }
  return found;
}

/**
 * Whether the row this run is about is a sample row, or was one until it was
 * removed: a rehearsal's booking may name a real member, and a row the app
 * came with an address somebody else has. Asked before a step writes to the
 * address, or the number, on the record.
 */
export async function isSampleRun(ctx: Pick<ActionContext, 'meta' | 'source'>): Promise<boolean> {
  const source = ctx.source;
  if (source === null) return false;
  return (await (source.removed === true ? listsNaming(ctx.meta, source) : sampleListsOfRun(ctx))).length > 0;
}

/** Whether a rule's write may name this person: a sample person, on a run about a sample row. */
export async function mayNameSample(ctx: Pick<ActionContext, 'meta' | 'source'>, user: Pick<User, 'status'>): Promise<boolean> {
  if (user.status !== 'sample') return false;
  return (await sampleListsOfRun(ctx)).length > 0;
}

/** A row the run just made, entered as sample when the run is about a sample row. */
export async function listWhenSample(ctx: Pick<ActionContext, 'meta' | 'source' | 'now'>, table: ResolvedTable, row: Row): Promise<void> {
  const source = ctx.source;
  if (source === null) return;
  const lists = await sampleListsOfRun(ctx);
  if (lists.length === 0) return;
  // What cannot be asked is real, and stays.
  if ((await saysSample(ctx.meta, source, table, row, source.row).catch(() => null)) === null) return;
  const pk = Object.fromEntries(table.primaryKey.map((column) => [column, row[column]]));
  // The row is made either way: a list that cannot be written leaves it the operator's, as every rule-made row was before.
  const from = [{ table: source.table, pk: Object.fromEntries(source.table.primaryKey.map((column) => [column, source.row[column] ?? (source.record.pk as Row)[column]])) }];
  await listMadeRow(ctx.meta, { connectionId: source.connectionId, db: source.db, dialect: source.dialect, view: source.view, table }, pk, lists, ctx.now, from).catch(() => 0);
}
