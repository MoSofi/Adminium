// SPDX-License-Identifier: MIT
/**
 * Tickets that took a show's new door time and kept the old evening before it
 * (written so before 0.4.11), put right once, before the reminders that go by
 * that evening are looked at. On SQLite, Postgres and MySQL, through an app
 * installed by the real installer and the server's own minute pass.
 */
import { settingsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { CHUNK } from '../src/crud/followed-moments-right.js';
import { gigs } from './gigs.helpers.js';
import { LEGS, said, wholeServer, type WholeServer } from './whole-server.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.10' }));

type Row = Record<string, unknown>;

const NOW = Date.parse('2027-05-01T12:00:00.000Z');
const DOORS = '2027-05-20T18:00:00.000Z';
const EVE = '2027-05-19T18:00:00.000Z';
/** Six on that evening, on the venue's clock: this server's, as nobody set another. */
const DUE = new Date(2027, 4, 19, 18).toISOString();
const OLD = '2027-05-09T18:00:00.000Z';
const OVER = '2027-04-10T18:00:00.000Z';

/** The shows and tickets, with buyers and a reminder at six on the evening before. */
function withReminder(): Row {
  const base = gigs() as { requiredSchema: { tables: { ref: string; columns: Row[] }[] } };
  const id = { ref: 'id', type: 'int', role: 'pk' };
  const fk = (ref: string, references: string) => ({ ref, type: 'fk', references, nullable: true });
  const text = (ref: string, maxLength: number) => ({ ref, type: 'text', maxLength, nullable: true });
  const tables = base.requiredSchema.tables;
  tables.find((table) => table.ref === 'tickets')!.columns.push(fk('buyer_id', 'buyers'), { ref: 'status', type: 'enum', enum: ['held', 'paid', 'cancelled'], default: 'held' });
  tables.unshift({ ref: 'buyers', columns: [id, text('email', 254), text('name', 80)] }, { ref: 'settings', columns: [id, text('name', 80)] });
  tables.push({
    ref: 'messages',
    columns: [
      id,
      { ref: 'kind', type: 'enum', enum: ['tomorrow'] },
      { ref: 'status', type: 'enum', enum: ['held', 'queued', 'sent', 'failed', 'skipped'], default: 'queued' },
      text('to_address', 254),
      fk('buyer_id', 'buyers'),
      fk('ticket_id', 'tickets'),
      text('skip_reason', 24),
      { ref: 'due', type: 'timestamptz', nullable: true },
      { ref: 'sent_at', type: 'timestamptz', nullable: true },
      text('error', 200),
    ],
  });
  return {
    ...base,
    outbox: {
      table: 'messages',
      columns: { kind: 'kind', status: 'status', to: 'to_address', due: 'due', sentAt: 'sent_at', error: 'error', skipReason: 'skip_reason' },
      links: { buyer: 'buyer_id', ticket: 'ticket_id' },
      recipient: { via: 'buyer_id', table: 'buyers', email: 'email', name: 'name' },
      settings: { table: 'settings', name: 'name' },
      kinds: { tomorrow: 'gig-tomorrow' },
      classes: { tomorrow: 'service' },
      producers: [{ kind: 'tomorrow', link: 'ticket_id', onChange: { table: 'tickets', column: 'status', to: ['paid'] }, due: { date: 'eve_at', days: 0, at: '18:00' }, dropWhen: [{ column: 'status', in: ['cancelled'], reason: 'no-longer-needed' }] }],
    },
    emailTemplates: [{ key: 'gig-tomorrow', name: 'Tomorrow', locales: { 'en-US': { subject: 'Tomorrow', blocks: [{ block: 'email.text', data: { text: 'See you tomorrow.' } }] } } }],
  };
}

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`the evening before, left behind a show that moved, on ${dialect}`, () => {
    let s: WholeServer;
    // MySQL keeps an app's times without a zone, on this server's clock.
    const spelled = (iso: string): string => {
      if (dialect !== 'mysql') return iso;
      const time = new Date(iso);
      return new Date(time.getTime() - time.getTimezoneOffset() * 60_000).toISOString().slice(0, 19).replace('T', ' ');
    };
    const at = (value: unknown): string | null => (value === null ? null : new Date(String(value)).toISOString());
    const read = async (ref: string, key: number): Promise<Row> => ((await s.get('owner', `/api/v1/data/${s.connectionId}/${s.t(ref)}/${String(key)}`)).json() as { data: Row }).data;
    const eve = async (key: number) => at((await read('tickets', key))['eve_at']);
    const mails = async (): Promise<unknown[][]> => {
      const rows = await s.rows('SELECT id, ticket_id, status FROM gig_messages ORDER BY ticket_id, id');
      const out: unknown[][] = [];
      for (const row of rows) out.push([Number(row['ticket_id']), row['status'], at((await read('messages', Number(row['id'])))['due'])]);
      return out;
    };
    const scan = (now: number) => (s.app as unknown as { outbox: { scan(now: number): Promise<number> } }).outbox.scan(now);
    const MANY = CHUNK + 3;

    beforeAll(async () => {
      s = await wholeServer(dialect, withReminder(), {});
      expect(said(await s.make('owner', 'buyers', { id: 1, email: 'ava@guests.example', name: 'Ava' }))).toBe('ok');
      expect(said(await s.make('owner', 'shows', { id: 1, name: 'To come', doors_at: DOORS }))).toBe('ok');
      expect(said(await s.make('owner', 'shows', { id: 2, name: 'Over', doors_at: OVER }))).toBe('ok');
      for (const [key, show] of [[1, 1], [2, 1], [3, 1], [4, 2]]) {
        expect(said(await s.make('owner', 'tickets', { id: key, show_id: show, buyer_id: 1 }))).toBe('ok');
        if (key !== 3) expect(said(await s.change('owner', 'tickets', key, { status: 'paid' }))).toBe('ok');
      }
      await s.rows(`INSERT INTO gig_tickets (id, show_id, places, doors_at, eve_at, status) SELECT 1000 + a.n * 100 + b.n * 10 + c.n, 1, 1, t.doors_at, t.eve_at, 'held' FROM ${['a', 'b', 'c'].map((name) => `(${Array.from({ length: 10 }, (_ten, i) => `SELECT ${String(i)} AS n`).join(' UNION ALL ')}) ${name}`).join(', ')}, gig_tickets t WHERE t.id = 3 AND a.n * 100 + b.n * 10 + c.n < ${String(MANY)}`);
      // As the older release left them: the new doors, and the evening before the old ones. The first ticket's reminder went out already.
      await s.rows(`UPDATE gig_tickets SET eve_at = '${spelled(OLD)}' WHERE id <> 3`);
      await s.rows(`UPDATE gig_messages SET due = '${spelled(OLD)}'`);
      await s.rows(`UPDATE gig_messages SET status = 'sent', sent_at = '${spelled(OLD)}' WHERE ticket_id = 1`);
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });

    it('puts right the tickets of a show still to come, and times what waits by them again', async () => {
      expect(await eve(2)).toBe(OLD);
      await scan(NOW);
      for (const key of [1, 2, 3, 1000, 999 + MANY]) expect(await eve(key), String(key)).toBe(EVE);
      expect(await s.rows('SELECT COUNT(*) AS n FROM gig_tickets WHERE show_id = 1 GROUP BY eve_at')).toHaveLength(1);
      // A show that is over keeps what its tickets say.
      expect(await eve(4)).toBe(OLD);
      // Waiting: on the new evening. Sent: on record, and not again.
      expect((await mails()).filter((row) => row[0] !== 4)).toEqual([[1, 'sent', OLD], [2, 'queued', DUE]]);
      await scan(NOW + 60_000);
      expect((await mails()).filter((row) => row[0] === 1)).toEqual([[1, 'sent', OLD]]);
    });

    it('looks once', async () => {
      expect(await settingsRepo(s.meta).get('apps.followedMomentsRight')).toEqual([s.connectionId]);
      await s.rows(`UPDATE gig_tickets SET eve_at = '${spelled(OLD)}' WHERE id = 2`);
      await scan(NOW + 2 * 3_600_000);
      expect(await eve(2)).toBe(OLD);
    });
  });
}
