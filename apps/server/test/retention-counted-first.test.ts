// SPDX-License-Identifier: MIT
/**
 * A class kept "while" something holds its people deletes for good, by what
 * other tables say: so whatever should have gone before is counted and said
 * first, after a file was read in or a script ended everybody's membership on
 * a day long past. On every engine, through a real install: none of that goes
 * for a week, the page, the log and a notice say from when, what is put right
 * in it stays, and whoever left thirty days ago goes the same night.
 */
import { WORD_FLOORS } from '@adminium/manifest';
import { auditRepo, filesRepo, importsRepo, manifestsRepo, recordPeriodsRepo } from '@adminium/meta';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { addOnCredentialCryptoFromSecret } from '../src/add-ons/credential-crypto.js';
import { sweepRecordClasses } from '../src/retention/record-classes.js';
import { TEST_SECRET } from './helpers.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

// The release that reads these words, whatever this checkout's own number still says.
vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: '0.4.9' }));

const DAY = 86_400_000;
const MARKER = 'never pays on time';
const id = { ref: 'id', type: 'int', role: 'pk' };
const text = (ref: string, more: Record<string, unknown> = {}) => ({ ref, type: 'text', maxLength: 80, nullable: true, ...more });
const at = (ref: string) => ({ ref, type: 'timestamptz', nullable: true });
const fk = (ref: string, references: string, nullable = false) => ({ ref, type: 'fk', references, nullable });

const app = (): Record<string, unknown> => ({
  kind: 'app',
  manifestVersion: 1,
  key: 'studio',
  name: 'Studio',
  version: '1.0.0',
  publisher: { id: 'local', name: 'Made here' },
  license: 'MIT',
  description: { key: 'd', fallback: 'Studio.' },
  categories: ['operations'],
  compatibility: { minAdminiumVersion: WORD_FLOORS['recordClasses.while'] },
  requiredSchema: {
    prefixed: true,
    tables: [
      { ref: 'people', keyField: 'name', columns: [id, text('name')] },
      { ref: 'passes', columns: [id, fk('person_id', 'people'), { ref: 'state', type: 'enum', enum: ['active', 'ended'], default: 'active' }, at('ended_at')] },
      { ref: 'orders', columns: [id, at('paid_at')] },
      { ref: 'packs', columns: [id, fk('order_id', 'orders'), fk('person_id', 'people'), { ref: 'valid_days', type: 'int' }] },
      // Two texts: the audit log never holds the one marked personal, and holds the other until the row goes.
      { ref: 'notes', removal: { history: true }, columns: [id, at('made_at'), fk('person_id', 'people', true), text('body', { rules: { personal: true } }), text('subject')] },
    ],
  },
  recordClasses: [
    {
      key: 'notes',
      label: { 'en-US': 'Notes' },
      tables: ['notes'],
      person: { notes: 'person_id' },
      keep: {
        n: 30,
        unit: 'days',
        from: ['made_at'],
        while: [
          { table: 'passes', person: 'person_id', open: { column: 'state', in: ['active'] }, ended: 'ended_at' },
          { table: 'packs', person: 'person_id', until: { via: 'order_id', from: 'paid_at', days: 'valid_days' } },
        ],
      },
      then: 'delete',
    },
  ],
  roles: [{ key: 'clerk', name: 'Clerk', permissions: ['table:@people:read', 'page:@studio-people:view'] }],
  pages: [{ ref: 'studio-people', template: 'page-crud', title: { key: 't', fallback: 'People' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'people' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
});

describe.each(LEGS)('a class that deletes by what other tables say — %s', (dialect, reachable) => {
  let s: WholeServer;
  const NOW = Date.now();
  const iso = (days: number) => new Date(NOW + days * DAY).toISOString();
  const dayOn = (days: number) => iso(days).slice(0, 10);
  const nobody = { users: new Set<string>(), rows: new Set<string>(), subjects: new Set<string>() };
  const quoted = (ref: string) => (dialect === 'postgres' ? `"${s.t(ref).split('.')[0]!}"."${s.t(ref).split('.').pop()!}"` : s.t(ref).split('.').pop()!);
  const add = async (ref: string, values: Record<string, unknown>): Promise<number> => {
    const res = await s.make('owner', ref, values);
    expect(said(res), res.body).toBe('ok');
    return Number((res.json() as { data: { id: unknown } }).data.id);
  };
  const crypto = addOnCredentialCryptoFromSecret(TEST_SECRET);
  const night = async (days: number) => (await sweepRecordClasses({ meta: s.meta, crypto, manager: s.manager }, NOW + days * DAY, nobody))[`${s.connectionId}/studio/notes`]!;
  const left = async () => Number((await s.rows(`SELECT count(*) AS n FROM ${quoted('notes')}`))[0]!['n']);
  /** People with an old note each, whose pass ended long ago as far as anybody can tell, or on a day. */
  const gone = async (count: number, ended = -300): Promise<number[]> => {
    const people: number[] = [];
    for (let i = 0; i < count; i += 1) {
      const id = await add('people', { name: `P${String(i)}` });
      await add('passes', { person_id: id, state: 'ended', ended_at: iso(ended) });
      await add('notes', { person_id: id, made_at: iso(-400), body: MARKER, subject: MARKER });
      people.push(id);
    }
    return people;
  };
  const counted = async () => (await auditRepo(s.meta).list({ action: 'privacy.records.counted', limit: 50 })).map((line) => (line.changes as { after: unknown }).after);
  const notices = async () => s.meta.db.selectFrom('adminium_notifications').select(['title', 'body', 'actionUrl']).where('kind', '=', 'privacy.records-counted').execute();
  const shown = async () => {
    const page = await s.send('owner', 'GET', '/api/v1/privacy/records/classes');
    expect(page.statusCode, page.body).toBe(200);
    return (page.json() as { data: { apps: { classes: { firstDue: unknown; waits: unknown }[] }[] } }).data.apps[0]!.classes[0]!;
  };

  beforeEach(async () => {
    if (reachable) s = await wholeServer(dialect, app(), {});
  }, 180_000);
  afterEach(async () => {
    if (reachable) await s.close();
  });

  it.skipIf(!reachable)('counts on its first night, says from when, and a week on takes only who has still left', async () => {
    const people = await gone(12);
    expect(await night(0)).toEqual({ action: 'delete', count: 0, failed: false });
    expect(await left()).toBe(12);
    const line = { app: 'studio', class: 'notes', then: 'delete', rows: 12, from: dayOn(7), why: 'new', tables: { [quoted('notes').replaceAll('"', '').split('.').pop()!]: 12 } };
    expect(await counted()).toEqual([line]);
    expect(await shown()).toMatchObject({ firstDue: dayOn(7), waits: { from: dayOn(7), rows: 12, why: 'new' } });
    const [notice, ...more] = await notices();
    expect(more).toEqual([]);
    expect(notice!.title).toContain('Notes');
    expect(notice!.body).toContain('12 rows');
    expect(notice!.actionUrl).toBe('/studio/privacy/records');
    expect(JSON.stringify([notice, await counted()])).not.toContain(MARKER);
    // Said once, not every night; and an update that leaves the class as it is starts nothing over.
    for (const day of [1, 3, 6]) expect(await night(day)).toMatchObject({ count: 0 });
    await s.meta.db.updateTable('adminium_manifests').set({ version: '1.0.1', updatedAt: Date.now() }).where('manifestKey', '=', 'studio').execute();
    expect([await left(), (await counted()).length, (await notices()).length]).toEqual([12, 1, 1]);
    // The memberships come in on Thursday.
    for (const person of people.slice(0, 9)) await add('passes', { person_id: person, state: 'active' });
    expect(await night(7)).toMatchObject({ count: 3 });
    expect(await left()).toBe(9);
  });

  it.skipIf(!reachable)('takes nothing of people whose memberships never came in, however long', async () => {
    for (let i = 0; i < 12; i += 1) await add('notes', { person_id: await add('people', { name: 'Moved in' }), made_at: iso(-400), body: MARKER, subject: MARKER });
    for (const day of [0, 8, 60, 900]) expect(await night(day)).toMatchObject({ count: 0, failed: false });
    expect(await left()).toBe(12);
  });

  it.skipIf(!reachable)('counts again after a file was read in, or another period was set, and not after a file elsewhere', async () => {
    await night(-8);
    const read = async (ref: string) => {
      const imports = importsRepo(s.meta);
      const owner = await s.meta.db.selectFrom('adminium_users').select('id').executeTakeFirstOrThrow();
      const file = await filesRepo(s.meta).create({ filename: 'in.csv', mime: 'text/csv', sizeBytes: 1, sha256: 'f'.repeat(64), kind: 'stranger', uploadedBy: null });
      const made = await imports.create({ connectionId: s.connectionId, tableName: s.t(ref), requestedBy: owner.id, fileId: file.id, mapping: { columns: [] }, options: {} });
      await s.meta.db.updateTable('adminium_imports').set({ status: 'succeeded', startedAt: NOW, finishedAt: NOW }).where('id', '=', made.id).execute();
    };
    await gone(2);
    await read('notes');
    expect(await night(0)).toMatchObject({ count: 0 });
    expect(await counted()).toContainEqual(expect.objectContaining({ class: 'notes', rows: 2, from: dayOn(7), why: 'import' }));
    expect(await night(7)).toMatchObject({ count: 2 });
    // An order's day is where a pack's end comes from.
    await gone(1);
    await s.meta.db.updateTable('adminium_imports').set({ tableName: s.t('orders'), startedAt: NOW + 8 * DAY, finishedAt: NOW + 8 * DAY }).execute();
    expect(await night(9)).toMatchObject({ count: 0 });
    expect(await night(16)).toMatchObject({ count: 1 });
    await gone(1);
    await s.meta.db.updateTable('adminium_imports').set({ tableName: 'somewhere_else', startedAt: NOW + 17 * DAY, finishedAt: NOW + 17 * DAY }).execute();
    expect(await night(18)).toMatchObject({ count: 0 });
    expect((await counted()).filter((line) => (line as { why: string }).why === 'many')).toHaveLength(1);
    expect(await night(25)).toMatchObject({ count: 1 });
    // A shorter period would take more: said first.
    await gone(1);
    await recordPeriodsRepo(s.meta).set({ connectionId: s.connectionId, appKey: 'studio', classKey: 'notes', n: 8, unit: 'days', reason: 'Sooner', changedBy: 'usr_owner', changedAt: Date.now() });
    expect(await night(26)).toMatchObject({ count: 0 });
    expect(await night(33)).toMatchObject({ count: 1 });
    expect(await manifestsRepo(s.meta, crypto).list('app')).toHaveLength(1);
  });

  it.skipIf(!reachable)('takes who left thirty days ago the same night, and lets everybody a slip ended wait, while the others go on', async () => {
    await night(-8);
    // A few leave as people do: nothing to say.
    await gone(3, -31);
    expect(await night(0)).toMatchObject({ count: 3 });
    expect(await notices()).toEqual([]);
    // Everybody's ended by a slip, on a day long past.
    await gone(12);
    expect(await night(1)).toMatchObject({ count: 0 });
    expect(await counted()).toContainEqual(expect.objectContaining({ class: 'notes', rows: 12, from: dayOn(8), why: 'many' }));
    expect(await notices()).toHaveLength(1);
    await gone(2, -29);
    expect(await night(2)).toMatchObject({ count: 2 });
    // Another slip while the first waits: it moves nothing, and goes with nothing.
    await gone(10);
    for (const day of [3, 7]) expect(await night(day)).toMatchObject({ count: 0 });
    expect(await notices()).toHaveLength(1);
    expect(await night(8)).toMatchObject({ count: 12 });
    expect(await left()).toBe(10);
    expect(await counted()).toContainEqual(expect.objectContaining({ class: 'notes', rows: 10, from: dayOn(15), why: 'many' }));
    expect(await notices()).toHaveLength(2);
    expect(await night(14)).toMatchObject({ count: 0 });
    expect(await night(15)).toMatchObject({ count: 10 });
  });
});
