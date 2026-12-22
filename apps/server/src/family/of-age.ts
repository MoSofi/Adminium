// SPDX-License-Identifier: MIT
/**
 * A CHILD COMES OF AGE (`guardians.comesOfAge`).
 *
 * A guardian decides for a child, not for a grown person. So once a child is
 * of age on the business's own calendar, every link that reaches them is asked
 * about again: Adminium stamps the moment on the link, the app writes to them,
 * and their own yes from then on keeps it. With no yes in the days the app
 * gives, the link ends, and says that it ended for that. The two people keep
 * everything else: this moves a link and nothing it once let them do.
 *
 * Not asked about: a link the grown person said yes to themself, or that the
 * office checked, since the morning they came of age. A child whose birth date
 * nobody knows has no such morning.
 *
 * Once an hour, one job per connection. Each link is moved by one conditional
 * statement (still active, still unasked or still unanswered), so a yes given
 * in the same moment stands and a second run does nothing.
 */
import { guardianLinkTables, type Guardians } from '@adminium/manifest';
import { appTablesRepo, connectionTenantConfig, type EnqueueJobInput, type ManifestsRepo, type MetaDb } from '@adminium/meta';
import type { FastifyInstance } from 'fastify';
import type { Kysely } from 'kysely';
import { z } from 'zod';

import type { ConnectionManager, SourceDatabase } from '../connections/manager.js';
import { afterRecordWrite } from '../crud/after-record-write.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { readDay, readInstant } from '../crud/moments.js';
import { pkLabel } from '../crud/records.js';
import type { RecordWriteService, WriteContext } from '../crud/write-service.js';
import type { JobRegistry } from '../jobs/registry.js';
import { localDate } from '../payments/record.js';
import { agedBy, type AgedSpec } from '../public-api/minors.js';

export const OF_AGE_JOB_KIND = 'app.of-age';
export const OF_AGE_SCHEDULE_NAME = 'app-of-age';
export const OF_AGE_CRON = '20 * * * *';
/** Who moves such a link, in the audit log. */
const ACTOR = { kind: 'system' as const, id: null, label: 'Came of age' };
const DAY_MS = 86_400_000;
const PAGE = 200;

export interface OfAgeDeps {
  meta: MetaDb;
  manager: ConnectionManager;
  manifests: Pick<ManifestsRepo, 'findById'>;
  viewFor(connectionId: string): Promise<SnapshotView | null>;
  writes: RecordWriteService;
  app?: FastifyInstance | undefined;
  log?: { info(data: Record<string, unknown>, message: string): void; warn(data: Record<string, unknown>, message: string): void } | undefined;
  now?: (() => number) | undefined;
}

export interface OfAgeTally {
  asked: number;
  ended: number;
  failed: number;
}

/** One app's people and links on a connection, by its own tables' ids. */
interface Families {
  spec: Guardians;
  aged: AgedSpec;
  asks: NonNullable<Guardians['comesOfAge']>;
  people: ResolvedTable;
  links: ResolvedTable;
}

/** The day somebody is of age: the same day of the year, 1 March for one born on 29 February in a year without it. */
export function ofAgeOn(born: string, age: number): string {
  const year = String(Number(born.slice(0, 4)) + age).padStart(4, '0');
  const day = `${year}${born.slice(4)}`;
  const real = new Date(`${day}T00:00:00Z`);
  return !Number.isNaN(real.getTime()) && real.toISOString().slice(0, 10) === day ? day : `${year}-03-01`;
}

/** The apps of a connection whose links are asked about when a child comes of age. */
export async function familiesOf(deps: Pick<OfAgeDeps, 'meta' | 'manifests' | 'viewFor'>, connectionId: string): Promise<Families[]> {
  const records = (await appTablesRepo(deps.meta).forConnection(connectionId)).filter((one) => one.role === 'app' && one.state !== 'dropped' && one.manifestId !== null);
  const out: Families[] = [];
  let view: SnapshotView | null = null;
  for (const manifestId of new Set(records.map((one) => one.manifestId!))) {
    const document = (await deps.manifests.findById(manifestId))?.document as { publicAccess?: unknown[] } | undefined;
    for (const [, link] of guardianLinkTables((document?.publicAccess ?? []) as Parameters<typeof guardianLinkTables>[0])) {
      const { comesOfAge, minor } = link.guardians;
      if (comesOfAge === undefined || typeof minor !== 'object') continue;
      view ??= await deps.viewFor(connectionId);
      if (view === null) return [];
      const real = (ref: string): ResolvedTable | null => {
        const name = records.find((one) => one.manifestId === manifestId && one.ref === ref)?.tableName;
        const found = view!.model.tables.find((one) => one.name === name);
        return found === undefined ? null : view!.table(found.id);
      };
      const people = real(link.identity);
      const links = real(link.guardians.table);
      if (people === null || links === null || people.primaryKey.length !== 1 || links.primaryKey.length !== 1) continue;
      const setting = minor.setting === undefined ? null : real(minor.setting.table);
      out.push({ spec: link.guardians, asks: comesOfAge, people, links, aged: { born: minor.born, age: minor.age, ...(setting === null ? {} : { setting: { table: setting.id, column: minor.setting!.column } }) } });
    }
  }
  return out;
}

/** Every link of a connection whose child is of age, asked about or ended. */
export async function runOfAge(deps: OfAgeDeps, connectionId: string): Promise<OfAgeTally> {
  const tally: OfAgeTally = { asked: 0, ended: 0, failed: 0 };
  const families = await familiesOf(deps, connectionId);
  // A database Adminium only reads is never written, here neither.
  if (families.length === 0 || (await deps.manager.mustFind(connectionId)).readOnly) return tally;
  const { db, dialect } = await deps.manager.data(connectionId);
  const view = (await deps.viewFor(connectionId))!;
  const timezone = (await connectionTenantConfig(deps.meta, connectionId))?.timezone ?? 'UTC';
  const now = (deps.now ?? Date.now)();
  const today = localDate(now, timezone);
  const context: WriteContext = { origin: 'automation', hops: 0, actor: ACTOR, request: null };

  for (const { spec, asks, aged, people, links } of families) {
    const age = (await agedBy(aged, async (table, column) => (await db.selectFrom(table).select(db.dynamic.ref(column) as never).limit(1).executeTakeFirst() as Row | undefined)?.[column])) as AgedSpec;
    const key = links.primaryKey[0]!;
    const personKey = people.primaryKey[0]!;
    let after: unknown = null;
    for (;;) {
      let query = db.selectFrom(links.id).selectAll().where(db.dynamic.ref(spec.state.column), '=', spec.state.active as never);
      if (after !== null) query = query.where(db.dynamic.ref(key), '>', after as never);
      const page = (await query.orderBy(db.dynamic.ref(key)).limit(PAGE).execute()) as Row[];
      const births = await birthsOf(db, people, personKey, age.born, page.map((link) => link[spec.student]));
      for (const link of page) {
        const born = births.get(String(link[spec.student])) ?? null;
        if (born === null || (spec.ended !== undefined && readInstant(link[spec.ended]) !== null)) continue;
        const since = ofAgeOn(born, age.age);
        if (today < since) continue;
        const agreed = [spec.proofs.student, spec.proofs.office].map((column) => readInstant(link[column])).some((at) => at !== null && localDate(at.getTime(), timezone) >= since);
        if (agreed) continue;
        const asked = readInstant(link[asks.asked]);
        const over = asked !== null && now >= asked.getTime() + asks.days * DAY_MS;
        if (asked !== null && !over) continue;
        const moment = new Date(now).toISOString();
        const values: Row = asked === null ? { [asks.asked]: moment } : { [spec.state.column]: spec.state.ended, ...(spec.ended === undefined ? {} : { [spec.ended]: moment }), ...(spec.endedBy === undefined || asks.endedBy === undefined ? {} : { [spec.endedBy]: asks.endedBy }) };
        const pk = { [key]: link[key] };
        try {
          const done = await deps.writes.update({
            target: { connectionId, view, table: links, db, dialect, timezone },
            pk,
            values,
            before: link,
            context,
            skipIfNone: true,
            // As it was read: a yes given meanwhile, or another run's stamp, and nothing is moved.
            refine: (update) => {
              const same = (column: string) => (update = link[column] === null || link[column] === undefined ? update.where(db.dynamic.ref(column) as never, 'is', null as never) : update.where(db.dynamic.ref(column) as never, 'is not', null as never));
              update = update.where(db.dynamic.ref(spec.state.column) as never, '=', spec.state.active as never);
              same(asks.asked);
              if (link[spec.proofs.student] === null || link[spec.proofs.student] === undefined) same(spec.proofs.student);
              return update;
            },
            announce: async (moved) => {
              if (deps.app === undefined || moved.after === null) return;
              await afterRecordWrite(deps.app, {
                request: null,
                actor: ACTOR,
                meta: deps.meta,
                connectionId,
                table: links,
                action: 'update',
                entity: { connectionId, table: links.id, pk, label: pkLabel(links, pk) },
                before: moved.before,
                after: moved.after,
                origin: 'automation',
              });
            },
          });
          if (done.count > 0) tally[asked === null ? 'asked' : 'ended'] += 1;
        } catch (error) {
          tally.failed += 1;
          deps.log?.warn({ err: error, connectionId, table: links.id }, 'a guardian link of somebody of age could not be moved');
        }
      }
      if (page.length < PAGE) break;
      after = page[page.length - 1]![key];
    }
  }
  if (tally.asked + tally.ended > 0) deps.log?.info({ connectionId, ...tally }, 'guardian links of people who came of age');
  return tally;
}

/** The birth dates of these people, by their key. */
async function birthsOf(db: Kysely<SourceDatabase>, people: ResolvedTable, key: string, born: string, keys: readonly unknown[]): Promise<Map<string, string | null>> {
  const wanted = [...new Set(keys.filter((one) => one !== null && one !== undefined))];
  if (wanted.length === 0) return new Map();
  const rows = (await db
    .selectFrom(people.id)
    .select([db.dynamic.ref(key), db.dynamic.ref(born)] as never)
    .where(db.dynamic.ref(key), 'in', wanted as never)
    .execute()) as Row[];
  return new Map(rows.map((row) => [String(row[key]), readDay(row[born])]));
}

const payloadSchema = z.object({ connectionId: z.string().min(1).max(64) }).strict();

export function registerOfAgeHandler(registry: JobRegistry, deps: OfAgeDeps): void {
  registry.registerJobHandler(OF_AGE_JOB_KIND, payloadSchema, async (payload) => ({ ...(await runOfAge(deps, payload.connectionId)) }), { internal: true });
}

/** The hour's look: a job for each connection with an app that asks. */
export async function enqueueOfAge(deps: OfAgeDeps, enqueue: (input: EnqueueJobInput) => Promise<unknown>): Promise<number> {
  let queued = 0;
  for (const connection of await deps.manager.connections.list()) {
    if (connection.disabled || connection.readOnly || (await familiesOf(deps, connection.id).catch(() => [])).length === 0) continue;
    await enqueue({ kind: OF_AGE_JOB_KIND, payload: { connectionId: connection.id }, dedupeKey: `${OF_AGE_JOB_KIND}:${connection.id}`, maxAttempts: 1 });
    queued += 1;
  }
  return queued;
}
