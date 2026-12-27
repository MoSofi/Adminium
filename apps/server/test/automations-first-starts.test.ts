// SPDX-License-Identifier: MIT
/**
 * RULES THAT COULD NEVER START ON SQLITE, held back once at the update that
 * makes them start (`automations/first-starts.ts`): against the whole server,
 * with its own store on SQLite, PostgreSQL and MySQL, and the business data
 * on SQLite. Rules on a PostgreSQL or MySQL database are left alone.
 */
import { automationsRepo, notificationsRepo, settingsRepo, userPrefsRepo, type Automation, type AutomationCondition, type AutomationGraph, type MetaDb } from '@adminium/meta';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { createFirstStarts, type FirstStarts } from '../src/automations/first-starts.js';
import { CLAIM_MS } from '../src/meta/once-state.js';
import { scanDueSchedules } from '../src/automations/schedule.js';
import { gigs } from './gigs.helpers.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.10' }));

const SETTING = 'automations.firstStarts';
const OLD = Date.UTC(2026, 0, 5);
const NOTHING: AutomationGraph = { version: 1, nodes: [{ id: 't', kind: 'trigger', title: 'Tick' }] };

function shop(): Record<string, unknown> {
  const base = gigs() as { requiredSchema: { tables: { ref: string; columns: Record<string, unknown>[] }[] } };
  const text = (ref: string) => ({ ref, type: 'text', maxLength: 80, nullable: true });
  base.requiredSchema.tables.push({ ref: 'orders', columns: [{ ref: 'id', type: 'int', role: 'pk' }, text('state'), text('note'), { ref: 'places', type: 'int', nullable: true }] });
  return base;
}

const is = (field: string, right: string | number, op: 'is' | 'is_not' | 'contains' = 'is'): AutomationCondition => ({ left: { field }, op, right }) as AutomationCondition;

/** One server with its rules: what every test here asks of it. */
function kit(server: () => WholeServer) {
  const meta = (): MetaDb => server().meta;
  const made: string[] = [];
  const rule = async (name: string, where: AutomationCondition[], more: { graph?: AutomationGraph; at?: number; managedBy?: string } = {}): Promise<Automation> => {
    const s = server();
    const one = await automationsRepo(meta()).create(
      {
        connectionId: s.connectionId,
        name,
        enabled: true,
        nextRunAt: 1,
        trigger: { kind: 'schedule', connectionId: s.connectionId, schedule: { kind: 'interval', everyMinutes: '60' }, forEach: { table: s.t('orders'), where, once: true } },
        graph: more.graph ?? NOTHING,
        ...(more.managedBy === undefined ? {} : { managedBy: more.managedBy, templateKey: name, contentHash: 'x' }),
      } as never,
      more.at ?? OLD,
    );
    made.push(one.id);
    return one;
  };
  const starts = (more: { now?: () => number; manager?: WholeServer['manager'] } = {}): FirstStarts => createFirstStarts({ meta: meta(), manager: more.manager ?? server().manager, manageGrant: 'system:automations:manage', ...(more.now === undefined ? {} : { now: more.now }) });
  return {
    rule,
    starts,
    on: async (one: Automation): Promise<boolean> => (await automationsRepo(meta()).findById(one.id))!.enabled,
    state: () => settingsRepo(meta()).get(SETTING),
    notices: async (who: string) => (await notificationsRepo(meta()).listForUser(server().ids[who]!)).filter((row) => row.kind === 'automation.paused'),
    /** The page's own view of a rule. */
    page: async (one: Automation) => ((await server().get('owner', '/api/v1/automations')).json() as { rules: { id: string; heldBack: { matches: number } | null }[] }).rules.find((row) => row.id === one.id)!,
    /** As a server is before it was ever started with this. */
    before: async (): Promise<void> => {
      for (const id of made.splice(0)) await meta().db.deleteFrom('adminium_automations').where('id', '=', id).execute();
      await meta().db.deleteFrom('adminium_settings').where('key', 'in', [SETTING, 'automations.oldMatches']).execute();
      await meta().db.deleteFrom('adminium_notifications').execute();
      await meta().db.deleteFrom('adminium_audit_log').where('action', '=', 'automation.held-back').execute();
    },
    audited: async () => (await meta().db.selectFrom('adminium_audit_log').select('id').where('action', '=', 'automation.held-back').execute()).length,
  };
}

const ORDERS = `INSERT INTO gig_orders (id, state, note, places) VALUES (1, 'awaiting_transfer', 'a', 2), (2, 'AWAITING_transfer', 'b_c', 2), (3, 'paid', '50% off', 3), (4, 'awaitingXtransfer', NULL, 3), (5, 'a_z', 'x', 1), (6, 'a\\_z', 'x', 1)`;

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`rules that could never start on SQLite, the store on ${engine.name}`, () => {
    let store: MetaHandle;
    let s: WholeServer;
    const k = kit(() => s);

    beforeAll(async () => {
      store = await engine.make();
      s = await wholeServer('sqlite', shop(), { meta: store.meta, people: { mia: [] } });
      await s.rows(ORDERS);
    }, 240_000);
    afterAll(async () => {
      await s?.close();
      await store?.destroy();
    });
    beforeEach(() => k.before());

    it('one that never started and matches now is switched off, with one notice; its page says so until it is switched on', async () => {
      const never = await k.rule('Transfer reminder', [is('state', 'awaiting_transfer')]);
      const percent = await k.rule('Half price', [is('note', '50%', 'contains'), is('places', 3)]);
      await k.starts().settle();

      expect([await k.on(never), await k.on(percent)]).toEqual([false, false]);
      const notices = await k.notices('owner');
      expect(notices).toHaveLength(1);
      expect(notices[0]!.title).toBe('2 automations that never worked were switched off');
      expect(notices[0]!.body).toContain('“Transfer reminder” (2 records match)');
      expect(notices[0]!.body).toContain('“Half price” (1 record matches)');
      expect(notices[0]!.actionUrl).toBe('/automations');
      // Mia may not manage automations: nothing to do for them.
      expect(await k.notices('mia')).toEqual([]);
      expect(await k.audited()).toBe(2);

      expect((await k.page(never)).heldBack).toMatchObject({ matches: 2 });
      expect(said(await s.send('owner', 'PATCH', `/api/v1/automations/${never.id}`, { enabled: true }))).toBe('ok');
      expect((await k.page(never)).heldBack).toBeNull();
      expect(said(await s.send('owner', 'PATCH', `/api/v1/automations/${percent.id}`, { name: 'Half' }))).toBe('ok');
      expect((await k.page(percent)).heldBack).toBeNull();

      // Switched on by somebody who was told: the next start of the server leaves it on.
      await k.starts().settle();
      expect(await k.on(never)).toBe(true);
      expect(await k.notices('owner')).toHaveLength(1);
    });

    it('every other rule stays on', async () => {
      const kept = {
        'no record matches': await k.rule('none', [is('state', 'awaiting_nobody')]),
        // A backslash of the text's own stood where the search put one: that row was found before.
        'the old reading found a record': await k.rule('backslash', [is('state', 'a_z')]),
        'no such text': await k.rule('plain', [is('state', 'paid')]),
        '"is not" always worked': await k.rule('not', [is('state', 'awaiting_transfer', 'is_not')]),
        'another condition leaves nothing': await k.rule('and', [is('state', 'awaiting_transfer'), is('places', 9)]),
        'it came with an app': await k.rule('shipped', [is('state', 'awaiting_transfer')], { managedBy: 'gig' }),
        'written since': await k.rule('new', [is('state', 'awaiting_transfer')], { at: Date.now() + 60_000 }),
      };
      const off = await k.rule('off', [is('state', 'awaiting_transfer')]);
      await automationsRepo(s.meta).update(off.id, { enabled: false }, OLD);
      await k.starts().settle();
      for (const [why, one] of Object.entries(kept)) expect(await k.on(one), why).toBe(true);
      expect((await k.page(off)).heldBack).toBeNull();
      expect(await k.notices('owner')).toEqual([]);
    });

    it('one that counted wrongly stays on and is named', async () => {
      const count = (right: string): AutomationGraph => ({
        version: 1,
        nodes: [
          { id: 't', kind: 'trigger', title: 'Tick' },
          { id: 'c', kind: 'condition', title: 'None waits?', condition: { left: { count: { table: s.t('orders'), matchColumn: 'places', equalsField: 'places', where: is('state', right) } }, op: 'is', right: 0 } },
        ],
      }) as never;
      const wrong = await k.rule('Nobody waits', [is('state', 'paid')], { graph: count('awaiting_transfer') });
      const right = await k.rule('Nobody at all', [is('state', 'paid')], { graph: count('awaiting_nobody') });
      await k.starts().settle();
      expect([await k.on(wrong), await k.on(right)]).toEqual([true, true]);
      const [notice, ...more] = await k.notices('owner');
      expect(more).toEqual([]);
      expect(notice!.title).toBe('An automation counted wrongly until now');
      expect(notice!.body).toContain('counted wrongly until now');
      expect(notice!.body).toContain('“Nobody waits”');
      expect(notice!.body).not.toContain('Nobody at all');
      expect(notice!.actionUrl).toBe(`/automations?rule=${wrong.id}`);
      expect((await k.page(wrong)).heldBack).toBeNull();
    });

    it('two servers started together tell it once', async () => {
      const one = await k.rule('Transfer reminder', [is('state', 'awaiting_transfer')]);
      await Promise.all([k.starts().settle(), k.starts().settle(), k.starts().settle()]);
      expect(await k.on(one)).toBe(false);
      expect(await k.notices('owner')).toHaveLength(1);
      expect(await k.audited()).toBe(1);
      expect(await k.state()).toMatchObject({ connections: [s.connectionId], by: null });
    });

    it('a server that stopped half-way is followed by the next, which tells of what was switched off', async () => {
      const one = await k.rule('Transfer reminder', [is('state', 'awaiting_transfer')]);
      const at = Date.now();
      await settingsRepo(s.meta).set(SETTING, { since: at, connections: [], rules: { [one.id]: { matches: 2, at, updatedAt: one.updatedAt } }, by: { id: 'gone', at } }, { updatedBy: null });
      expect(await automationsRepo(s.meta).holdBack(one.id, one.updatedAt)).toBe(true);
      await k.starts().settle();
      expect(await k.notices('owner')).toEqual([]);
      await k.starts({ now: () => at + CLAIM_MS + 1 }).settle();
      expect(await k.notices('owner')).toHaveLength(1);
      expect((await k.page(one)).heldBack).toMatchObject({ matches: 2 });
    });

    it('the clock starts no such rule before its database was looked through, and every other one', async () => {
      const never = await k.rule('Transfer reminder', [is('state', 'awaiting_transfer')]);
      const second = await k.rule('Half price', [is('note', '50%', 'contains')]);
      const none = await k.rule('Nobody yet', [is('state', 'awaiting_nobody')]);
      const plain = await k.rule('Paid', [is('state', 'paid')]);
      const queued: unknown[] = [];
      const scan = (firstStarts: FirstStarts) => scanDueSchedules({ meta: s.meta, manager: s.manager, firstStarts, enqueue: (input) => { queued.push(input); return Promise.resolve({ id: 'job_none' } as never); } }).catch((error: unknown) => error);
      // The database does not answer: looked at again the next minute, and nothing is lost.
      const deaf = k.starts({ manager: { data: () => Promise.reject(new Error('no answer')) } as never });
      expect(await deaf.waits(never)).toBe(true);
      expect(await k.on(never)).toBe(true);
      expect(await deaf.waits(plain)).toBe(false);

      const starts = k.starts();
      await scan(starts);
      expect(queued).toHaveLength(1);
      expect([await k.on(never), await k.on(second)]).toEqual([false, false]);
      expect(await starts.waits((await automationsRepo(s.meta).findById(none.id))!)).toBe(false);
      await scan(starts);
      expect((await automationsRepo(s.meta).findById(none.id))!.nextRunAt).toBeGreaterThan(1);
      expect(queued).toHaveLength(1);
    });

    it('one switched off starts for every record once it is switched on; one that came with an app starts for none that matched before', async () => {
      const mine = await k.rule('Mine', [is('state', 'awaiting_transfer')]);
      const shipped = await k.rule('Shipped', [is('state', 'awaiting_transfer')], { managedBy: 'gig' });
      const queued: { payload: Record<string, unknown> }[] = [];
      const starts = k.starts();
      const scan = () => scanDueSchedules({ meta: s.meta, manager: s.manager, firstStarts: starts, enqueue: (input) => { queued.push(input); return Promise.resolve({ id: `job_${String(queued.length)}` } as never); } });
      const again = () => s.meta.db.updateTable('adminium_automations').set({ nextRunAt: 1 }).where('id', 'in', [mine.id, shipped.id]).execute();
      await scan();
      await again();
      await scan();
      expect([await k.on(mine), await k.on(shipped)]).toEqual([false, true]);
      expect(queued).toEqual([]);

      expect(said(await s.send('owner', 'PATCH', `/api/v1/automations/${mine.id}`, { enabled: true }))).toBe('ok');
      await s.rows(`INSERT INTO gig_orders (id, state, note, places) VALUES (7, 'awaiting_transfer', 'new', 2)`);
      try {
        await again();
        const tick = await scan();
        // Mine: both old ones and the new one. The app's: the new one.
        expect(tick.runsStarted).toBe(4);
      } finally {
        await s.rows('DELETE FROM gig_orders WHERE id = 7');
      }
    });

    it('a new installation is done with it at its first start, and a rule written there is never held back', async () => {
      await k.starts().settle();
      expect(await k.state()).toMatchObject({ connections: [], rules: {}, by: null });
      const one = await k.rule('Mine', [is('state', 'awaiting_transfer')], { at: Date.now() + 1000 });
      const again = k.starts();
      await again.settle();
      expect(await again.waits(one)).toBe(false);
      expect(await k.on(one)).toBe(true);
      expect(await k.notices('owner')).toEqual([]);
    });

    it('is told in the reader’s own language', async () => {
      await userPrefsRepo(s.meta).set(s.ids['owner']!, { locale: 'de_DE' } as never);
      try {
        await k.rule('Überweisung', [is('state', 'awaiting_transfer')]);
        await k.starts().settle();
        const [notice] = await k.notices('owner');
        expect(notice!.title).toBe('Eine Automatisierung, die nie funktioniert hat, wurde ausgeschaltet');
        expect(notice!.body).toContain('„Überweisung“ (2 Datensätze passen)');
      } finally {
        await userPrefsRepo(s.meta).set(s.ids['owner']!, { locale: 'en_US' } as never);
      }
    });
  });
}

for (const [dialect, reachable] of LEGS.filter(([name]) => name !== 'sqlite')) {
  describe.skipIf(!reachable)(`the same rules on ${dialect}, where they always started`, () => {
    let s: WholeServer;
    const k = kit(() => s);
    beforeAll(async () => {
      s = await wholeServer(dialect, shop());
      await s.rows("INSERT INTO gig_orders (id, state, note, places) VALUES (1, 'awaiting_transfer', 'a', 2)");
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('stay on, and nobody is told', async () => {
      await k.before();
      const one = await k.rule('Transfer reminder', [is('state', 'awaiting_transfer')]);
      const starts = k.starts();
      await starts.settle();
      expect(await starts.waits(one)).toBe(false);
      expect(await k.on(one)).toBe(true);
      expect(await k.notices('owner')).toEqual([]);
    });
  });
}
