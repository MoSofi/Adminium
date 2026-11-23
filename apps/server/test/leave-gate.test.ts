// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A LEAVE TABLE HAS ONE DOOR, on SQLite, Postgres and MySQL.
 *
 * The app's sample loads and comes out again. A signed-in person's single
 * create of a request reaches the leave save, which is not built yet, so it
 * answers 501 and writes nothing. Every other way of writing a request or a
 * kept row is refused by name, whoever asks, the Super Admin included. And a
 * hand-over moves none of them.
 */
import { LEAVE_DECIDED } from '@adminium/manifest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { leaveManifest, leaveTables, refOf, type Doc } from '../../../packages/manifest/test/leave-fixture.js';
import { handRowsOver } from '../src/crud/rows-naming.js';
import { withoutReadOnly, type TableRules } from '../src/crud/column-rules.js';
import type { WriteContext, WriteOrigin } from '../src/crud/write-context.js';
import { refuseLeaveWrite, type LeaveGateTarget } from '../src/leave/gate.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

const KEPT_ID = 'main.kept';
const model = { tables: [{ id: 'main.requests', leave: { version: 1, tables: { leaveDays: KEPT_ID } } }] } as unknown as NonNullable<LeaveGateTarget['view']>['model'];
const request: LeaveGateTarget = { table: { id: 'main.requests', table: { leave: { version: 1, tables: { leaveDays: KEPT_ID } } as never } }, view: { model } };
const kept: LeaveGateTarget = { table: { id: KEPT_ID, table: {} }, view: { model } };
const plain: LeaveGateTarget = { table: { id: 'main.other', table: {} }, view: { model } };
const by = (origin: WriteOrigin, kind: 'user' | 'api-key' = 'user', stamps?: 'left-out'): Pick<WriteContext, 'origin' | 'stamps' | 'actor'> => ({ origin, stamps, actor: { kind, id: 'u1', label: 'U' } });
const answer = (run: () => void): string => {
  try {
    run();
    return 'through';
  } catch (error) {
    return (error as { code?: string }).code ?? 'threw';
  }
};

describe('the gate, door by door', () => {
  it('leaves every other table alone', () => {
    for (const origin of ['dashboard', 'bulk', 'undo', 'public', 'automation', 'import', 'hook', 'action', 'ledger', 'payment'] as const) expect(answer(() => refuseLeaveWrite(plain, by(origin), 'other', false))).toBe('through');
  });

  it('lets through the leave door and an app\'s own rows, on a request and on a kept table', () => {
    for (const target of [request, kept]) {
      expect(answer(() => refuseLeaveWrite(target, by('leave'), 'other', false))).toBe('through');
      expect(answer(() => refuseLeaveWrite(target, by('import'), 'other', false))).toBe('through');
    }
  });

  it('refuses a person\'s file, and every other origin', () => {
    for (const target of [request, kept]) {
      expect(answer(() => refuseLeaveWrite(target, by('import', 'user', 'left-out'), 'other', false))).toBe('LEAVE_DOOR_ONLY');
      for (const origin of ['dashboard', 'bulk', 'undo', 'public', 'automation', 'hook', 'action', 'ledger', 'payment'] as const) {
        expect(answer(() => refuseLeaveWrite(target, by(origin), 'other', true)), origin).toBe('LEAVE_DOOR_ONLY');
      }
    }
  });

  it('takes a person\'s single create of a request only, and only once the save is there', () => {
    expect(answer(() => refuseLeaveWrite(request, by('dashboard'), 'single-create', false))).toBe('RULE_NOT_BUILT');
    expect(answer(() => refuseLeaveWrite(request, by('dashboard'), 'single-create', true))).toBe('through');
    // Not a key, nor a kept table, nor any other origin.
    expect(answer(() => refuseLeaveWrite(request, by('dashboard', 'api-key'), 'single-create', true))).toBe('LEAVE_DOOR_ONLY');
    expect(answer(() => refuseLeaveWrite(kept, by('dashboard'), 'single-create', true))).toBe('LEAVE_DOOR_ONLY');
    for (const origin of ['bulk', 'public', 'automation', 'action'] as const) expect(answer(() => refuseLeaveWrite(request, by(origin), 'single-create', true)), origin).toBe('LEAVE_DOOR_ONLY');
  });
});

describe('what a client sends for a decided column', () => {
  const rules = { leave: { version: 1 } } as unknown as TableRules;
  const sent = Object.fromEntries([...LEAVE_DECIDED.map((column) => [column, 'sent']), ['first_day', '2026-12-01']]);

  it('is dropped from every writer but history and the door', () => {
    for (const origin of ['dashboard', 'bulk', 'public', 'automation', 'action'] as const) expect(withoutReadOnly(rules, sent, origin)).toEqual({ first_day: '2026-12-01' });
    expect(withoutReadOnly(rules, sent, 'import', 'left-out')).toEqual({ first_day: '2026-12-01' });
  });

  it('is kept by an app\'s sample rows, an undo and the door', () => {
    expect(withoutReadOnly(rules, sent, 'import')).toEqual(sent);
    expect(withoutReadOnly(rules, sent, 'undo')).toEqual(sent);
    expect(withoutReadOnly(rules, sent, 'leave')).toEqual(sent);
  });
});

const person = { '@person': 'pat' };
const SAMPLE = {
  format: 'adminium.sample/1',
  app: 'people',
  tables: [
    {
      ref: 'leave_requests',
      rows: [
        { id: 1, employee_id: '1', person_user_id: person, leave_type_id: '1', first_day: '2026-11-02', last_day: '2026-11-03', status: 'approved', step: 1, units: 2000 },
        { id: 2, employee_id: '1', person_user_id: person, leave_type_id: '1', first_day: '2026-11-09', last_day: '2026-11-09', status: 'declined', step: 1, units: 1000 },
        { id: 3, employee_id: '1', person_user_id: person, leave_type_id: '1', first_day: '2026-11-16', last_day: '2026-11-16', status: 'closed', step: 1, units: 1000 },
      ],
    },
    { ref: 'leave_days', rows: [{ id: 1, request_id: '1', employee_id: '1', person_user_id: person, leave_type_id: '1', day: '2026-11-02', part: 'am', units: 500, live: 1, state: 'approved', kind: 'leave' }] },
    { ref: 'covers', rows: [{ id: 1, for_user_id: person, cover_user_id: person, from_day: '2026-11-02', to_day: '2026-11-03' }] },
  ],
};

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a leave table's one door [${dialect}]`, () => {
    let s: WholeServer;
    const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
    const count = async (ref: string): Promise<number> => Number((await s.rows(`SELECT COUNT(*) AS n FROM ${real(ref)}`))[0]!['n']);
    const url = (ref: string, rest = '') => `/api/v1/data/${s.connectionId}/${s.t(ref)}${rest}`;
    const code = (reply: { body: string }): string | undefined => (JSON.parse(reply.body) as { error?: { code?: string } }).error?.code;
    const refused = (reply: { statusCode: number; body: string }) => {
      expect(reply.statusCode, reply.body).toBe(403);
      expect(code(reply), reply.body).toBe('LEAVE_DOOR_ONLY');
    };
    const roles = [{ key: 'staff', name: 'Staff', permissions: ['table:@leave_requests:read', 'table:@leave_requests:create', 'table:@leave_days:read', 'table:@covers:read', 'page:@people-leave:view'] }];
    const withCovers = leaveTables().map((table): Doc => (table['ref'] === refOf('covers') ? { ...table, belongs: [{ column: 'for_user_id' }, { column: 'cover_user_id', set: 'anyone' }] } : table));

    beforeAll(async () => {
      const manifest = leaveManifest({ tables: withCovers, roles, extra: { sampleData: { file: 'seeds/leave.json', people: [{ key: 'pat', name: 'Pat Sample', role: 'staff' }] } } });
      s = await wholeServer(dialect, manifest, { people: { ana: ['staff'], sam: ['staff'] }, files: { 'seeds/leave.json': JSON.stringify(SAMPLE) } });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('loads the app\'s sample, in every state it holds', async () => {
      const queued = await s.send('owner', 'POST', '/api/v1/apps/people/sample-data', {});
      expect(said(queued), queued.body).toBe('ok');
      await s.jobs();
      expect(await count('leave_requests')).toBe(3);
      expect(await count('leave_days')).toBe(1);
      expect(await count('covers')).toBe(1);
      expect((await s.rows(`SELECT status FROM ${real('leave_requests')} ORDER BY id`)).map((row) => row['status'])).toEqual(['approved', 'declined', 'closed']);
    });

    it('answers a person\'s single create with 501, and writes nothing', async () => {
      for (const who of ['ana', 'owner']) {
        const reply = await s.make(who, 'leave_requests', { employee_id: '1', leave_type_id: '1', first_day: '2026-12-01', last_day: '2026-12-01', status: 'approved', units: 1 });
        expect(reply.statusCode, reply.body).toBe(501);
        expect(code(reply)).toBe('RULE_NOT_BUILT');
      }
      // A quote of one, and a row at a time, come to the same save.
      const values = { employee_id: '1', leave_type_id: '1', first_day: '2026-12-01', last_day: '2026-12-01' };
      const quote = await s.send('ana', 'POST', url('leave_requests', '/dry-run'), { values });
      expect(quote.statusCode, quote.body).toBe(501);
      const oneByOne = await s.send('ana', 'POST', url('leave_requests', '/one-by-one'), { creates: [values] });
      expect(JSON.stringify(oneByOne.json()), oneByOne.body).toContain('RULE_NOT_BUILT');
      expect(await count('leave_requests')).toBe(3);
    });

    it('refuses every other write of a request, the Super Admin\'s too', async () => {
      refused(await s.change('owner', 'leave_requests', 1, { first_day: '2026-11-03' }));
      refused(await s.send('owner', 'DELETE', url('leave_requests', '/1')));
      refused(await s.send('owner', 'POST', url('leave_requests', '/bulk'), { action: 'delete', ids: [1] }));
      refused(await s.send('owner', 'POST', url('leave_requests', '/bulk'), { action: 'update', ids: [1], values: { first_day: '2026-11-03' } }));
      const changes = await s.send('owner', 'POST', url('leave_requests', '/one-by-one'), { ids: [1], values: { first_day: '2026-11-03' } });
      expect(JSON.stringify(changes.json()), changes.body).toContain('LEAVE_DOOR_ONLY');
      expect((await s.rows(`SELECT first_day FROM ${real('leave_requests')} WHERE id = 1`)).map((row) => String(row['first_day']).slice(0, 10) !== '2026-11-03')).toEqual([true]);
      expect(await count('leave_requests')).toBe(3);
    });

    it('refuses every write of a kept table', async () => {
      refused(await s.make('owner', refOf('leaveDays'), { employee_id: '1', day: '2026-12-02', part: 'am', units: 500, live: 1 }));
      refused(await s.change('owner', refOf('leaveDays'), 1, { units: 1 }));
      refused(await s.send('owner', 'DELETE', url(refOf('leaveDays'), '/1')));
      refused(await s.make('owner', refOf('covers'), { for_user_id: s.ids['ana'], cover_user_id: s.ids['sam'], from_day: '2026-12-01', to_day: '2026-12-02' }));
      expect(await count('leave_days')).toBe(1);
      expect(await count('covers')).toBe(1);
    });

    it('moves none of them in a hand-over, a cover included', async () => {
      const pat = String((await s.rows(`SELECT person_user_id AS who FROM ${real('leave_requests')} WHERE id = 1`))[0]!['who']);
      const moved = await handRowsOver(s.meta, s.manager, pat, s.ids['sam']!);
      expect(moved.total).toBe(0);
      expect(String((await s.rows(`SELECT for_user_id AS who FROM ${real('covers')}`))[0]!['who'])).toBe(pat);
      expect(String((await s.rows(`SELECT person_user_id AS who FROM ${real('leave_days')}`))[0]!['who'])).toBe(pat);
    });

    it('takes the sample out again, a row changed since included', async () => {
      await s.rows(`UPDATE ${real('leave_days')} SET units = 250 WHERE id = 1`);
      const removed = await s.send('owner', 'POST', '/api/v1/apps/people/sample-data/remove', { keepChanged: false });
      expect(said(removed), removed.body).toBe('ok');
      expect(await count('leave_requests')).toBe(0);
      expect(await count('leave_days')).toBe(0);
      expect(await count('covers')).toBe(0);
    });
  });
}
