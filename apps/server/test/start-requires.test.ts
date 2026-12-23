// SPDX-License-Identifier: MIT
/**
 * NOBODY PAYS BEFORE THE APP LET THEM IN, through the public door on SQLite,
 * Postgres and MySQL.
 *
 * A person who waits, was refused, was let in once and put out, or has no row
 * at all joins nothing, not even a free trial, and leaves nothing behind. Let
 * in, they join at once. For a child, the child's row is read. Every action
 * that agrees to pay asks again; ending a membership and paying a period
 * already owed never do.
 */
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { PayableRef } from '@adminium/meta';

import type { Doc } from '../../../packages/manifest/test/memberships-fixture.js';
import { admitted, mayPayRecord } from '../src/memberships/admitted.js';
import { entryOf } from '../src/memberships/plans.js';
import { createPayableSources } from '../src/payments/payables.js';
import { LEGS } from './invoicing-install.helpers.js';
import { openFamily, type Family } from './memberships-family.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.12' }));

const LEGAL = { version: '2027-01', earlyStart: true };
const REFUSED = { error: { code: 'PUBLIC_MEMBERSHIP_REFUSED', params: { reason: 'not-admitted' } } };

const asking = (doc: Doc): void => {
  (doc['compatibility'] as Doc)['minAdminiumVersion'] = '0.4.12';
  (doc['memberships'] as Doc[])[0]!['startRequires'] = { table: 'admissions', by: 'person_id', where: [{ column: 'let_in_at', notAfter: 'now' }, { column: 'state', in: ['active'] }] };
  (doc['requiredSchema'] as { tables: Doc[] }).tables.push({
    ref: 'admissions',
    columns: [
      { ref: 'id', type: 'int', role: 'pk' },
      { ref: 'person_id', type: 'fk', references: 'customers' },
      { ref: 'state', type: 'enum', enum: ['waiting', 'active', 'refused', 'banned'], default: 'waiting' },
      { ref: 'let_in_at', type: 'timestamptz', nullable: true },
    ],
  });
};

describe.each(LEGS)('joining only once let in — %s', (dialect, available) => {
  let f: Family;
  const s: Record<'gus' | 'sam', string> = {} as never;
  const post = (session: string, path: string, payload: Record<string, unknown>) => f.g.request('POST', `/memberships/${path}`, { payload, session, ...(path === 'start' ? { proof: 'pay-start' as const } : {}) });
  const join = (session: string, over: Record<string, unknown> = {}) => post(session, 'start', { plan: '7', way: 'trial', legal: LEGAL, ...over });
  const mine = async (session: string) => ((await f.g.request('GET', '/memberships/mine', { session })).json() as { data: { memberships: { id: string; actions: string[] }[] } }).data.memberships;
  const told = async (session?: string) => ((await f.g.request('GET', '/memberships/available', session === undefined ? {} : { session })).json() as { data: { admitted: unknown } }).data.admitted;
  const PAST = "'2026-12-01 10:00:00'";
  let next = 1;
  const row = async (person: number, state: string, letInAt = PAST) => {
    await f.h.rows(`delete from admissions where person_id = ${String(person)}`);
    await f.h.rows(`insert into admissions (id, person_id, state, let_in_at) values (${String(next++)}, ${String(person)}, '${state}', ${letInAt})`);
  };
  /** What a sign-up leaves behind, in the engine's own rows and the app's. */
  const left = async (person: string) => [(await f.repo().forCustomer(f.name(), person)).length, Number((await f.h.rows(`select count(*) as n from memberships where customer_id = ${person}`))[0]!['n'])];

  beforeAll(async () => {
    if (!available) return;
    f = await openFamily(dialect, asking);
    s.gus = await f.g.signIn('gus@example.com');
    s.sam = await f.g.signIn('sam@example.com');
  }, 240_000);
  afterAll(async () => {
    if (available) await f.close();
  });

  it.skipIf(!available)('refuses whoever was not let in, before anything is made, and says never why', async () => {
    const said = new Set<string>();
    const refused = async (what: string) => {
      const res = await join(s.sam);
      expect(res.statusCode, `${what}: ${res.body}`).toBe(409);
      expect(res.json(), what).toMatchObject(REFUSED);
      said.add(JSON.stringify((res.json() as { error: { message: string; params: unknown } }).error.params) + (res.json() as { error: { message: string } }).error.message);
      expect(await told(s.sam), what).toBe(false);
      expect(await left('5'), what).toEqual([0, 0]);
    };
    await refused('no row');
    await row(5, 'waiting', 'null');
    await refused('waiting');
    await row(5, 'active', 'null');
    await refused('half let in');
    await row(5, 'active', "'2036-01-01 10:00:00'");
    await refused('from a later day');
    await row(5, 'refused');
    await refused('refused');
    await row(5, 'banned');
    await refused('put out');
    // Somebody else's row lets nobody in.
    await row(1, 'active');
    await refused('another person’s row');
    expect(said.size).toBe(1);
    // Every way to pay, and a plan that is none, read the same.
    for (const over of [{ way: 'provider' }, { way: 'link' }, { plan: '99' }]) expect((await join(s.sam, over)).json()).toMatchObject(REFUSED);
    expect(await told()).toBeNull();
    expect(await told(s.gus)).toBe(true);
  });

  it.skipIf(!available)('lets a person join the moment the row says so', async () => {
    await row(5, 'active');
    expect(await told(s.sam)).toBe(true);
    const res = await join(s.sam);
    expect(res.statusCode, res.body).toBe(200);
    expect(await left('5')).toEqual([1, 1]);
  });

  it.skipIf(!available)('reads the child’s row where a guardian joins for one, never the guardian’s', async () => {
    await row(1, 'active');
    const lea = await join(s.gus, { for: '2' });
    expect(lea.json(), lea.body).toMatchObject(REFUSED);
    expect(await left('2')).toEqual([0, 0]);
    // The child let in, the guardian not: the child joins, the guardian does not.
    await row(1, 'refused');
    await row(2, 'active');
    expect((await join(s.gus, { for: '2' })).statusCode).toBe(200);
    expect((await join(s.gus)).json()).toMatchObject(REFUSED);
    // Whom they do not follow stays the first answer.
    expect((await join(s.sam, { for: '2' })).json()).toMatchObject({ error: { code: 'PUBLIC_NOT_GUARDIAN' } });
  });

  it.skipIf(!available)('asks again on every action that agrees to pay, and on none that ends', async () => {
    await row(3, 'active');
    const tim = await f.member({ customerKey: '3', payerKey: '1', memberKey: await f.memberRow(3, 1) });
    const actions = async () => (await mine(s.gus)).find((one) => one.id === tim.id)!.actions;
    expect(await actions()).toEqual(expect.arrayContaining(['cancel', 'change']));
    await row(3, 'banned');
    const agreeing: [string, Record<string, unknown>][] = [['join', {}], ['change', { plan: '7', when: 'renewal' }], ['preview', { plan: '7' }], ['resume', {}], ['undo-cancel', {}], ['accept-price', {}]];
    const before = (await f.repo().get(tim.id))!.version;
    for (const [path, more] of agreeing) {
      const res = await post(s.gus, path, { id: tim.id, ...more });
      expect(res.statusCode, `${path}: ${res.body}`).toBe(409);
      expect(res.json(), path).toMatchObject(REFUSED);
    }
    expect((await f.repo().get(tim.id))!.version).toBe(before);
    expect(await actions()).not.toEqual(expect.arrayContaining(['change']));
    expect(await actions()).toContain('cancel');
    // Out: it is cancelled as ever, and the cancel is not taken back.
    expect((await post(s.gus, 'cancel', { id: tim.id })).statusCode).toBe(200);
    expect(await actions()).not.toContain('undo-cancel');
    expect((await post(s.gus, 'undo-cancel', { id: tim.id })).json()).toMatchObject(REFUSED);
    await row(3, 'active');
    expect(await actions()).toContain('undo-cancel');
    expect((await post(s.gus, 'undo-cancel', { id: tim.id })).statusCode).toBe(200);
    // Withdrawing is never asked.
    await row(3, 'banned');
    const out = await post(s.gus, 'withdraw', { id: tim.id });
    expect(JSON.stringify(out.json())).not.toContain('not-admitted');
  });

  it.skipIf(!available)('lets a pay link take no first payment from who is not let in, and always a period owed', async () => {
    const deps = { meta: f.h.meta, sources: createPayableSources({ meta: f.h.meta, manager: f.h.manager }) };
    const ida = await f.member({ customerKey: '4', payerKey: '1', memberKey: await f.memberRow(4, 1) });
    const period = async (key: string, state: 'due' | 'paid') =>
      f.repo().addPeriod({ membershipId: ida.id, kind: 'period', startsAt: Date.now(), endsAt: Date.now() + 86_400_000, amount: '30.00', currency: 'EUR', state, providerRef: null, attemptId: null, periodKey: key } as never);
    const record = (rowKey: string, table = 'membership_periods'): PayableRef => ({ kind: 'profile', connectionId: f.h.connectionId, tableName: f.tableId(table), rowKey });
    const first = await period('901', 'due');
    expect(await mayPayRecord(deps, record('901')), 'no row').toBe(false);
    expect((await post(s.gus, 'pay', { id: ida.id })).json()).toMatchObject(REFUSED);
    expect((await mine(s.gus)).find((one) => one.id === ida.id)!.actions).not.toContain('pay');
    await row(4, 'active');
    expect(await mayPayRecord(deps, record('901'))).toBe(true);
    // The link was opened while let in; asked again, it is not.
    await row(4, 'banned');
    expect(await mayPayRecord(deps, record('901'))).toBe(false);
    // Once something was paid, what is owed is paid whatever the app says now.
    await f.repo().movePeriod(first.id, ['due'], { state: 'paid' });
    await period('902', 'due');
    expect(await mayPayRecord(deps, record('902'))).toBe(true);
    // A period no membership is known by is nobody's; a record of another table is not asked.
    expect(await mayPayRecord(deps, record('990'))).toBe(false);
    expect(await mayPayRecord(deps, record('901', 'pauses'))).toBe(true);
    expect(await mayPayRecord(deps, { kind: 'document', connectionId: null, tableName: null, rowKey: '901' })).toBe(true);
  });

  it.skipIf(!available)('answers no once the table or a column of it is gone', async () => {
    const deps = { meta: f.h.meta, sources: createPayableSources({ meta: f.h.meta, manager: f.h.manager }) };
    const entry = (await entryOf((await f.repo().settingsOfApp(f.h.connectionId, 'studio'))[0]!))!;
    const who = { connectionId: f.h.connectionId, appKey: 'studio', customerKey: '5' };
    await row(5, 'active');
    expect(entry.startRequires!.table).toBe(f.tableId('admissions'));
    expect(await admitted(deps, entry, who)).toBe(true);
    const asks = entry.startRequires!;
    expect(await admitted(deps, { startRequires: { ...asks, table: `${asks.table}_gone` } }, who)).toBe(false);
    expect(await admitted(deps, { startRequires: { ...asks, where: [{ column: 'gone', empty: false }] } }, who)).toBe(false);
    expect(await admitted(deps, { startRequires: { ...asks, by: 'gone' } }, who)).toBe(false);
    expect(await admitted(deps, {}, who)).toBe(true);
  });
});
