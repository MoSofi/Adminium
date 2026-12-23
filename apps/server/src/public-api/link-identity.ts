// SPDX-License-Identifier: MIT
/**
 * WHOM A SIGN-IN LINK IS FOR: the entry a key signs people in through, and the
 * one person behind an address or a key while that entry still shows them.
 * Read by the links themselves and by mail judged for its reader.
 */
import { sql, type Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import { compileFilter } from '../crud/filters.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { hashAddress, normaliseAddress } from './claim-code.js';
import type { RememberDefinition } from './remember.js';
import { mandatoryAt } from './relative-filters.js';
import type { CompiledResource, CompiledScope } from './scope.js';

/** The identity a key signs people in through by link, as the request path needs it. */
export interface LinkIdentity {
  ref: string;
  resource: CompiledResource;
  /** The column holding the address. */
  email: string;
  /** The column a session is pinned to (the row's key). */
  column: string;
  /** "Keep me signed in on this device", when the app offers it. */
  remember?: RememberDefinition | undefined;
}

/** The link identity of a compiled scope, or null when the key signs nobody in that way. */
export function linkIdentityOf(scope: CompiledScope): LinkIdentity | null {
  const claim = scope.claim;
  if (claim === null || claim === undefined || claim.strategy !== 'email-link' || claim.verify !== 'email-link' || claim.email === undefined) return null;
  const resource = scope.byRef.get(claim.ref);
  const column = resource?.claim?.column;
  if (resource === undefined || column === undefined) return null;
  return { ref: claim.ref, resource, email: claim.email, column, ...(claim.remember === undefined ? {} : { remember: claim.remember }) };
}

/** The identity's table rows, narrowed by the identity's own filters — what a claim would see. */
function identityQuery(db: Kysely<SourceDatabase>, view: SnapshotView, table: ResolvedTable, identity: LinkIdentity, timezone: string, dialect: Parameters<typeof compileFilter>[1]['dialect']) {
  let query = db.selectFrom(table.id as never).selectAll();
  const mandatory = mandatoryAt(identity.resource.where, table, timezone);
  if (mandatory !== null) {
    const ctx = { view, table, canReadPii: true, dynamic: db.dynamic, dialect };
    query = query.where((eb) => compileFilter(eb as never, ctx, mandatory));
  }
  return query;
}

/**
 * The one person whose address this is, or null for nobody — or for two,
 * which is nobody's.
 *
 * The database finds the candidates, and the address's own keyed hash
 * decides: a MySQL collation reads `adà@` as `ada@`, and a look-alike
 * spelling must be a stranger's address — counted, capped and answered as
 * one — never a second way to mail a client.
 */
export async function personByAddress(input: {
  db: Kysely<SourceDatabase>;
  view: SnapshotView;
  table: ResolvedTable;
  identity: LinkIdentity;
  timezone: string;
  dialect: Parameters<typeof compileFilter>[1]['dialect'];
  address: string;
  addressSecret: Buffer;
}): Promise<Row | null> {
  const typed = hashAddress(input.addressSecret, input.address);
  const candidates = (await identityQuery(input.db, input.view, input.table, input.identity, input.timezone, input.dialect)
    .where(sql`lower(trim(${sql.ref(input.identity.email)}))`, '=', normaliseAddress(input.address) as never)
    .limit(20)
    .execute()) as Row[];
  const rows = candidates.filter((row) => {
    const email = row[input.identity.email];
    return typeof email === 'string' && hashAddress(input.addressSecret, email) === typed;
  });
  return rows.length === 1 ? (rows[0] as Row) : null;
}

/** The person a link names, by their key, while the identity still shows them. */
export async function personByKey(input: {
  db: Kysely<SourceDatabase>;
  view: SnapshotView;
  table: ResolvedTable;
  identity: LinkIdentity;
  timezone: string;
  dialect: Parameters<typeof compileFilter>[1]['dialect'];
  value: string | number;
}): Promise<Row | null> {
  const rows = (await identityQuery(input.db, input.view, input.table, input.identity, input.timezone, input.dialect)
    .where(input.db.dynamic.ref(input.identity.column), '=', input.value as never)
    .limit(2)
    .execute()) as Row[];
  return rows.length === 1 ? (rows[0] as Row) : null;
}
