// SPDX-License-Identifier: MIT
/**
 * A RULE ON THE CLOCK LOOKS AGAIN BEFORE IT ACTS, on SQLite, Postgres and
 * MySQL. Its tick finds the rows and queues a run for each; what a person did
 * to a row between the two stands. Here the two are fired apart, so whatever
 * happens in between really is in between.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { automationRunsRepo, automationSpellsRepo, automationsRepo, type Automation } from '@adminium/meta';

import { stillAskedFor } from '../src/automations/rule-scan.js';
import { LEGS, wholeServer, type WholeServer } from './whole-server.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };
const en = (text: string) => ({ 'en-US': text });
const says = (rule: string) => ({ kind: 'record.create', table: 'told', values: { rule, booking: '{{record.nr}}' } });
const step = (key: string, action: unknown) => ({ id: key, kind: 'action', title: key, action });

/** Bookings of a tour called off: the clock lets each guest choose, tells of them once, once a spell, in steps, and by the hour. */
function tours(): Record<string, unknown> {
  const rule = (key: string, once: unknown, where: unknown[], ...steps: unknown[]) => ({
    key,
    name: en(key),
    enabled: true,
    trigger: { kind: 'schedule', schedule: { kind: 'interval', everyMinutes: '5' }, forEach: { table: 'bookings', once, where } },
    graph: { version: 1, nodes: [{ id: 't', kind: 'trigger', title: 'When' }, ...steps] },
  });
  const is = (field: string, right: unknown, op = 'is') => ({ left: { field }, op, right });
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'tours',
    name: 'Tours',
    version: '0.1.0',
    publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
    license: 'MIT',
    description: { key: 'mft.tours.desc', fallback: 'Tours.' },
    categories: ['crm'],
    compatibility: { minAdminiumVersion: '0.3.28', engines: ['postgres', 'mysql', 'sqlite'] },
    navGroups: [{ key: 'tours', label: en('Tours'), order: 1 }],
    requiredSchema: {
      prefixed: true,
      tables: [
        {
          ref: 'bookings',
          columns: [id, { ref: 'nr', type: 'text', maxLength: 40 }, { ref: 'kind', type: 'text', maxLength: 40 }, { ref: 'state', type: 'text', maxLength: 40 }, { ref: 'at', type: 'timestamptz', nullable: true }],
        },
        { ref: 'told', columns: [id, { ref: 'rule', type: 'text', maxLength: 40 }, { ref: 'booking', type: 'text', maxLength: 40 }] },
      ],
    },
    roles: [{ key: 'manager', name: 'Manager', permissions: ['table:@bookings:read', 'page:@tours-bookings:view'] }],
    pages: [{ ref: 'tours-bookings', template: 'page-crud', title: { key: 't.bookings', fallback: 'Bookings' }, nav: { group: 'tours', icon: 'list', order: 1 }, bindings: { rows: 'bookings' } }],
    automations: [
      rule('choose', false, [is('kind', 'choose'), is('state', 'called_off')], step('a', { kind: 'record.update', values: { state: 'to_choose' } })),
      rule('once', true, [is('kind', 'once'), is('state', 'open')], step('a', says('once'))),
      rule('spell', 'per-spell', [is('kind', 'spell'), is('state', 'open')], step('a', says('spell'))),
      rule(
        'steps',
        true,
        [is('kind', 'steps'), is('state', 'open')],
        step('a', { kind: 'record.update', values: { state: 'asked' } }),
        step('b', says('steps')),
        { id: 'w', kind: 'wait', title: 'Wait', amount: 1, unit: 'hours' },
        step('c', says('steps-later')),
      ),
      rule('upper', false, [is('kind', 'upper'), is('state', 'CLOSED', 'is_not')], step('a', says('upper'))),
      rule('lately', false, [is('kind', 'lately'), { left: { field: 'at' }, op: 'within_last', right: { amount: 5, unit: 'minutes' } }], step('a', says('lately'))),
    ],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
  };
}

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`a run that begins after its row was changed, on ${dialect}`, () => {
    let s: WholeServer;
    const rules = new Map<string, Automation>();
    const book = async (nr: string, kind: string, state: string, more: Record<string, unknown> = {}) => {
      const made = await s.make('owner', 'bookings', { nr, kind, state, ...more });
      expect(made.statusCode).toBeLessThan(300);
    };
    const keyOf = async (nr: string) => (await s.rows(`SELECT id FROM tours_bookings WHERE nr = '${nr}'`))[0]!['id'];
    const stateOf = async (nr: string) => (await s.rows(`SELECT state FROM tours_bookings WHERE nr = '${nr}'`))[0]!['state'];
    const change = async (nr: string, state: string) => expect((await s.change('owner', 'bookings', await keyOf(nr), { state })).statusCode).toBe(200);
    const told = async (nr: string) => (await s.rows(`SELECT rule FROM tours_told WHERE booking = '${nr}' ORDER BY id`)).map((row) => row['rule']);
    const runsOf = async (key: string) =>
      (await s.meta.db.selectFrom('adminium_automation_runs').select(['id', 'status', 'dedupeKey']).where('automationId', '=', rules.get(key)!.id).orderBy('startedAt', 'asc').orderBy('id', 'asc').execute()) as { id: string; status: string; dedupeKey: string | null }[];

    beforeAll(async () => {
      s = await wholeServer(dialect, tours(), { people: { mia: ['manager'] } });
      for (const rule of await automationsRepo(s.meta).list()) rules.set(rule.name, rule);
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('leaves the choice a guest made after the tick, and says so in the log', async () => {
      await book('A-1', 'choose', 'called_off');
      await book('A-2', 'choose', 'called_off');
      expect(await s.tick()).toBe(2);
      await change('A-1', 'voucher_wanted');
      await s.jobs();
      expect(await stateOf('A-1')).toBe('voucher_wanted');
      // Nobody touched the other one: the rule does its work.
      expect(await stateOf('A-2')).toBe('to_choose');
      const runs = await runsOf('choose');
      expect(runs.map((run) => run.status).sort()).toEqual(['skipped', 'succeeded']);
      const passed = await automationRunsRepo(s.meta).findById(runs.find((run) => run.status === 'skipped')!.id);
      expect(passed!.trace!.steps.map((one) => [one.status, one.log])).toEqual([['skip', 'Record changed since the rule found it, and no longer matches']]);
      expect(passed!.error).toBeNull();
    });

    it('keeps the one time of a "once" row that was passed over, and gives it no second one', async () => {
      await book('B-1', 'once', 'open');
      expect(await s.tick()).toBe(1);
      await change('B-1', 'held');
      await s.jobs();
      expect(await told('B-1')).toEqual([]);
      expect(await s.tick()).toBe(0);
      await change('B-1', 'open');
      expect(await s.tick()).toBe(1);
      await s.jobs();
      expect(await told('B-1')).toEqual(['once']);
      // Now it had its time: neither staying nor coming back gives it another.
      await change('B-1', 'held');
      await change('B-1', 'open');
      expect(await s.tick()).toBe(0);
      await s.jobs();
      expect(await told('B-1')).toEqual(['once']);
    });

    it('tells of a "per spell" row that left and came back before the next tick', async () => {
      await book('C-1', 'spell', 'open');
      expect(await s.tick()).toBe(1);
      await change('C-1', 'held');
      await s.jobs();
      expect(await told('C-1')).toEqual([]);
      await change('C-1', 'open');
      expect(await s.tick()).toBe(1);
      await s.jobs();
      expect(await told('C-1')).toEqual(['spell']);
      expect(await s.tick()).toBe(0);
    });

    it('does not end the spell a later tick began when the run of the one before is passed over', async () => {
      await book('D-1', 'spell', 'open');
      await s.tick();
      const [late] = (await runsOf('spell')).filter((run) => run.status === 'pending');
      const job = await s.meta.db.selectFrom('adminium_jobs').selectAll().where('dedupeKey', '=', `run:${late!.id}`).executeTakeFirstOrThrow();
      const hold = (status: string) => s.meta.db.updateTable('adminium_jobs').set({ status } as never).where('id', '=', job.id).execute();
      // The first run is stuck behind others while the row leaves, is missed by a tick, and comes back to a new spell.
      await hold('cancelled');
      await change('D-1', 'held');
      await s.tick();
      await change('D-1', 'open');
      expect(await s.tick()).toBe(1);
      await s.jobs();
      expect(await told('D-1')).toEqual(['spell']);
      await change('D-1', 'held');
      await hold('pending');
      await s.jobs();
      const spells = automationSpellsRepo(s.meta);
      expect(await spells.heldSpell(rules.get('spell')!.id, (await spells.listFor(rules.get('spell')!.id)).find((row) => row.spell === 2 && row.open)!.rowKey)).toBe(2);
      expect(await told('D-1')).toEqual(['spell']);
    });

    it('asks once, as the run begins: neither between its steps nor after a wait', async () => {
      await book('E-1', 'steps', 'open');
      expect(await s.tick()).toBe(1);
      await s.jobs();
      expect(await stateOf('E-1')).toBe('asked');
      expect(await told('E-1')).toEqual(['steps']);
      // The hour is over: the row has not matched since the first step, and the rest is done all the same.
      await s.jobs({ all: true });
      expect(await told('E-1')).toEqual(['steps', 'steps-later']);
      expect((await runsOf('steps')).map((run) => run.status)).toEqual(['succeeded']);
    });

    it('asks as the scan did: "is not" minds upper and lower case', async () => {
      await book('F-1', 'upper', 'closed');
      const found = await s.tick();
      await s.jobs();
      // Whether "closed" is "CLOSED" is the database's to say; what the scan found is acted on either way.
      expect(await told('F-1')).toHaveLength(found);
      if (dialect !== 'mysql') expect(found).toBe(1);
      await change('F-1', 'CLOSED');
    });

    it('counts the time from the tick, and reads the row as it is now', async () => {
      const at = Date.now() - 3_600_000;
      await book('G-1', 'lately', 'open', { at: new Date(at - 4 * 60_000).toISOString() });
      const rule = rules.get('lately')!;
      const pk = { id: await keyOf('G-1') };
      const found = (occurredAt: number, table = s.t('bookings'), event = 'schedule.tick') =>
        stillAskedFor({ meta: s.meta, manager: s.manager }, rule, { event, origin: 'schedule', ruleId: null, hops: 0, record: { connectionId: s.connectionId, table, pk, label: 'G-1' }, snapshot: null, occurredAt } as never);
      // Within five minutes at the tick, over an hour ago as the run begins.
      expect(await found(at)).toBe(true);
      expect(await found(Date.now())).toBe(false);
      // Not a row of the rule's table, or not found by a tick: not judged.
      expect(await found(Date.now(), s.t('told'))).toBe(true);
      expect(await found(Date.now(), s.t('bookings'), 'record.updated')).toBe(true);
    });

    it('tries a rule on any row somebody picks, whether it matches or not', async () => {
      const tried = await s.send('owner', 'POST', `/api/v1/automations/${rules.get('once')!.id}/test`, {
        trigger: rules.get('once')!.trigger,
        graph: rules.get('once')!.graph,
        sampleRecordId: String(await keyOf('A-1')),
      });
      expect(tried.statusCode).toBe(200);
      expect((tried.json() as { trace: { steps: { status: string }[] } }).trace.steps.map((one) => one.status)).toEqual(['ok', 'ok']);
    });
  });
}
