// SPDX-License-Identifier: MIT
/**
 * A SPECIAL TABLE ON THE DATA ROUTES (`table.special`): the three things a
 * signed-in person may do there, and nothing else.
 *
 *   GET    …/data/:connectionId/:table              the rows that are theirs, whose they are and no more to ask by
 *   GET    …/data/:connectionId/:table/:recordId    one row, whole
 *   DELETE …/data/:connectionId/:table/:recordId    one row, with its files, for good
 *
 * Every route of a table asks {@link assertSpecialRoute} as its table is
 * resolved, so a route added later is refused on a special table until it is
 * listed here. Which rows a person reaches is the row test's
 * (`crud/row-limit.ts`); that each open is written down first is the read
 * log's (`crud/read-log-door.ts`).
 *
 * AN INSIDE CALL IS NOT A PERSON LOOKING. Studio's presets and the lead
 * notes ask the data routes with the person's own session, to read a row and
 * hand it on to a model or into another row. Such a call carries
 * {@link INSIDE_HEADER}, and reads no read-logged table, special or not. The
 * assistant's own calls carry its ticket, and reach no special one. A caller
 * from outside gains nothing by sending either: they only ever close.
 */
import type { FastifyRequest } from 'fastify';

import { DOOR_HEADER } from '../assistant/door.js';
import type { ResolvedTable } from '../crud/identifiers.js';
import { ForbiddenError, NotFoundError } from '../errors.js';

/** Set on every request this server makes of itself as a person (`crud/as-person.ts`). */
export const INSIDE_HEADER = 'x-adminium-inside';

const LIST = '/data/:connectionId/:table';
const RECORD = '/data/:connectionId/:table/:recordId';
const OPEN: ReadonlySet<string> = new Set([`GET ${LIST}`, `GET ${RECORD}`, `DELETE ${RECORD}`]);

const refuse = (table: ResolvedTable, what: string): never => {
  throw new ForbiddenError(`${table.name} is special: its rows are read one at a time by the people a role lets reach them, and ${what}.`, 'TABLE_FORBIDDEN', { table: table.id, reason: 'special' });
};

/** The columns a list may be asked by: a row's key, and whose it is. By any other, how many rows answer would say what they hold. */
function askedBy(table: ResolvedTable): ReadonlySet<string> {
  return new Set([...table.primaryKey, table.table.special!.subject]);
}

/** Every column a `where` names, or null when it cannot be read as one. */
function columnsOfWhere(raw: string): string[] | null {
  let tree: unknown;
  try {
    tree = JSON.parse(raw);
  } catch {
    return null;
  }
  const out: string[] = [];
  const walk = (node: unknown): boolean => {
    if (typeof node !== 'object' || node === null) return false;
    if (Array.isArray(node)) return node.every(walk);
    const one = node as Record<string, unknown>;
    if (typeof one['column'] === 'string') {
      // A comparison with another column, or through a link, is asked by that one too.
      if (Object.keys(one).some((key) => !['column', 'op', 'value'].includes(key)) || (typeof one['value'] === 'object' && one['value'] !== null && !Array.isArray(one['value']))) return false;
      out.push(one['column']);
      return true;
    }
    const groups = Object.keys(one);
    return groups.length > 0 && groups.every((key) => (key === 'and' || key === 'or' || key === 'not') && walk(one[key]));
  };
  return walk(tree) ? out : null;
}

/** Refuse what a special table is not for, before a row of it is read; and a read-logged row to a call that hands it on. */
export function assertSpecialRoute(request: FastifyRequest, table: ResolvedTable): void {
  if (table.table?.readLog === undefined) return;
  const special = table.table.special !== undefined;
  const inside = request.headers[INSIDE_HEADER] !== undefined;
  // As a row that is not there: the caller sends on what it is told.
  if ((inside && (special || request.method === 'GET')) || (special && request.headers[DOOR_HEADER] !== undefined)) throw new NotFoundError('Record not found.', {});
  if (!special) return;
  const url = (request.routeOptions.url ?? '').replace(/^.*?(?=\/data\/)/, '');
  if (!OPEN.has(`${request.method} ${url}`)) refuse(table, 'nothing else is done with them');
  const query = (request.query ?? {}) as Record<string, unknown>;
  for (const key of ['lookup', 'agg', 'compute', 'include', 'q', 'presentOnly']) if (query[key] !== undefined) refuse(table, `none is read with "${key}"`);
  if (url !== LIST) return;
  // Health answers open one at a time: a page of them would be a file of them.
  if (table.table.formsPart?.part === 'health') refuse(table, 'no list of them is made');
  const may = askedBy(table);
  if (typeof query['where'] === 'string') {
    const asked = columnsOfWhere(query['where']);
    if (asked === null || asked.some((column) => !may.has(column))) refuse(table, 'they are asked for only by whose they are');
  }
  if (typeof query['order'] === 'string' && query['order'].split(',').some((part) => !may.has(part.trim().replace(/\.(asc|desc)$/, '')))) refuse(table, 'they are put in order only by whose they are');
}
