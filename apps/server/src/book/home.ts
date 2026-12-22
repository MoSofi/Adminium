// SPDX-License-Identifier: MIT
/**
 * THE APP A BOOKING RULE CAME WITH: whose memberships pay, how it tells a
 * minor, and the links that make somebody a guardian — read from the app as it
 * is installed on this database, so the desk and Adminium's own jobs, which
 * come through no public entry, are held to the same as a page.
 */
import { guardianLinkTables, type Guardians } from '@adminium/manifest';
import { appTablesRepo, manifestsRepo, realTableOf, type MetaDb } from '@adminium/meta';
import type { Kysely } from 'kysely';

import type { SourceDatabase } from '../connections/manager.js';
import { Reads } from '../crud/capacity/count.js';
import { installedCustomerKey } from '../public-api/customer-key.js';
import type { WriteContext } from '../crud/write-context.js';
import type { RecordWriteService } from '../crud/write-service.js';
import { grantKeyOn } from '../installs/resolve.js';
import { tableIdOrNull } from '../installs/table-id.js';
import { linkedStudent, reachingFilter, type GuardiansSpec } from '../public-api/guardians.js';
import { everyRow } from '../public-api/enrol.js';
import { agedBy, type MinorSpec } from '../public-api/minors.js';
import { targetOf } from './place.js';
import type { BookAt } from './at.js';
import type { BookKnows } from './facts.js';

export interface BookHome {
  /** The key its memberships are kept under. */
  appKey: string;
  /** The people's guardian links, its tables by their ids here; null: the app has none. */
  guardians: GuardiansSpec | null;
  minor: MinorSpec | null;
}

/** Reading a manifest back opens no secret: none is asked for. */
const NO_SECRETS = {
  encrypt: (): string => {
    throw new Error("reading an app's guardians never stores a credential");
  },
  decrypt: (): string => {
    throw new Error("reading an app's guardians never reads a credential");
  },
};

/** Stored manifests never change under their id: what each says of guardians is worked out once. */
const LINKS = new Map<string, ReadonlyMap<string, { identity: string; guardians: Guardians }>>();

export async function bookHome(meta: MetaDb, at: Pick<BookAt, 'connectionId' | 'view' | 'table' | 'people'>, db: Kysely<SourceDatabase>): Promise<BookHome | null> {
  const model = at.view.model;
  const records = (await appTablesRepo(meta).forConnection(at.connectionId)).filter((one) => one.role === 'app' && one.state !== 'dropped');
  const mine = records.find((one) => tableIdOrNull(model, realTableOf(one)) === at.table.id);
  if (mine === undefined || mine.manifestId === null) return null;
  let links = LINKS.get(mine.manifestId);
  if (links === undefined) {
    const installed = await manifestsRepo(meta, NO_SECRETS).findById(mine.manifestId);
    links = guardianLinkTables(((installed?.document as { publicAccess?: unknown[] } | undefined)?.publicAccess ?? []) as Parameters<typeof guardianLinkTables>[0]);
    LINKS.set(mine.manifestId, links);
  }
  const idOf = (ref: string): string | null => {
    const record = records.find((one) => one.manifestId === mine.manifestId && one.ref === ref);
    return record === undefined ? null : tableIdOrNull(model, realTableOf(record));
  };
  let guardians: GuardiansSpec | null = null;
  for (const [ref, link] of links) {
    const table = idOf(ref);
    if (table !== null && idOf(link.identity) === at.people.table.id) guardians = { ...link.guardians, table } as GuardiansSpec;
  }
  // The age somebody decides for themself from may be the business's own setting.
  const reads = new Reads(db);
  const said = (guardians?.minor as MinorSpec | undefined) ?? null;
  const minor =
    said === null
      ? null
      : await agedBy(said, async (ref, column) => {
          const table = idOf(ref);
          return table === null ? undefined : reads.setting({ table, column });
        });
  return { appKey: await grantKeyOn(meta, mine.appKey, at.connectionId), guardians, minor };
}

/** What a booking is judged with, by the app it came with. */
export async function knowsOf(
  deps: { meta: MetaDb; writes: RecordWriteService },
  at: BookAt,
  db: Kysely<SourceDatabase>,
  home: BookHome | null,
  context: WriteContext,
  opts: { rehearsing?: boolean; paysOnline?: boolean } = {},
): Promise<BookKnows> {
  return {
    meta: deps.meta,
    appKey: home?.appKey ?? null,
    minor: home?.minor ?? null,
    packs: at.rule.pack === undefined ? null : await deps.writes.packsOf(targetOf(at, db), { ...context, book: { by: 'door' } }),
    customerKey: installedCustomerKey,
    refOf: (tableId) => deps.writes.refOf(at.connectionId, tableId),
    rehearsing: opts.rehearsing === true,
    paysOnline: opts.paysOnline === true,
  };
}

/** Whether somebody is an active, proved guardian of the person, now. */
export async function isGuardian(at: BookAt, db: Kysely<SourceDatabase>, home: BookHome | null, guardian: string, person: string): Promise<boolean> {
  if (home?.guardians == null) return false;
  return (await linkedStudent({ db: db as never, view: at.view, dialect: at.dialect }, home.guardians, guardian, person)) !== null;
}

/** Who a person's links reach now, by key: their guardians, or (`children`) whom they follow. */
async function linkedTo(at: BookAt, db: Kysely<SourceDatabase>, home: BookHome | null, person: string, whom: 'guardians' | 'children'): Promise<string[]> {
  const spec = home?.guardians;
  if (spec == null) return [];
  const [by, to] = whom === 'guardians' ? [spec.student, spec.guardian] : [spec.guardian, spec.student];
  const rows = await everyRow({ db: db as never, view: at.view, dialect: at.dialect }, at.view.table(spec.table), [{ column: by, op: 'eq', value: person as never }, reachingFilter(spec)]);
  return [...new Set(rows.map((row) => String(row[to])))];
}
export const guardiansOf = (at: BookAt, db: Kysely<SourceDatabase>, home: BookHome | null, person: string): Promise<string[]> => linkedTo(at, db, home, person, 'guardians');
export const childrenOf = (at: BookAt, db: Kysely<SourceDatabase>, home: BookHome | null, person: string): Promise<string[]> => linkedTo(at, db, home, person, 'children');
