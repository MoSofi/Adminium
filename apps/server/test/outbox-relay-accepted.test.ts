// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The relay-accepted stamp, on the row a message was sent for, on every
 * engine: only that message, once, and taken back by a bounce.
 */
import { WORD_FLOORS } from '@adminium/manifest';
import { appOutboxesRepo } from '@adminium/meta';
import type { Kysely } from 'kysely';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import { bindWriteValue } from '../src/crud/write-values.js';
import { loadSnapshotView } from '../src/data-io/snapshot-view.js';
import type { EmailSendReport } from '../src/email/send.js';
import { judgeMove } from '../src/outbox/moves.js';
import type { LiveOutbox } from '../src/outbox/producers.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

const id = { ref: 'id', type: 'int', role: 'pk' };
const SENT = Date.parse('2026-03-04T05:06:07.000Z');

const manifest = {
  kind: 'app',
  manifestVersion: 1,
  key: 'staffapp',
  name: 'Staff',
  version: '1.0.0',
  publisher: { id: 'local', name: 'Made here' },
  license: 'AGPL-3.0-only',
  description: { key: 'd', fallback: 'Staff.' },
  categories: ['operations'],
  compatibility: { minAdminiumVersion: WORD_FLOORS['outbox.relayAcceptedAt'] },
  requiredSchema: {
    prefixed: true,
    tables: [
      { ref: 'people', keyField: 'email', columns: [id, { ref: 'email', type: 'text', maxLength: 254, nullable: true }] },
      {
        ref: 'messages',
        columns: [
          id,
          { ref: 'kind', type: 'enum', enum: ['notice'] },
          { ref: 'status', type: 'enum', enum: ['queued', 'sent', 'failed', 'skipped'], default: 'queued' },
          { ref: 'to_address', type: 'text', maxLength: 254 },
          { ref: 'error', type: 'text', maxLength: 500, nullable: true },
          { ref: 'person_id', type: 'fk', references: 'people', nullable: true },
          { ref: 'sent_at', type: 'timestamptz', nullable: true },
          { ref: 'accepted_at', type: 'timestamptz', nullable: true },
        ],
      },
    ],
  },
  outbox: {
    table: 'messages',
    columns: { kind: 'kind', status: 'status', to: 'to_address', error: 'error', sentAt: 'sent_at', relayAcceptedAt: 'accepted_at' },
    recipient: { via: 'person_id', table: 'people', email: 'email' },
    kinds: { notice: 'staffapp-notice' },
    classes: { notice: 'service' },
  },
  emailTemplates: [{ key: 'staffapp-notice', name: 'Notice', locales: { 'en-US': { subject: 'A notice', blocks: [{ block: 'email.text', data: { text: 'Hello.' } }] } } }],
  pages: [{ ref: 'staff-people', template: 'page-crud', title: { key: 't', fallback: 'People' }, nav: { group: 'library', icon: 'list', order: 1 }, bindings: { rows: 'people' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
};

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`the relay-accepted stamp [${dialect}]`, () => {
    let s: WholeServer;
    const quoted = (): string => {
      const [schema, name] = s.t('messages').includes('.') ? s.t('messages').split('.') : [null, s.t('messages')];
      return dialect === 'postgres' ? `"${schema!}"."${name!}"` : name!;
    };
    /** A message as the sender leaves it: only Adminium moves a status, so the move is made under the door. */
    const message = async (status: 'sent' | 'failed' = 'sent'): Promise<number> => {
      const res = await s.make('owner', 'messages', { kind: 'notice', to_address: 'ava@hill.dev' });
      expect(said(res), res.body).toBe('ok');
      const key = Number((res.json() as { data: { id: unknown } }).data.id);
      const handle = await s.manager.data(s.connectionId);
      const column = (await loadSnapshotView(s.meta, s.connectionId)).table(s.t('messages')).columns.get('sent_at')!;
      const sentAt = bindWriteValue(column, new Date(SENT).toISOString(), handle.dialect);
      await (handle.db as unknown as Kysely<Record<string, Record<string, unknown>>>).updateTable(s.t('messages')).set({ status, sent_at: sentAt }).where('id', '=', key).execute();
      return key;
    };
    const row = async (key: number): Promise<Record<string, unknown>> => (await s.rows(`SELECT status, accepted_at, error FROM ${quoted()} WHERE id = ${String(key)}`))[0]!;
    const report = (key: number, sentAt: number | null = SENT): EmailSendReport => ({ app: 'staffapp', connectionId: s.connectionId, table: s.t('messages'), pk: { id: key }, ...(sentAt === null ? {} : { sentAt }) });
    // A SQLite source keeps a moment as the server's wall time, which reads back as local.
    const stamp = (value: unknown): number => (value instanceof Date ? value.getTime() : Date.parse(String(value).replace(' ', 'T')));

    beforeAll(async () => {
      s = await wholeServer(dialect, manifest, {});
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('stamps the message the relay took, and a repeat moves nothing', async () => {
      const key = await message();
      await s.app.outboxSender.markRelayAccepted(report(key), SENT + 2_000);
      const first = (await row(key))['accepted_at'];
      expect(first).not.toBeNull();
      expect(Math.abs(stamp(first) - (SENT + 2_000))).toBeLessThan(1_000);
      await s.app.outboxSender.markRelayAccepted(report(key), SENT + 90_000);
      expect(stamp((await row(key))['accepted_at'])).toBe(stamp(first));
    });

    it('never lands a late stamp on a later send of the row', async () => {
      const key = await message();
      await s.app.outboxSender.markRelayAccepted(report(key, SENT - 60_000), SENT);
      expect((await row(key))['accepted_at']).toBeNull();
    });

    it('stamps no row that is not sent', async () => {
      const key = await message('failed');
      await s.app.outboxSender.markRelayAccepted(report(key), SENT);
      expect((await row(key))['accepted_at']).toBeNull();
    });

    it('stamps nothing for a report with no moment to tell the message by', async () => {
      const key = await message();
      await s.app.outboxSender.markRelayAccepted(report(key, null), SENT);
      expect((await row(key))['accepted_at']).toBeNull();
    });

    it('cannot be written by hand, even by the Super Admin', async () => {
      const stamp = new Date(SENT).toISOString();
      const made = await s.make('owner', 'messages', { kind: 'notice', to_address: 'ava@hill.dev', accepted_at: stamp });
      expect(said(made), made.body).toBe('409 STATE_MOVE_REFUSED');
      expect(made.body).toContain('accepted_at');
      const queued = await s.make('owner', 'messages', { kind: 'notice', to_address: 'ava@hill.dev' });
      expect(said(queued), queued.body).toBe('ok');
      const key = Number((queued.json() as { data: { id: unknown } }).data.id);
      const changed = await s.change('owner', 'messages', key, { accepted_at: stamp });
      expect(said(changed), changed.body).toBe('409 STATE_MOVE_REFUSED');
      expect(changed.body).toContain('accepted_at');
      expect((await row(key))['accepted_at']).toBeNull();
    });

    it('takes no stamp from an imported file, and an undo puts back what the row held', async () => {
      const stored = (await appOutboxesRepo(s.meta).findOnConnection('staffapp', s.connectionId))!;
      const box = { appKey: 'staffapp', connectionId: s.connectionId, definition: JSON.parse(stored.definition), row: stored } as LiveOutbox;
      const view = await loadSnapshotView(s.meta, s.connectionId);
      const handle = await s.manager.data(s.connectionId);
      const target = { connectionId: s.connectionId, view, table: view.table(s.t('messages')), db: handle.db, dialect: handle.dialect };
      const judged = async (origin: 'import' | 'undo'): Promise<Record<string, unknown>> => {
        const values: Record<string, unknown> = { kind: 'notice', status: 'sent', to_address: 'ava@hill.dev', sent_at: new Date(SENT).toISOString(), accepted_at: new Date(SENT).toISOString() };
        await judgeMove(box, { action: 'create', values, record: null, context: { origin }, target } as never, { meta: s.meta, now: () => SENT });
        return values;
      };
      expect(await judged('import')).not.toHaveProperty('accepted_at');
      expect(await judged('undo')).toHaveProperty('accepted_at');
    });

    it('loses the stamp to a bounce', async () => {
      const key = await message();
      await s.app.outboxSender.markRelayAccepted(report(key), SENT);
      expect((await row(key))['accepted_at']).not.toBeNull();
      await s.app.outboxSender.markUndelivered(report(key), new Error('550 5.1.1 mailbox unavailable'));
      expect(await row(key)).toMatchObject({ status: 'failed', accepted_at: null });
    });
  });
}
