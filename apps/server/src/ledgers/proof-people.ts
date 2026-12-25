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
 * "Reads the details" is asked of every table a person is found in by the
 * inputs that name them: the table is read whole, and its personal columns
 * are shown.
 */
import { linkInputTable, type LedgerAction } from '@adminium/manifest';
import type { FastifyRequest } from 'fastify';

import { columnPolicyFor } from '../connections/effective-schema.js';
import type { ResolvedTable } from '../crud/identifiers.js';
import { canReadPii } from '../crud/mask.js';
import { wholeTableReader } from '../crud/row-reach-request.js';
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

/** Whether whoever calls reads the details of the people this action asks about: they need no proof of them. Nobody signed in, or no table to ask about: no. */
export async function knowsThePeople(request: FastifyRequest | null, connectionId: string, action: Pick<LedgerAction, 'inputs' | 'reads' | 'proof'>, ledger: Pick<ResolvedLedger, 'table'>): Promise<boolean> {
  if (request === null || typeof request.can !== 'function') return false;
  const tables = new Map(proofPlaces(action, ledger).map((place) => [place.table.id, place.table]));
  if (tables.size === 0) return false;
  const whole = wholeTableReader(request.server.rbac.meta, request);
  for (const table of tables.values()) {
    if (!(await whole(connectionId, table.id))) return false;
    if (table.table !== undefined && columnPolicyFor(table.table).masked.size > 0 && !(await canReadPii(request, connectionId, table.id))) return false;
  }
  return true;
}
