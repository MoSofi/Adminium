// SPDX-License-Identifier: AGPL-3.0-only
/**
 * RECORDS RUNNING OUT, TOLD AS A NUMBER (`table.expiryNotice`), on SQLite,
 * Postgres and MySQL source databases, then on each meta store.
 *
 * The company is the leave door's, with a read-logged table of confidential
 * documents only HR reads by name: Hana is HR. On the install's morning the job
 * counts the documents whose date falls within 60 days, writes that count to
 * the read log as Adminium, and only then tells Hana the count and the first
 * date: no document, title, kind or person. Run again it tells nothing more;
 * with nothing running out it reads and writes nothing; with a log that
 * cannot be written it tells nobody. Days are counted on the install's clock,
 * which is the server's: run this file once with `TZ=Pacific/Kiritimati`.
 */
import { connectionTenantConfig, jobsRepo, readLogRepo, type MetaDb } from '@adminium/meta';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import type { LiveOutbox, OutboxProducers } from '../src/outbox/producers.js';
import { expiringVars, valueForms } from '../src/outbox/sender.js';
import { expiryCountKey, READ_LOG_SYSTEM_ACTOR, RECORDS_EXPIRING_JOB, RECORDS_EXPIRING_SCHEDULE, recordsExpiringJob, runRecordsExpiring, type RecordsExpiringDeps } from '../src/privacy/records-expiring.js';
import { factsViewFor } from '../src/routes/pages/column-facts.js';
import { LEAVE_NOW, leavePeopleDoorManifest, leaveWorld, PERSON, type LeaveWorld } from './leave-world.helpers.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';
import { LEGS, type Dialect } from './whole-server.helpers.js';

type Doc = Record<string, unknown>;
const KIND = 'records-expiring';
const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

/** The leave company with its confidential documents, their expiry told to HR, and the outbox to tell it through. */
function expiringManifest(): Doc {
  const doc = leavePeopleDoorManifest();
  const required = doc['requiredSchema'] as { tables: Doc[] };
  required.tables = required.tables.map((table) => {
    if (table['ref'] !== 'outbox_messages') return table;
    const columns = (table['columns'] as Doc[]).map((column) => (column['ref'] === 'kind' ? { ...column, enum: [...(column['enum'] as string[]), KIND] } : column));
    return { ...table, columns: [...columns, { ref: 'repeat_key', type: 'text', maxLength: 64, nullable: true }, { ref: 'kept', type: 'text', maxLength: 1000, nullable: true }] };
  });
  required.tables.push({
    ref: 'confidential_documents',
    access: 'named',
    readLog: { subject: 'employee_id' },
    expiryNotice: { column: 'expires_on', days: 60 },
    columns: [
      { ref: 'id', type: 'int', role: 'pk' },
      { ref: 'employee_id', type: 'fk', references: 'employees' },
      { ref: 'title', type: 'text', maxLength: 200 },
      { ref: 'kind', type: 'enum', enum: ['right-to-work', 'medical-letter'] },
      { ref: 'expires_on', type: 'date', nullable: true },
    ],
  });
  const outbox = doc['outbox'] as { columns: Doc; kinds: Doc; classes: Doc };
  outbox.columns = { ...outbox.columns, repeatKey: 'repeat_key', was: 'kept' };
  outbox.kinds[KIND] = `people-${KIND}`;
  outbox.classes[KIND] = 'service';
  (doc['emailTemplates'] as Doc[]).push({ key: `people-${KIND}`, name: KIND, locales: { 'en-US': { subject: 'Records running out', blocks: [{ block: 'email.text', data: { text: '{{expiring.count}} run out, the first on {{expiring.first}}.' } }] } } });
  doc['roles'] = (doc['roles'] as { key: string; permissions: string[] }[]).map((role) => (role.key === 'hr' ? { ...role, permissions: [...role.permissions, 'table:@confidential_documents:read'] } : role));
  return doc;
}

const hourIn = (at: number, zone: string): number => Number(new Intl.DateTimeFormat('en-GB', { timeZone: zone, hour: '2-digit', hourCycle: 'h23' }).format(new Date(at))) % 24;
const dayIn = (at: number, zone: string): string => new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: zone }).format(new Date(at));
const plus = (day: string, days: number): string => new Date(Date.parse(`${day}T00:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);

/** The first moment at or after `from` when the zone's clock reads 06:10. */
function sixAfter(from: number, zone: string): number {
  const start = Math.floor(from / HOUR_MS) * HOUR_MS + 10 * 60_000;
  for (let at = start; at < start + 48 * HOUR_MS; at += HOUR_MS) if (at >= from && hourIn(at, zone) === 6) return at;
  throw new Error(`no 06:10 in ${zone}`);
}

interface Kit {
  w: LeaveWorld;
  zone: string;
  setNow(at: number): void;
  run(at: number): Promise<void>;
  messages(): Promise<Doc[]>;
  logged(): ReturnType<ReturnType<typeof readLogRepo>['list']>;
  file(rows: [id: number, person: number, title: string, kind: string, expires: string | null][]): Promise<void>;
  clear(): Promise<void>;
}

async function kit(dialect: Dialect, meta?: MetaDb): Promise<Kit> {
  let now = LEAVE_NOW;
  const w = await leaveWorld(dialect, expiringManifest(), undefined, meta, [], () => now);
  for (const [id, who] of [[PERSON.max, 'max'], [PERSON.ann, 'ann'], [PERSON.bob, 'bob'], [PERSON.hana, 'hana']] as const) await w.rows(`UPDATE ${w.real('employees')} SET work_email = '${who}@foundry.test' WHERE id = ${String(id)}`);
  const zone = (await connectionTenantConfig(w.meta, w.connectionId))?.timezone ?? 'UTC';
  return {
    w,
    zone,
    setNow: (at) => {
      now = at;
    },
    run: async (at) => {
      now = at;
      await jobsRepo(w.meta).enqueue(recordsExpiringJob(w.connectionId, at));
      // The sender is left out: the message stays as the job wrote it.
      await w.jobs({ except: ['app-outbox-send'] });
      const failed = await w.meta.db.selectFrom('adminium_jobs').select(['status', 'lastError']).where('kind', '=', RECORDS_EXPIRING_JOB).where('status', '!=', 'succeeded').execute();
      expect(failed).toEqual([]);
    },
    messages: async () => w.rows(`SELECT kind, employee_id, status, to_address, kept, notice_id, expiry_id, error FROM ${w.real('outbox_messages')} WHERE kind = '${KIND}' ORDER BY id`),
    logged: () => readLogRepo(w.meta).list({ connectionId: w.connectionId, door: 'count' }),
    file: async (rows) => {
      if (rows.length === 0) return;
      const values = rows.map(([id, person, title, kind, expires]) => `(${String(id)}, ${String(person)}, '${title}', '${kind}', ${expires === null ? 'NULL' : `'${expires}'`})`);
      await w.rows(`INSERT INTO ${w.real('confidential_documents')} (id, employee_id, title, kind, expires_on) VALUES ${values.join(', ')}`);
    },
    clear: async () => {
      await w.rows(`DELETE FROM ${w.real('outbox_messages')}`);
      await w.rows(`DELETE FROM ${w.real('confidential_documents')}`);
      await w.meta.db.deleteFrom('adminium_read_log').where('door', '=', 'count').execute();
    },
  };
}

const kept = (row: Doc): unknown => JSON.parse(String(row['kept']));

describe('what an expiry notice\'s template reads', () => {
  const box = { definition: { columns: { kind: 'kind', was: 'kept' } } } as unknown as LiveOutbox;
  const forms = valueForms({ locale: 'en_GB', zone: 'UTC', currency: null, now: Date.UTC(2027, 0, 12, 9) });
  const read = (value: unknown) => expiringVars(box, forms, { kind: KIND, kept: value });

  it('is the count and the first date, in the reader\'s language, and which of one or more it is', () => {
    expect(read(JSON.stringify({ count: 1, first: '2027-01-22' }))).toEqual({
      'expiring.count': '1',
      'expiring.first': new Intl.DateTimeFormat('en-GB', { dateStyle: 'full', timeZone: 'UTC' }).format(new Date('2027-01-22T12:00:00Z')),
      'expiring.first.day_month': '22 January',
      'expiring.first.days_since': '-10',
      'expiring.one': '1',
      'expiring.many': '',
    });
    expect(read(JSON.stringify({ count: 1200, first: '2027-02-01' }))).toMatchObject({ 'expiring.count': '1,200', 'expiring.one': '', 'expiring.many': '1' });
  });

  it('is every name, empty, when the figures cannot be read: the message then fails rather than guess', () => {
    const empty = { 'expiring.count': '', 'expiring.first': '', 'expiring.one': '', 'expiring.many': '' };
    for (const value of ['not json', null, JSON.stringify({ count: 0, first: '2027-01-22' }), JSON.stringify({ count: 2 }), JSON.stringify({ count: 2, first: 'soon' })]) expect(read(value)).toEqual(empty);
  });
});

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`records running out [${dialect}]`, () => {
    let k: Kit;
    let six: number;
    let today: string;

    beforeAll(async () => {
      k = await kit(dialect);
      six = sixAfter(LEAVE_NOW, k.zone);
      today = dayIn(six, k.zone);
    }, 180_000);
    afterAll(async () => {
      await k?.w.close();
    });
    beforeEach(async () => {
      await k.clear();
    });

    it('is on the schedule, every hour', () => {
      expect(k.w.scheduler.names()).toContain(RECORDS_EXPIRING_SCHEDULE);
    });

    it('counts the rows within the days on the install\'s calendar, logs the count first, and tells HR the number and the first date alone', async () => {
      await k.file([
        [1, PERSON.ann, 'Passport of Ann', 'right-to-work', plus(today, 10)],
        [2, PERSON.bob, 'Letter for Bob', 'medical-letter', plus(today, 60)],
        [3, PERSON.max, 'Visa of Max', 'right-to-work', plus(today, 61)],
        [4, PERSON.bob, 'Old letter', 'medical-letter', plus(today, -1)],
        [5, PERSON.ann, 'No date', 'medical-letter', null],
        [6, PERSON.max, 'Due today', 'right-to-work', today],
      ]);
      await k.run(six);

      // One entry, as Adminium: what was counted and how many, and nobody's record.
      expect((await k.logged()).map(({ actorId, actorLabel, tableRef, rowKey, subjectKey, door }) => ({ actorId, actorLabel, tableRef, rowKey, subjectKey, door }))).toEqual([
        { actorId: READ_LOG_SYSTEM_ACTOR, actorLabel: 'Adminium', tableRef: k.w.t('confidential_documents'), rowKey: expiryCountKey(3), subjectKey: null, door: 'count' },
      ]);
      expect(expiryCountKey(3)).toBe('expiry-notice:3');

      // Hana alone holds the named read: one message, about her own row, with the count and the first date and nothing else.
      const sent = await k.messages();
      expect(sent).toHaveLength(1);
      expect(sent[0]).toMatchObject({ kind: KIND, status: 'queued', to_address: 'hana@foundry.test', notice_id: null, expiry_id: null });
      expect(String(sent[0]!['employee_id'])).toBe(String(PERSON.hana));
      expect(kept(sent[0]!)).toEqual({ count: 3, first: today });
      const text = JSON.stringify(sent);
      for (const word of ['Passport', 'Letter', 'Visa', 'right-to-work', 'medical-letter', 'ann@', 'bob@', 'max@']) expect(text).not.toContain(word);
    });

    it('tells nothing more when run again the same morning, an hour later, or on a clock put back', async () => {
      await k.file([[1, PERSON.ann, 'Passport', 'right-to-work', plus(today, 5)]]);
      await k.run(six);
      await k.run(six);
      await k.run(six - DAY_MS);
      await k.run(six + HOUR_MS);
      expect(await k.messages()).toHaveLength(1);
      expect(await k.logged()).toHaveLength(1);
    });

    it('tells the same news once on later mornings, and new news again', async () => {
      await k.file([[1, PERSON.ann, 'Passport', 'right-to-work', plus(today, 20)]]);
      await k.run(six);
      await k.run(six + DAY_MS);
      expect(await k.messages()).toHaveLength(1);
      expect(await k.logged()).toHaveLength(1);
      await k.file([[2, PERSON.bob, 'Visa', 'right-to-work', plus(today, 40)]]);
      await k.run(six + 2 * DAY_MS);
      const sent = await k.messages();
      expect(sent.map(kept)).toEqual([
        { count: 1, first: plus(today, 20) },
        { count: 2, first: plus(today, 20) },
      ]);
      expect((await k.logged()).map((entry) => entry.rowKey).sort()).toEqual([expiryCountKey(1), expiryCountKey(2)]);
    });

    it('reads and writes nothing when nothing runs out, or before the morning', async () => {
      await k.file([[1, PERSON.ann, 'Passport', 'right-to-work', plus(today, 90)]]);
      await k.run(six);
      await k.file([[2, PERSON.bob, 'Visa', 'right-to-work', plus(today, 3)]]);
      await k.run(six + HOUR_MS);
      await k.run(six - HOUR_MS);
      expect(await k.messages()).toEqual([]);
      expect(await k.logged()).toEqual([]);
    });

    it('tells nobody when the read log cannot be written', async () => {
      await k.file([[1, PERSON.ann, 'Passport', 'right-to-work', plus(today, 5)]]);
      k.setNow(six);
      const warned: string[] = [];
      const deps: RecordsExpiringDeps = {
        meta: k.w.meta,
        viewFor: (connectionId) => factsViewFor(k.w.meta, connectionId),
        data: (connectionId) => k.w.manager.data(connectionId) as never,
        connectionIds: async () => [k.w.connectionId],
        outbox: (k.w.app as unknown as { outbox: OutboxProducers }).outbox,
        clock: () => six,
        readLog: () => Promise.reject(new Error('the log store is down')),
        log: { warn: (_fields, message) => void warned.push(message) },
      };
      expect(await runRecordsExpiring(deps, k.w.connectionId)).toEqual({ tables: 1, counted: 0, told: 0, failed: 1 });
      expect(warned).toHaveLength(1);
      expect(await k.messages()).toEqual([]);
      expect(await k.logged()).toEqual([]);
      // Once the log can be written, the same morning tells it.
      await k.run(six);
      expect(await k.messages()).toHaveLength(1);
    });
  });
}

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`records running out, meta on ${engine.name}`, () => {
    let handle: MetaHandle;
    let k: Kit;

    beforeAll(async () => {
      handle = await engine.make();
      k = await kit('sqlite', handle.meta);
    }, 180_000);
    afterAll(async () => {
      await k?.w.close();
      await handle?.destroy();
    });

    it('reads the holders from the store, writes the count to its read log, and tells HR once', async () => {
      const six = sixAfter(LEAVE_NOW, k.zone);
      const today = dayIn(six, k.zone);
      await k.file([
        [1, PERSON.ann, 'Passport', 'right-to-work', plus(today, 30)],
        [2, PERSON.bob, 'Visa', 'right-to-work', plus(today, 7)],
      ]);
      await k.run(six);
      await k.run(six);
      expect((await k.logged()).map(({ actorId, rowKey, subjectKey, door }) => ({ actorId, rowKey, subjectKey, door }))).toEqual([{ actorId: READ_LOG_SYSTEM_ACTOR, rowKey: expiryCountKey(2), subjectKey: null, door: 'count' }]);
      const sent = await k.messages();
      expect(sent.map((row) => [String(row['employee_id']), kept(row)])).toEqual([[String(PERSON.hana), { count: 2, first: plus(today, 7) }]]);
    });
  });
}
