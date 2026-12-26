// SPDX-License-Identifier: MIT
/**
 * WHOM AN ACTION WITH A `proof` ASKS ABOUT, and who needs no proof of them.
 *
 * The proof is for somebody who does not see who the person is. A member of
 * staff who reads the person's details anyway learns nothing by guessing, so
 * they are asked for none and counted for none: a stranger who used up the
 * tries of a person never keeps them from serving that person. And they alone
 * lift such a count for the others (`POST /ledgers/…/proofs/lift`).
 *
 * "Reads the details" means: reads the very column the proof is compared
 * with, on that person's very row. Which column that is only the add-on's own
 * code knows, so every personal column of each table the person is found in
 * must be shown to them (every column, where none is marked personal). A role
 * that reads the table for the name alone knows nobody: it is asked for the
 * proof and counted like anybody else. A role held to some of the rows knows
 * the people on those, and nobody besides. A table with a secret column is
 * read whole by nobody, so everybody is asked.
 */
import { linkInputTable, type LedgerAction } from '@adminium/manifest';
import type { FastifyRequest } from 'fastify';
import { sql, type Kysely, type RawBuilder, type SqlBool } from 'kysely';

import { columnPolicyFor } from '../connections/effective-schema.js';
import type { SourceDatabase } from '../connections/manager.js';
import type { ResolvedTable } from '../crud/identifiers.js';
import { canReadPii } from '../crud/mask.js';
import type { RowTest } from '../crud/row-limit.js';
import { rowTestOf } from '../crud/row-limit-context.js';
import { reachOfRequest } from '../crud/row-reach-request.js';
import { normalizeWriteValue } from '../crud/write-values.js';
import { readLimitOf } from '../rbac/read-limits.js';
import type { ResolvedLedger } from './registry.js';

const inputsOf = (from: string | readonly string[]): readonly string[] => (typeof from === 'string' ? [from] : from);

/** Where an action finds the person an input names: the table, and its column that holds the input. */
export function proofPlaces(action: Pick<LedgerAction, 'inputs' | 'reads' | 'proof'>, ledger: Pick<ResolvedLedger, 'table'>): { input: string; table: ResolvedTable; column: string; link: boolean }[] {
  return (action.proof?.of ?? []).flatMap((input) => {
    const link = action.inputs[input]?.startsWith('link') === true;
    const linked = link ? linkInputTable(action, input, (ref) => ledger.table(ref)?.primaryKey[0]) : null;
    return action.reads.flatMap((read) =>
      read.by.flatMap((by) => {
        const table = inputsOf(by.from).includes(`input.${input}`) && (linked === null || read.table === linked) ? ledger.table(read.table) : null;
        return table === null ? [] : [{ input, table, column: by.column, link }];
      }),
    );
  });
}

type Db = Kysely<SourceDatabase>;
type Places = ReturnType<typeof proofPlaces>;
type Asking = { connectionId: string; action: Pick<LedgerAction, 'inputs' | 'reads' | 'proof'>; ledger: Pick<ResolvedLedger, 'table'>; db: Db };

/** Whether they are shown every column of a table a proof could be compared with; and of which rows: null is all of them. */
async function shownTo(request: FastifyRequest, connectionId: string, table: ResolvedTable): Promise<{ rows: RowTest | null } | null> {
  if (!(await request.can(`table:${connectionId}:${table.id}:read`))) return null;
  const { masked: personal, secret } = table.table === undefined ? { masked: new Set<string>(), secret: new Set<string>() } : columnPolicyFor(table.table);
  // A secret column is shown to nobody, and may be the very one (a PIN).
  if (secret.size > 0) return null;
  if (personal.size > 0 && !(await canReadPii(request, connectionId, table.id))) return null;
  const readable = readLimitOf(await request.server.rbac.resolve(request), connectionId, table.id);
  if (readable !== null && [...(personal.size > 0 ? personal : table.columns.keys())].some((column) => !readable.has(column) && !table.primaryKey.includes(column))) return null;
  const reach = await reachOfRequest(request.server.rbac.meta, request, connectionId);
  if (reach === null) return { rows: null };
  if (reach === 'unreadable' || reach.view.linkTable(table.id) === null) return null;
  return { rows: rowTestOf(reach.rows, table.id, 'read') };
}

/** Whether every row these inputs name in a table is one the test lets through, and there is one. */
async function reachesAll(db: Db, table: ResolvedTable, places: Places, inputs: Readonly<Record<string, unknown>>, test: RowTest): Promise<boolean> {
  const named = places.flatMap(({ input, column, link }): RawBuilder<SqlBool>[] => {
    const value = inputs[input];
    const at = table.columns.get(column);
    if (at === undefined || value === null || value === undefined || String(value).trim() === '') return [];
    // An address in any spelling: a row more is a row more to be reached.
    return [link ? sql<SqlBool>`${sql.ref(column)} = ${normalizeWriteValue(at, value)}` : sql<SqlBool>`lower(trim(${sql.ref(column)})) = ${String(value).trim().toLowerCase()}`];
  });
  if (named.length === 0) return false;
  const rows = () => db.selectFrom(table.id as never).select(sql<number>`count(*)`.as('n')).where(sql<SqlBool>`(${sql.join(named, sql` or `)})`);
  const count = async (query: { executeTakeFirst(): Promise<unknown> }): Promise<number> => Number(((await query.executeTakeFirst()) as { n?: unknown } | undefined)?.n ?? 0);
  const all = await count(rows());
  return all > 0 && (await count(rows().where(test(db, table.name)))) === all;
}

/**
 * For whoever calls: whether they read the details of the person some inputs
 * name, and so need no proof of them. Nobody signed in, or no table to ask
 * about: of nobody.
 */
export async function knowsThePeople(request: FastifyRequest | null, { connectionId, action, ledger, db }: Asking): Promise<(inputs: Readonly<Record<string, unknown>>) => Promise<boolean>> {
  const nobody = () => Promise.resolve(false);
  if (request === null || typeof request.can !== 'function') return nobody;
  const places = proofPlaces(action, ledger);
  const tables = new Map(places.map((place) => [place.table.id, place.table]));
  if (tables.size === 0) return nobody;
  const held: { table: ResolvedTable; test: RowTest }[] = [];
  for (const table of tables.values()) {
    const shown = await shownTo(request, connectionId, table);
    if (shown === null) return nobody;
    if (shown.rows !== null) held.push({ table, test: shown.rows });
  }
  return async (inputs) => {
    for (const { table, test } of held) if (!(await reachesAll(db, table, places.filter((place) => place.table.id === table.id), inputs, test))) return false;
    return true;
  };
}
