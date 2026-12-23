// SPDX-License-Identifier: MIT
/**
 * Notes about people, kept while a membership, a pack or a class holds them
 * and thirty days after: judged on the business's calendar, on every engine,
 * through a real install and the nightly pass. What goes leaves its words
 * nowhere, and whatever cannot be read deletes nothing.
 */
import { WORD_FLOORS } from '@adminium/manifest';
import { auditRepo, holdsRepo, recordPeriodsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { addOnCredentialCryptoFromSecret } from '../src/add-ons/credential-crypto.js';
import { sweepRecordClasses } from '../src/retention/record-classes.js';
import { TEST_SECRET } from './helpers.js';
import { weekIsOver } from './record-classes.helpers.js';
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

describe.each(LEGS)('notes kept while something holds their person — %s', (dialect, reachable) => {
  let s: WholeServer;
  const NOW = Date.now();
  const iso = (days: number) => new Date(NOW + days * DAY).toISOString();
  const nobody = { users: new Set<string>(), rows: new Set<string>(), subjects: new Set<string>() };
  const add = async (ref: string, values: Record<string, unknown>): Promise<number> => {
    const res = await s.make('owner', ref, values);
    expect(said(res), res.body).toBe('ok');
    return Number((res.json() as { data: { id: unknown } }).data.id);
  };
  const quoted = (ref: string) => (dialect === 'postgres' ? `"${s.t(ref).split('.')[0]!}"."${s.t(ref).split('.').pop()!}"` : s.t(ref).split('.').pop()!);
  const notes = async () => (await s.rows(`SELECT id FROM ${quoted('notes')} ORDER BY id`)).map((row) => Number(row['id']));
  const once = async (days: number, held: typeof nobody) => (await sweepRecordClasses({ meta: s.meta, crypto: addOnCredentialCryptoFromSecret(TEST_SECRET), manager: s.manager }, NOW + days * DAY, held))[`${s.connectionId}/studio/notes`]!;
  /** The night rows go: they were said, and their week is over. */
  const sweep = async (days = 0, held = nobody) => {
    const first = await once(days, held);
    await weekIsOver(s.meta, NOW + days * DAY);
    const then = await once(days, held);
    return { ...then, count: first.count + then.count, failed: first.failed || then.failed };
  };
  const note = (person: number | null, days = -400) => add('notes', { person_id: person, made_at: iso(days), body: MARKER, subject: MARKER });
  const person = (name: string) => add('people', { name });
  /** Somebody whose pass ended long ago. */
  const left = async (name: string) => {
    const id = await person(name);
    await add('passes', { person_id: id, state: 'ended', ended_at: iso(-900) });
    return id;
  };

  beforeAll(async () => {
    if (!reachable) return;
    s = await wholeServer(dialect, app(), {});
    // Its first night was a week ago and more: from here it deletes (retention-counted-first.test.ts has that week).
    expect(await sweep(-8)).toEqual({ action: 'delete', count: 0, failed: false });
  }, 180_000);
  afterAll(async () => {
    await s?.close();
  });

  it.skipIf(!reachable)('go thirty days after the last of it ended, and not while anything holds', async () => {
    const [member, gone, back, packed] = [await person('Member'), await person('Left'), await person('Back'), await person('Packed')];
    await add('passes', { person_id: member, state: 'active' });
    await add('passes', { person_id: gone, state: 'ended', ended_at: iso(-10) });
    // Left long ago and came back; and one whose pass ended long ago and whose pack runs five days more.
    await add('passes', { person_id: back, state: 'ended', ended_at: iso(-300) });
    await add('passes', { person_id: back, state: 'active' });
    await add('passes', { person_id: packed, state: 'ended', ended_at: iso(-300) });
    await add('packs', { order_id: await add('orders', { paid_at: iso(-55) }), person_id: packed, valid_days: 60 });
    const [ofMember, ofLeft, ofBack, ofPacked] = [await note(member), await note(gone), await note(back), await note(packed)];

    expect(await sweep(0)).toEqual({ action: 'delete', count: 0, failed: false });
    expect(await sweep(19)).toMatchObject({ count: 0 });
    // Ten days ago, and thirty: gone the night after.
    expect(await sweep(22)).toMatchObject({ count: 1 });
    expect(await notes()).toEqual([ofMember, ofBack, ofPacked]);
    expect(await sweep(33)).toMatchObject({ count: 0 });
    expect(await sweep(38)).toMatchObject({ count: 1 });
    expect(await notes()).toEqual([ofMember, ofBack]);
    expect(ofLeft).toBeGreaterThan(0);
    // Years on, a member is a member.
    expect(await sweep(2000)).toMatchObject({ count: 0 });
  });

  it.skipIf(!reachable)('stay where nobody can say that somebody left: nothing ever held them, or it ended on no day', async () => {
    const [asked, undated, both, loose] = [await person('Asked once'), await person('No day'), await person('One day of two'), await note(null)];
    await add('passes', { person_id: undated, state: 'ended' });
    // One ended long ago, and another nobody knows when: it may have been yesterday.
    await add('passes', { person_id: both, state: 'ended', ended_at: iso(-900) });
    await add('passes', { person_id: both, state: 'ended' });
    const kept = [await note(asked), await note(undated), await note(both), loose];
    expect(await sweep()).toMatchObject({ count: 0 });
    expect(await sweep(3000)).toMatchObject({ count: 0 });
    for (const one of kept) expect(await notes()).toContain(one);
    // Never younger than the period, though the person left years ago.
    const gone = await person('Gone');
    await add('passes', { person_id: gone, state: 'ended', ended_at: iso(-900) });
    const [late, old] = [await note(gone, -3), await note(gone, -31.5)];
    expect(await sweep()).toMatchObject({ count: 1 });
    expect(await notes()).toContain(late);
    expect(await notes()).not.toContain(old);
  });

  it.skipIf(!reachable)('leave their words nowhere: no removed copy, no value in the log, and one line with how many', async () => {
    const gone = await left('Wordless');
    const key = await note(gone, -100);
    const edited = await s.send('owner', 'PATCH', `/api/v1/data/${s.connectionId}/${encodeURIComponent(s.t('notes'))}/${String(key)}`, { values: { subject: `${MARKER}, twice` } });
    expect(edited.statusCode, edited.body).toBe(200);
    const table = s.t('notes').split('.').pop()!;
    const entries = async () => (await s.meta.db.selectFrom('adminium_audit_log').selectAll().where('entityId', '=', String(key)).execute()).filter((row) => String(row.entityTable).endsWith(table));
    expect(JSON.stringify(await entries())).toContain(MARKER);
    expect(await sweep()).toMatchObject({ count: 1 });
    const after = await entries();
    // Who changed which row, and when: still there.
    expect(after.length).toBeGreaterThanOrEqual(2);
    expect(JSON.stringify(after)).not.toContain(MARKER);
    expect((await s.meta.db.selectFrom('adminium_removed_rows').selectAll().where('entityId', '=', String(key)).execute()).filter((row) => row.entityTable.endsWith(table))).toEqual([]);
    const [line] = await auditRepo(s.meta).list({ action: 'privacy.records.swept', limit: 1 });
    expect(line).toMatchObject({ actorKind: 'system', changes: { after: { app: 'studio', class: 'notes', then: 'delete', rows: 1 } } });
    expect(JSON.stringify(line)).not.toContain(MARKER);
    // A pass that took nothing leaves no line.
    const lines = (await auditRepo(s.meta).list({ action: 'privacy.records.swept', limit: 50 })).length;
    await sweep();
    expect(await auditRepo(s.meta).list({ action: 'privacy.records.swept', limit: 50 })).toHaveLength(lines);
  });

  it.skipIf(!reachable)('stay for a hold, and the owner may keep them longer and not under a week', async () => {
    const held = await left('On hold');
    const key = await note(held, -100);
    const hold = await holdsRepo(s.meta).place({ connectionId: s.connectionId, appKey: 'studio', personTable: s.t('people'), personKey: String(held), reason: 'A claim', placedBy: 'usr_owner' });
    await holdsRepo(s.meta).replaceKeys(hold.id, [{ connectionId: s.connectionId, tableRef: s.t('notes'), rowKey: String(key) }]);
    await sweep(0, (await holdsRepo(s.meta).heldKeys()) as never);
    expect(await notes()).toContain(key);
    // Held is held, though the night's own list of rows does not have it.
    await sweep();
    expect(await notes()).toContain(key);
    await holdsRepo(s.meta).lift(hold.id, 'usr_owner');
    await recordPeriodsRepo(s.meta).set({ connectionId: s.connectionId, appKey: 'studio', classKey: 'notes', n: 1, unit: 'years', reason: 'Longer', changedBy: 'usr_owner', changedAt: Date.now() });
    await sweep();
    expect(await notes()).toContain(key);
    await recordPeriodsRepo(s.meta).clear({ connectionId: s.connectionId, appKey: 'studio', classKey: 'notes' });
    const short = await s.send('owner', 'PUT', '/api/v1/privacy/records/classes/studio/notes', { keep: { n: 2, unit: 'days' }, reason: 'Sooner' });
    expect([short.statusCode, short.body.includes('at least 7 days')]).toEqual([422, true]);
    const page = await s.send('owner', 'GET', '/api/v1/privacy/records/classes');
    expect(page.statusCode, page.body).toBe(200);
    // No day is promised: whose membership ends when, nobody knows ahead.
    expect((page.json() as { data: { apps: { classes: { key: string; firstDue: unknown }[] }[] } }).data.apps[0]!.classes[0]).toMatchObject({ key: 'notes', firstDue: null });
    // Another period, and back: said anew, and a week on they go.
    await sweep(-8);
    await sweep();
    expect(await notes()).not.toContain(key);
  });

  it.skipIf(!reachable)('are all left where what would hold somebody cannot be read, and the pass says that it failed', async () => {
    const gone = await left('Unsure');
    const key = await note(gone, -100);
    // The app's record of one is gone: no table answers to its name.
    const record = s.meta.db.updateTable('adminium_app_tables').where('appKey', '=', 'studio').where('ref', '=', 'packs');
    await record.set({ state: 'dropped' } as never).execute();
    expect(await sweep()).toMatchObject({ count: 0, failed: true });
    await record.set({ state: 'created' } as never).execute();
    // And the table itself.
    await s.rows(`DROP TABLE ${quoted('packs')}`);
    expect(await sweep()).toMatchObject({ count: 0, failed: true });
    expect(await notes()).toContain(key);
  });
});
