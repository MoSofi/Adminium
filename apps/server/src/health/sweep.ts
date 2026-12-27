// SPDX-License-Identifier: MIT
/**
 * HEALTH ANSWERS WHOSE TIME IS UP, taken away by the engine: when the server
 * starts, before it answers its first request (a restored backup may hold
 * answers that were due since it was made), and every hour after.
 *
 * Per person (`store.ts` `dueOf`): the second yes that never came, a year
 * with nothing said again, and so many days after the last thing of the app
 * that held them ended. And answers nobody can be asked about any more: of an
 * app that is no longer installed here, or that asks no health questions now,
 * and of a person whose row is gone. A consent left with no answers goes too.
 *
 * An app whose word cannot be read, or whose tables are not there, is left
 * alone and logged: a file that will not parse today is no reason to delete.
 *
 * A month before a year is over, whoever can say that they are still right is
 * asked once by e-mail (`remind.ts`).
 *
 * Each person's removal is one audit line, by the system, with why and never
 * what.
 */
import { auditRepo, connectionTenantConfig, type MetaDb } from '@adminium/meta';
import type { Dialect } from '@adminium/engine';
import { sql, type Kysely } from 'kysely';
import type { FastifyBaseLogger } from 'fastify';

import type { AddOnInstalls } from '../apps/table-ref.js';
import type { ConnectionManager, SourceDatabase } from '../connections/manager.js';
import { writableConnections } from '../connections/own-writes.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { loadSnapshotView } from '../data-io/snapshot-view.js';
import { formsAddOnsOn, storedFormsAddOns } from '../forms/installed.js';
import { onSpecialRows, wipedForGood } from '../special/rows.js';
import { remindOf, type RemindDeps } from './remind.js';
import { dropAnswers, dueOf, type HealthDue } from './store.js';
import { healthOf, type HealthSetup } from './word.js';

const PAGE = 200;

export interface HealthSweepDeps {
  meta: MetaDb;
  manager: Pick<ConnectionManager, 'data'>;
  installs: () => Promise<AddOnInstalls>;
  now?: (() => number) | undefined;
  log?: Pick<FastifyBaseLogger, 'info' | 'warn'> | undefined;
  /** How the business signs its mail (`health/remind.ts`). */
  contact?: RemindDeps['contact'];
}

type Why = HealthDue | 'app-gone' | 'person-gone';

/** The line a removal leaves: whose, from which app, and why. Never what was said. */
export async function auditHealth(meta: MetaDb, input: { connectionId: string; table: string; personKey: string; app: string; action: string; changes: Record<string, unknown> }, at: number): Promise<void> {
  await auditRepo(meta).append(
    {
      actorKind: 'system',
      actorId: null,
      actorLabel: 'system',
      category: 'data',
      action: input.action,
      connectionId: input.connectionId,
      entity: { connectionId: input.connectionId, table: input.table, pk: { person: input.personKey }, label: input.personKey },
      changes: { after: { app: input.app, ...input.changes } },
    },
    at,
  );
}

/** One pass over every forms add-on's health answers. Answers how many people's went, by why. */
export async function sweepHealth(deps: HealthSweepDeps): Promise<Partial<Record<Why | 'reminded', number>>> {
  const now = (deps.now ?? Date.now)();
  const stored = await storedFormsAddOns(deps.meta);
  const out: Partial<Record<Why | 'reminded', number>> = {};
  const installs = await deps.installs();
  const writable = await writableConnections(deps.meta);
  for (const connectionId of [...new Set(stored.filter((one) => one.block.health !== undefined).map((one) => one.connectionId))].sort()) {
    // Adminium never writes to a read-only connection, by itself least of all.
    if (!writable.has(connectionId)) continue;
    let view: SnapshotView;
    let db: Kysely<SourceDatabase>;
    let dialect: Dialect;
    try {
      view = await loadSnapshotView(deps.meta, connectionId);
      ({ db, dialect } = await deps.manager.data(connectionId));
    } catch {
      // A database that cannot be reached now is swept the next hour.
      continue;
    }
    const timezone = (await connectionTenantConfig(deps.meta, connectionId))?.timezone ?? 'UTC';
    for (const addOn of await formsAddOnsOn(deps.meta, connectionId, view, stored)) {
      const answers = addOn.health;
      if (answers === null || answers.table.special === undefined || answers.primaryKey.length !== 1) continue;
      const setups = new Map<string, HealthSetup | 'gone' | 'broken'>();
      const setupOf = async (app: string) => {
        const known = setups.get(app);
        if (known !== undefined) return known;
        const found = await healthOf(deps.meta, installs, view, app);
        // An app that names another forms add-on now keeps nothing here.
        const one = found.state === 'here' ? (found.setup.answers.id === answers.id ? found.setup : ('gone' as const)) : found.state === 'none' ? ('gone' as const) : ('broken' as const);
        if (one === 'broken') deps.log?.warn({ app, connectionId }, 'health: the app says it asks health questions and its tables are not there; its answers are left as they are');
        setups.set(app, one);
        return one;
      };
      const took = async (why: Why, app: string, table: ResolvedTable, personKey: string): Promise<void> => {
        out[why] = (out[why] ?? 0) + 1;
        await auditHealth(deps.meta, { connectionId, table: table.id, personKey, app, action: 'health.deleted', changes: { why } }, now);
      };
      const key = answers.primaryKey[0]!;
      let after: unknown;
      for (;;) {
        // Never what was said: only what says whether it goes.
        let query = db.selectFrom(answers.id as never).select([key, 'app', 'person_table', 'person_key', 'language', 'given_at', 'agreed_at', 'confirmed_at', 'reminded_at'].map((name) => sql.ref(name).as(name)) as never);
        if (after !== undefined) query = query.where(sql.ref(key), '>', after as never);
        const page = (await onSpecialRows(answers, () => query.orderBy(sql.ref(key) as never).limit(PAGE).execute())) as Row[];
        for (const row of page) {
          const app = String(row['app']);
          const personKey = String(row['person_key']);
          try {
            const setup = await setupOf(app);
            if (setup === 'broken') continue;
            if (setup === 'gone') {
              await wipedForGood(db, () => onSpecialRows(answers, () => db.deleteFrom(answers.id as never).where(sql.ref(key), '=', row[key] as never).execute()));
              await took('app-gone', app, answers, personKey);
              continue;
            }
            const person = await db.selectFrom(setup.people.id as never).select(sql.ref(setup.people.primaryKey[0]!).as('key') as never).where(sql.ref(setup.people.primaryKey[0]!), '=', personKey as never).executeTakeFirst();
            const why: Why | null = person === undefined || row['person_table'] !== setup.peopleRef ? 'person-gone' : await dueOf(db, setup, row, { now, timezone });
            if (why === null) {
              const to = await remindOf(deps, { db, dialect, view, setup, clock: { now, timezone } }, row);
              if (to === null) continue;
              out.reminded = (out.reminded ?? 0) + 1;
              await auditHealth(deps.meta, { connectionId, table: setup.consents.id, personKey, app, action: 'health.reminded', changes: { to } }, now);
              continue;
            }
            await wipedForGood(db, () => db.transaction().execute(async (trx) => {
              if (row['person_table'] === setup.peopleRef) await dropAnswers(trx as unknown as Kysely<SourceDatabase>, setup, personKey);
              else await onSpecialRows(answers, () => trx.deleteFrom(answers.id as never).where(sql.ref(key), '=', row[key] as never).execute());
            }));
            await took(why, app, setup.consents, personKey);
          } catch (error) {
            deps.log?.warn({ err: { message: error instanceof Error ? error.message : 'error' }, app, connectionId }, 'health: one person’s answers could not be looked at; tried again within the hour');
          }
        }
        if (page.length < PAGE) break;
        after = page[page.length - 1]![key];
      }
    }
  }
  await dropLooseConsents(deps, installs);
  return out;
}

/**
 * A consent with no answers behind it (an add-on taken off, a table restored
 * by itself) reaches nothing, and still says that somebody gave some: gone,
 * on every database with an app that asks health questions.
 */
async function dropLooseConsents(deps: HealthSweepDeps, installs: AddOnInstalls): Promise<void> {
  const asking = await deps.meta.db.selectFrom('adminium_manifests').select(['manifestKey', 'connectionId']).where('kind', '=', 'app').where('status', 'in', ['installed', 'disabled']).execute();
  for (const { manifestKey, connectionId } of asking) {
    if (connectionId === null) continue;
    try {
      const view = await loadSnapshotView(deps.meta, connectionId);
      const found = await healthOf(deps.meta, installs, view, manifestKey);
      if (found.state === 'none' || (found.state === 'broken' && found.alone === undefined)) continue;
      const { db } = await deps.manager.data(connectionId);
      if (found.state === 'broken') await onSpecialRows(found.alone!, () => db.deleteFrom(found.alone!.id as never).execute());
      else await looseOf(db, found.setup);
    } catch (error) {
      deps.log?.warn({ err: { message: error instanceof Error ? error.name : 'error' }, app: manifestKey, connectionId }, 'health: consents with no answers could not be looked for; tried again within the hour');
    }
  }
}

async function looseOf(db: Kysely<SourceDatabase>, setup: HealthSetup): Promise<void> {
  const answersKey = setup.answers.primaryKey[0]!;
  const rows = (await onSpecialRows(setup.consents, () => db.selectFrom(setup.consents.id as never).select([sql.ref(setup.consents.primaryKey[0]!).as('key'), sql.ref(setup.word.consents.answer).as('answer')] as never).execute())) as Row[];
  if (rows.length === 0) return;
  const there = new Set(((await onSpecialRows(setup.answers, () => db.selectFrom(setup.answers.id as never).select(sql.ref(answersKey).as('key') as never).where(sql.ref('app'), '=', setup.app).execute())) as Row[]).map((row) => String(row['key'])));
  for (const row of rows) {
    if (there.has(String(row['answer']))) continue;
    await onSpecialRows(setup.consents, () => db.deleteFrom(setup.consents.id as never).where(sql.ref(setup.consents.primaryKey[0]!), '=', row['key'] as never).execute());
  }
}
