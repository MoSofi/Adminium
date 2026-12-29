// SPDX-License-Identifier: MIT
/**
 * SIXTY-FOUR RULES OF ONE APP, all on the clock and all due in the same
 * minute, on SQLite, Postgres and MySQL, through the real installer: every
 * rule goes over every row once, one that fails keeps no other back, those
 * of a part that is off wait for it, and an update leaves alone the one the
 * owner changed. The list says each rule's part, in the reader's language.
 */
import { RULES_ROOM_FLOOR } from '@adminium/manifest';
import { userPrefsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { sha512Integrity } from '../src/add-ons/store.js';
import { scanDueSchedules } from '../src/automations/schedule.js';
import { packageTarball } from './app-bundle-helpers.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: (await import('@adminium/manifest')).RULES_ROOM_FLOOR }));

const ROWS = 3;
/** The rule whose step is refused each time; the four of the part that starts switched off. */
const FAILS = 'rule-07';
const LATE = ['rule-60', 'rule-61', 'rule-62', 'rule-63'];
const KEYS = Array.from({ length: 64 }, (_, n) => `rule-${String(n).padStart(2, '0')}`);

const id = { ref: 'id', type: 'int', role: 'pk' };
const en = (text: string) => ({ 'en-US': text });

function yard(version = '0.1.0', suffix = ''): Record<string, unknown> {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'yard',
    name: 'Yard',
    version,
    publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
    license: 'MIT',
    description: { key: 'mft.yard.desc', fallback: 'A yard.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: RULES_ROOM_FLOOR, engines: ['postgres', 'mysql', 'sqlite'] },
    modules: [
      { id: 'yard', label: { 'en-US': 'The yard', 'de-DE': 'Der Hof' }, default: 'always' },
      { id: 'late', label: { 'en-US': 'Late work', 'de-DE': 'Späte Arbeit' }, default: 'off' },
    ],
    navGroups: [{ key: 'yard', label: en('Yard'), order: 1 }],
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'boats', module: 'yard', columns: [id, { ref: 'name', type: 'text', maxLength: 40 }, { ref: 'state', type: 'enum', enum: ['in', 'out'], default: 'in' }] },
        { ref: 'marks', module: 'yard', columns: [id, { ref: 'rule', type: 'text', maxLength: 40 }, { ref: 'boat_id', type: 'fk', references: 'boats' }, { ref: 'size', type: 'int', nullable: true, rules: { validation: { max: 10 } } }] },
        { ref: 'jobs', module: 'late', columns: [id, { ref: 'name', type: 'text', maxLength: 40 }] },
      ],
    },
    roles: [{ key: 'hand', name: 'Hand', modules: ['yard'], permissions: ['app:@:staff', 'table:@boats:read'] }],
    pages: [{ ref: 'yard-boats', template: 'page-crud', title: { key: 't.boats', fallback: 'Boats' }, nav: { group: 'yard', icon: 'list', order: 1 }, bindings: { rows: 'boats' }, module: 'yard' }],
    automations: KEYS.map((key, n) => ({
      key,
      name: en(`Rule ${key.slice(-2)}${suffix}`),
      enabled: true,
      // The first three belong to no part.
      ...(LATE.includes(key) ? { module: 'late' } : n < 3 ? {} : { module: 'yard' }),
      trigger: { kind: 'schedule', schedule: { kind: 'interval', everyMinutes: '5' }, forEach: { table: 'boats', once: true, where: [{ left: { field: 'state' }, op: 'is', right: 'in' }] } },
      graph: {
        version: 1,
        nodes: [
          { id: 't', kind: 'trigger', title: key },
          { id: 'a', kind: 'action', title: key, action: { kind: 'record.create', table: 'marks', values: { rule: key, boat_id: '{{record.id}}', size: key === FAILS ? '11' : '1' } } },
        ],
      },
    })),
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
  };
}

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`sixty-four rules of one app, on ${dialect}`, () => {
    let s: WholeServer;
    interface Listed {
      id: string;
      name: string;
      enabled: boolean;
      managed: { templateKey: string; edited: boolean; part: { id: string; name: string; order: number; on: boolean } | null };
    }
    const listed = async (): Promise<Listed[]> => {
      const reply = await s.get('owner', `/api/v1/automations?connectionId=${s.connectionId}`);
      expect(reply.statusCode, reply.body).toBe(200);
      return (reply.json() as { rules: Listed[] }).rules.sort((a, b) => (a.managed.templateKey < b.managed.templateKey ? -1 : 1));
    };
    /** How many rows each rule wrote, by its key; a row twice for one rule shows as such. */
    const marks = async () => {
      const out: Record<string, string[]> = {};
      for (const row of await s.rows('SELECT rule, boat_id FROM yard_marks ORDER BY boat_id, id')) (out[String(row['rule'])] ??= []).push(String(row['boat_id']));
      return out;
    };
    const drain = async () => {
      // One pass of the helper stops after a number of rounds; the runs of sixty-four rules take more.
      for (let pass = 0; pass < 20; pass += 1) {
        await s.jobs();
        const left = await s.meta.db.selectFrom('adminium_jobs').select('id').where('status', '=', 'pending').where('kind', '=', 'automation.run').execute();
        if (left.length === 0) return;
      }
      throw new Error('the runs did not come to an end');
    };
    const each = (keys: readonly string[]) => Object.fromEntries(keys.map((key) => [key, ['1', '2', '3']]));

    beforeAll(async () => {
      s = await wholeServer(dialect, yard());
      await s.rows(`INSERT INTO yard_boats (id, name, state) VALUES (1, 'Ada', 'in'), (2, 'Bee', 'in'), (3, 'Cog', 'in'), (4, 'Dot', 'out')`);
    }, 240_000);
    afterAll(async () => {
      await s?.close();
    });

    it('are installed and listed, each with its part in the reader’s language', async () => {
      const rules = await listed();
      expect(rules.map((rule) => rule.managed.templateKey)).toEqual(KEYS);
      expect(rules[0]!.managed.part).toBeNull();
      expect(rules[3]!.managed.part).toEqual({ id: 'yard', name: 'The yard', order: 0, on: true });
      expect(rules[63]!.managed.part).toEqual({ id: 'late', name: 'Late work', order: 1, on: false });
      await userPrefsRepo(s.meta).set(s.ids['owner']!, { locale: 'de_DE' } as never);
      expect((await listed())[63]!.managed.part).toMatchObject({ name: 'Späte Arbeit' });
      await userPrefsRepo(s.meta).set(s.ids['owner']!, { locale: 'en_US' } as never);
    });

    it('all due in one minute: each goes over each row once, and one that fails keeps no other back', async () => {
      const on = KEYS.filter((key) => !LATE.includes(key));
      expect(await s.tick()).toBe(on.length * ROWS);
      // The next minute none is due.
      expect(await scanDueSchedules({ meta: s.meta, manager: s.manager, now: () => Date.now() + 60_000, enqueue: () => Promise.reject(new Error('nothing is due')) })).toEqual({ rulesDue: 0, runsStarted: 0, capped: 0 });
      await drain();
      expect(await marks()).toEqual(each(on.filter((key) => key !== FAILS)));
      const failed = await s.meta.db.selectFrom('adminium_automation_runs').innerJoin('adminium_automations', 'adminium_automations.id', 'adminium_automation_runs.automationId').select('adminium_automations.templateKey as key').where('adminium_automation_runs.status', '=', 'failed').execute();
      expect(failed.map((run) => run.key)).toEqual([FAILS, FAILS, FAILS]);
    }, 240_000);

    it('those of a part that was off start once it is on, and no other starts again', async () => {
      const flipped = await s.send('owner', 'PUT', '/api/v1/apps/yard/parts/late', { on: true });
      expect(flipped.statusCode, flipped.body).toBe(200);
      expect((await listed())[63]!.managed.part).toMatchObject({ on: true });
      expect(await s.tick()).toBe(LATE.length * ROWS);
      await drain();
      expect(await marks()).toEqual(each(KEYS.filter((key) => key !== FAILS)));
    }, 240_000);

    it('an update rewrites them all but the one the owner changed', async () => {
      const mine = (await listed())[40]!;
      expect(said(await s.send('owner', 'PATCH', `/api/v1/automations/${mine.id}`, { name: 'My own' }))).toBe('ok');
      const tarball = packageTarball({ 'manifest.json': JSON.stringify(yard('0.1.1', ', as updated')), 'staff/index.html': '<!doctype html><html><body></body></html>' });
      const staged = await s.app.inject({ method: 'POST', url: `/api/v1/apps/upload?expectedSha512=${encodeURIComponent(sha512Integrity(tarball))}`, headers: { cookie: s.cookie['owner']!, 'content-type': 'application/octet-stream' }, payload: Buffer.from(tarball) });
      expect(staged.statusCode, staged.body).toBe(200);
      const updated = await s.send('owner', 'POST', '/api/v1/apps/yard/update', {});
      expect(updated.statusCode, updated.body).toBe(200);
      const after = await listed();
      expect(after).toHaveLength(64);
      expect(after[40]).toMatchObject({ id: mine.id, name: 'My own', managed: { edited: true } });
      expect(after.filter((rule) => rule.id !== mine.id).every((rule) => rule.name.endsWith(', as updated') && !rule.managed.edited)).toBe(true);
    }, 240_000);
  });
}
