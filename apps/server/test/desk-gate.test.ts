// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A DESK HAS ONE DOOR, on SQLite, Postgres and MySQL.
 *
 * The app installs with its `desk` word stored against the tables' real
 * names. Its sample loads and comes out again. Every other way of writing a
 * ticket or a row kept with it is refused by name, whoever asks, the Super
 * Admin included; the desk's own lists stay the staff's to edit.
 */
import { overridesRepo } from '@adminium/meta';
import { DESK_KEPT_KEYS, DESK_SETUP_KEYS } from '@adminium/manifest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { deskManifest, refOf } from '../../../packages/manifest/test/ticket-desk-fixture.js';
import type { WriteContext, WriteOrigin } from '../src/crud/write-context.js';
import { refuseDeskWrite, type DeskGateTarget } from '../src/desk/gate.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

const MESSAGES = 'main.messages';
const rule = { version: 1 as const, tables: { messages: MESSAGES } as never };
const model = { tables: [{ id: 'main.tickets', desk: rule }] } as unknown as NonNullable<NonNullable<DeskGateTarget['view']>['model']>;
const ticket: DeskGateTarget = { table: { id: 'main.tickets', table: { desk: rule } }, view: { model } };
const kept: DeskGateTarget = { table: { id: MESSAGES, table: {} }, view: { model } };
const plain: DeskGateTarget = { table: { id: 'main.tags', table: {} }, view: { model } };
const by = (origin: WriteOrigin, stamps?: 'left-out'): Pick<WriteContext, 'origin' | 'stamps'> => ({ origin, stamps });
const answer = (run: () => void): string => {
  try {
    run();
    return 'through';
  } catch (error) {
    return (error as { code?: string }).code ?? 'threw';
  }
};
const EVERY_OTHER = ['dashboard', 'bulk', 'undo', 'public', 'automation', 'hook', 'action', 'ledger', 'payment', 'leave'] as const;

describe('the gate, door by door', () => {
  it('leaves every other table alone, the desk\'s own lists included', () => {
    for (const origin of [...EVERY_OTHER, 'import', 'desk'] as const) expect(answer(() => refuseDeskWrite(plain, by(origin)))).toBe('through');
  });

  it("lets through the desk door and an app's own rows, on a ticket and on a kept table", () => {
    for (const target of [ticket, kept]) {
      expect(answer(() => refuseDeskWrite(target, by('desk')))).toBe('through');
      expect(answer(() => refuseDeskWrite(target, by('import')))).toBe('through');
    }
  });

  it("refuses a person's file, and every other origin", () => {
    for (const target of [ticket, kept]) {
      expect(answer(() => refuseDeskWrite(target, by('import', 'left-out')))).toBe('DESK_DOOR_ONLY');
      for (const origin of EVERY_OTHER) expect(answer(() => refuseDeskWrite(target, by(origin))), origin).toBe('DESK_DOOR_ONLY');
    }
  });
});

const SAMPLE = {
  format: 'adminium.sample/1',
  app: 'helpdesk',
  tables: [
    {
      ref: 'tickets',
      rows: [
        { id: 1, code: 'T-1', subject: 'The printer jams', state: 'open', priority: 'normal' },
        { id: 2, code: 'T-2', subject: 'A refund', state: 'solved', priority: 'high' },
      ],
    },
    { ref: 'ticket_messages', rows: [{ id: 1, ticket_id: '1', body: 'It jams on every page.' }] },
    { ref: 'customers', rows: [{ id: 1, name: 'Robin', email: 'robin@example.com' }] },
    { ref: 'tags', rows: [{ id: 1, name: 'printer' }] },
  ],
};

for (const [dialect, available] of LEGS) {
  describe.skipIf(!available)(`a desk's one door [${dialect}]`, () => {
    let s: WholeServer;
    const real = (ref: string): string => s.t(ref).slice(s.t(ref).lastIndexOf('.') + 1);
    const count = async (ref: string): Promise<number> => Number((await s.rows(`SELECT COUNT(*) AS n FROM ${real(ref)}`))[0]!['n']);
    const url = (ref: string, rest = '') => `/api/v1/data/${s.connectionId}/${s.t(ref)}${rest}`;
    const code = (reply: { body: string }): string | undefined => (JSON.parse(reply.body) as { error?: { code?: string } }).error?.code;
    const refused = (reply: { statusCode: number; body: string }) => {
      expect(reply.statusCode, reply.body).toBe(403);
      expect(code(reply), reply.body).toBe('DESK_DOOR_ONLY');
    };

    beforeAll(async () => {
      const manifest = deskManifest({ extra: { sampleData: { file: 'seeds/desk.json' } } });
      s = await wholeServer(dialect, manifest, { people: { ana: ['agent'] }, files: { 'seeds/desk.json': JSON.stringify(SAMPLE) } });
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it("stores the desk word against the tables' real names", async () => {
      const stored = (await overridesRepo(s.meta).listForConnection(s.connectionId)).filter((row) => row.op === 'table.desk');
      expect(stored.map((row) => row.tableName)).toEqual([s.t('tickets')]);
      const tables = (stored[0]!.value as { tables: Record<string, string> }).tables;
      for (const key of [...DESK_SETUP_KEYS, ...DESK_KEPT_KEYS]) expect(tables[key], key).toBe(s.t(refOf(key)));
    });

    it("loads the app's sample, in every state it holds", async () => {
      const queued = await s.send('owner', 'POST', '/api/v1/apps/helpdesk/sample-data', {});
      expect(said(queued), queued.body).toBe('ok');
      await s.jobs();
      expect(await count('tickets')).toBe(2);
      expect(await count('ticket_messages')).toBe(1);
      expect(await count('customers')).toBe(1);
      expect((await s.rows(`SELECT state FROM ${real('tickets')} ORDER BY id`)).map((row) => row['state'])).toEqual(['open', 'solved']);
    });

    it("refuses every write of a ticket, the Super Admin's too", async () => {
      refused(await s.make('owner', 'tickets', { code: 'T-3', subject: 'Made by hand' }));
      refused(await s.change('owner', 'tickets', 1, { state: 'closed' }));
      // A ticket's thread points at it, and still nobody is asked to confirm a delete that will not happen: refused at once, a dry run too.
      refused(await s.send('owner', 'DELETE', url('tickets', '/1')));
      refused(await s.send('owner', 'DELETE', url('tickets', '/1?dryRun=true')));
      refused(await s.send('owner', 'DELETE', url('tickets', '/1?confirm=true')));
      refused(await s.send('owner', 'POST', url('tickets', '/bulk'), { action: 'delete', ids: [1] }));
      refused(await s.send('owner', 'POST', url('tickets', '/bulk'), { action: 'update', ids: [1], values: { subject: 'Changed' } }));
      const changes = await s.send('owner', 'POST', url('tickets', '/one-by-one'), { ids: [1], values: { subject: 'Changed' } });
      expect(JSON.stringify(changes.json()), changes.body).toContain('DESK_DOOR_ONLY');
      const creates = await s.send('owner', 'POST', url('tickets', '/one-by-one'), { creates: [{ code: 'T-4', subject: 'Made by hand' }] });
      expect(JSON.stringify(creates.json()), creates.body).toContain('DESK_DOOR_ONLY');
      expect((await s.rows(`SELECT state, subject FROM ${real('tickets')} WHERE id = 1`)).map((row) => [row['state'], row['subject']])).toEqual([['open', 'The printer jams']]);
      expect(await count('tickets')).toBe(2);
    });

    it('refuses every write of a kept table', async () => {
      refused(await s.make('owner', 'ticket_messages', { ticket_id: '1', body: 'Written by hand' }));
      refused(await s.change('owner', 'ticket_messages', 1, { body: 'Changed' }));
      refused(await s.send('owner', 'DELETE', url('ticket_messages', '/1')));
      refused(await s.make('owner', 'customers', { name: 'Sam', email: 'sam@example.com' }));
      refused(await s.change('owner', 'customers', 1, { email: 'someone@example.com' }));
      expect(await count('ticket_messages')).toBe(1);
      expect(await count('customers')).toBe(1);
    });

    it("leaves the desk's own lists to the staff's grants", async () => {
      const made = await s.make('ana', 'tags', { id: 2, name: 'refund' });
      expect(made.statusCode, made.body).toBe(201);
      expect(await count('tags')).toBe(2);
    });

    it('takes the sample out again', async () => {
      const removed = await s.send('owner', 'POST', '/api/v1/apps/helpdesk/sample-data/remove', { keepChanged: false });
      expect(said(removed), removed.body).toBe('ok');
      expect(await count('tickets')).toBe(0);
      expect(await count('ticket_messages')).toBe(0);
      expect(await count('customers')).toBe(0);
    });
  });
}
