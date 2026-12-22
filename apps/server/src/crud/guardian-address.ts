// SPDX-License-Identifier: MIT
/**
 * A PROOF IS OF AN ADDRESS. A guardian link reaches a student on proofs made
 * by people through the address they sign in with (`public-api/guardians.ts`):
 * the guardian proved their mailbox, the adult student accepted from theirs,
 * the office checked the guardian outside the app. When the address of one of
 * the two people changes, the proofs made from the old one go with it:
 *
 *   - the GUARDIAN's address: every proof of the link. The new mailbox may
 *     prove itself, but who holds it is somebody nobody has said yes to yet:
 *     the adult student accepts again, or the office checks again;
 *   - the STUDENT's address: the student's accept. The office's check is of
 *     the people, not of the student's mailbox, and stays, and so does that
 *     the guardian added the child themself;
 *   - a link that was active and is proved no longer leaves the active state:
 *     to the state an invitation waits in (`guardians.state.invited`), or,
 *     where the app names none, to its end. Nothing that reads only the state
 *     (a message to a student's guardians) reaches the new mailbox.
 *
 * Asked in the write service's step that tells the consent log, after the
 * statement and on the write's own handle, so every writer is held to it: a
 * desk edit, a bulk edit, a person's file, an undo, a rule. An app's own sample
 * and seed rows carry history and are not asked, as the link guard does not
 * ask them (`guardian-links.ts`). An ended link is left as it ended.
 *
 * The sibling rule, that a proved link never moves to another person, is the
 * link guard's (`guardian-links.ts`): a proof belongs to the pair, and to the
 * addresses, it was made for.
 */
import { guardianLinkTables, type Guardians } from '@adminium/manifest';
import { appTablesRepo, type ManifestsRepo, type MetaDb } from '@adminium/meta';
import type { Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import { agreedBy } from '../public-api/guardians.js';
import type { ResolvedTable } from './identifiers.js';
import type { Row } from './mask.js';
import type { WriteContext, WriteTarget } from './write-context.js';

export interface AddressProofs {
  /** Whether a change of this table may move an address a link was proved from: such a change is read first. */
  hears(target: Pick<WriteTarget, 'connectionId' | 'table'>): Promise<boolean>;
  /** One row changed: the proofs made from an address it no longer holds go. */
  written(write: { target: WriteTarget; context: WriteContext; record: Row; before: Row }): Promise<void>;
}

/** One identity table a key's guardians are named on, with its sign-in address and the link table. */
interface Watched {
  /** The column holding the address its people sign in with. */
  email: string;
  /** The link table's name, as the app's tables record it. */
  links: string;
  guardians: Guardians;
}

/** An app's sample or seed rows: history the app brings, not a person's act. */
const history = (context: WriteContext): boolean => context.origin === 'import' && context.stamps !== 'left-out';

/** An address as a person signs in with it: a change of case or of spaces around it is no change. */
const address = (value: unknown): string | null => (typeof value === 'string' ? value.trim().toLowerCase() : value === null || value === undefined ? null : String(value));

/** The identity tables of a manifest's keys that name guardians, by the app's table ref. */
function watchedOf(document: unknown, tableName: (ref: string) => string | undefined): Map<string, Watched> {
  const entries = ((document as { publicAccess?: unknown[] } | undefined)?.publicAccess ?? []) as { table: string; guardians?: Guardians; claim?: { email?: unknown } }[];
  const out = new Map<string, Watched>();
  for (const [, link] of guardianLinkTables(entries)) {
    const entry = entries.find((one) => one.table === link.identity && one.guardians !== undefined);
    const email = entry?.claim?.email;
    const links = tableName(link.guardians.table);
    // A key that signs nobody in by an address, or a link table the app no longer has: no proof here is of an address.
    if (typeof email !== 'string' || links === undefined || out.has(link.identity)) continue;
    out.set(link.identity, { email, links, guardians: link.guardians });
  }
  return out;
}

/**
 * Empties the proofs the old address of the person `key` made on the links of `links`, on `side`, and takes a
 * link proved no longer out of the active state. Ended links are left alone. Returns nothing: the rows say it.
 */
export async function clearAddressProofs(db: Kysely<SourceDatabase>, links: Pick<ResolvedTable, 'id'>, spec: Guardians, side: 'guardian' | 'student', key: unknown): Promise<void> {
  const d = db as unknown as Kysely<Record<string, Record<string, unknown>>>;
  const ref = (column: string) => d.dynamic.ref(column);
  const person = side === 'guardian' ? spec.guardian : spec.student;
  const cleared = side === 'guardian' ? Object.values(spec.proofs).filter((column) => column !== undefined) : [spec.proofs.student];
  await d
    .updateTable(links.id)
    .set(Object.fromEntries(cleared.map((column) => [column, null])) as never)
    .where((eb) => eb.and([eb(ref(person), '=', key as never), eb(ref(spec.state.column), '<>', spec.state.ended as never), eb.or(cleared.map((column) => eb(ref(column), 'is not', null)))]))
    .execute();
  // Proved, as the reach reads it: the guardian's mailbox, and the student's accept or the office's check.
  await d
    .updateTable(links.id)
    .set({ [spec.state.column]: spec.state.invited ?? spec.state.ended } as never)
    .where((eb) =>
      eb.and([
        eb(ref(person), '=', key as never),
        eb(ref(spec.state.column), '=', spec.state.active as never),
        eb.or([eb(ref(spec.proofs.guardian), 'is', null), eb.and(agreedBy(spec).map((column) => eb(ref(column), 'is', null)))]),
      ]),
    )
    .execute();
}

export function createGuardianAddressWatch(deps: { meta: MetaDb; manifests: Pick<ManifestsRepo, 'findById'> }): AddressProofs {
  // A stored manifest never changes under its id: its public entries are read once.
  const documents = new Map<string, Promise<unknown>>();
  const documentOf = (manifestId: string) => {
    let found = documents.get(manifestId);
    if (found === undefined) {
      found = deps.manifests.findById(manifestId).then((installed) => installed?.document);
      found.catch(() => documents.delete(manifestId));
      documents.set(manifestId, found);
    }
    return found;
  };
  /** The identity table a write names, with its address and links; null for any other table. */
  const appTable = async (target: Pick<WriteTarget, 'connectionId' | 'table'>): Promise<Watched | null> => {
    const name = target.table.id.slice(target.table.id.lastIndexOf('.') + 1);
    const records = (await appTablesRepo(deps.meta).forConnection(target.connectionId)).filter((one) => one.role === 'app' && one.state !== 'dropped');
    const record = records.find((one) => one.tableName === name);
    if (record === undefined || record.manifestId === null) return null;
    const manifestId = record.manifestId;
    const tableName = (ref: string) => records.find((one) => one.manifestId === manifestId && one.ref === ref)?.tableName;
    return watchedOf(await documentOf(manifestId), tableName).get(record.ref) ?? null;
  };

  return {
    async hears(target) {
      return (await appTable(target)) !== null;
    },
    async written({ target, context, record, before }) {
      if (history(context)) return;
      const watched = await appTable(target);
      if (watched === null || address(before[watched.email]) === address(record[watched.email])) return;
      // The person a link names: the identity's own key, as its links hold it.
      const own = target.table.primaryKey.length === 1 ? target.table.primaryKey[0]! : undefined;
      const key = own === undefined ? undefined : before[own];
      if (key === null || key === undefined) return;
      let links: ResolvedTable;
      try {
        links = target.view.table(`${target.table.id.slice(0, target.table.id.lastIndexOf('.') + 1)}${watched.links}`);
      } catch {
        return;
      }
      for (const side of ['guardian', 'student'] as const) await clearAddressProofs(target.db, links, watched.guardians, side, key);
    },
  };
}
