// SPDX-License-Identifier: MIT
/**
 * Tickets that took a show's new door time and kept the old evening before it
 * (written so before 0.4.11), put right once, before the reminders that go by
 * that evening are looked at or sent. And a reminder of tomorrow, once
 * tomorrow has come. On SQLite, Postgres and MySQL, through an app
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
const OVER_EVE = '2027-04-09T18:00:00.000Z';

/** The shows and tickets, with buyers and a reminder at six on the evening before. */
function withReminder(): Row {
  const base = gigs() as { requiredSchema: { tables: { ref: string; columns: Row[] }[] } };
  const id = { ref: 'id', type: 'int', role: 'pk' };
  const fk = (ref: string, references: string) => ({ ref, type: 'fk', references, nullable: true });
  const text = (ref: string, maxLength: number) => ({ ref, type: 'text', maxLength, nullable: true });
  const tables = base.requiredSchema.tables;
  tables.find((table) => table.ref === 'tickets')!.columns.push(fk('buyer_id', 'buyers'), { ref: 'status', type: 'enum', enum: ['held', 'reserved', 'paid', 'cancelled'], default: 'held' });
  tables.unshift({ ref: 'buyers', columns: [id, text('email', 254), text('name', 80)] }, { ref: 'settings', columns: [id, text('name', 80)] });
  tables.push({
    ref: 'messages',
    columns: [
      id,
      { ref: 'kind', type: 'enum', enum: ['tomorrow', 'pay'] },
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
      kinds: { tomorrow: 'gig-tomorrow', pay: 'gig-tomorrow' },
      classes: { tomorrow: 'service', pay: 'service' },
      producers: [
        { kind: 'tomorrow', link: 'ticket_id', onChange: { table: 'tickets', column: 'status', to: ['paid'] }, due: { date: 'eve_at', days: 0, at: '18:00' }, dropWhen: [{ column: 'status', in: ['cancelled'], reason: 'no-longer-needed' }] },
        { kind: 'pay', link: 'ticket_id', onChange: { table: 'tickets', column: 'status', to: ['reserved'] }, due: { date: 'eve_at', days: 0, at: '18:00' }, dropWhen: [{ column: 'status', in: ['paid'], reason: 'paid' }] },
      ],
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
      const rows = await s.rows('SELECT id, ticket_id, status, skip_reason FROM gig_messages ORDER BY ticket_id, id');
      const out: unknown[][] = [];
      for (const row of rows) out.push([Number(row['ticket_id']), row['skip_reason'] ?? row['status'], at((await read('messages', Number(row['id'])))['due'])]);
      return out;
    };
    const scan = (now: number) => (s.app as unknown as { outbox: { scan(now: number): Promise<number> } }).outbox.scan(now);
    const sweep = (now: number) => (s.app as unknown as { outboxSender: { sweep(now: number): Promise<number> } }).outboxSender.sweep(now);
    const MANY = CHUNK + 3;

    beforeAll(async () => {
      s = await wholeServer(dialect, withReminder(), { smtp: true });
      expect(said(await s.make('owner', 'buyers', { id: 1, email: 'ava@guests-of-the-hall.org', name: 'Ava' }))).toBe('ok');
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
      // A show brought forward and over since: its evening is over as well, and nobody is told of tomorrow.
      expect(await eve(4)).toBe(OVER_EVE);
      // Waiting: on the new evening. Sent: on record, and not again.
      expect(await mails()).toEqual([[1, 'sent', OLD], [2, 'queued', DUE], [4, 'no-longer-needed', OLD]]);
      await scan(NOW + 60_000);
      expect((await mails()).filter((row) => row[0] === 1)).toEqual([[1, 'sent', OLD]]);
    });

    it('looks once', async () => {
      expect(await settingsRepo(s.meta).get('apps.followedMomentsRight')).toEqual([s.connectionId]);
      await s.rows(`UPDATE gig_tickets SET eve_at = '${spelled(OLD)}' WHERE id = 2`);
      await scan(NOW + 2 * 3_600_000);
      expect(await eve(2)).toBe(OLD);
    });

    it('lets go of a reminder of tomorrow once tomorrow has come, and still asks for a payment', async () => {
      const now = Date.now();
      const DAY = 86_400_000;
      const from = Number((await s.rows('SELECT MAX(id) AS n FROM gig_messages'))[0]!['n']);
      const mine = async () => (await s.rows(`SELECT ticket_id, kind, status, skip_reason FROM gig_messages WHERE id > ${String(from)} ORDER BY ticket_id`)).map((row) => [Number(row['ticket_id']), row['kind'], row['skip_reason'] ?? row['status']]);
      const show = async (id: number, doors: number) => expect(said(await s.make('owner', 'shows', { id, name: `Show ${String(id)}`, doors_at: new Date(doors).toISOString() }))).toBe('ok');
      const ticket = async (id: number, of: number, status: string) => {
        expect(said(await s.make('owner', 'tickets', { id, show_id: of, buyer_id: 1 }))).toBe('ok');
        expect(said(await s.change('owner', 'tickets', id, { status }))).toBe('ok');
      };
      await show(10, now + 9 * DAY);
      await show(11, now);
      await show(12, now + DAY);
      await ticket(5000, 10, 'paid');
      await ticket(5001, 10, 'reserved');
      await scan(now);
      expect(await mine()).toEqual([[5000, 'tomorrow', 'queued'], [5001, 'pay', 'queued']]);
      // Brought forward to today: tomorrow is over, what is owed is not.
      expect(said(await s.change('owner', 'shows', 10, { doors_at: new Date(now).toISOString() }))).toBe('ok');
      await scan(now);
      expect(await mine()).toEqual([[5000, 'tomorrow', 'no-longer-needed'], [5001, 'pay', 'queued']]);
      // Bought on the day itself; and bought the day before, once the evening's time has come.
      await ticket(5002, 11, 'paid');
      await ticket(5003, 12, 'paid');
      const evening = new Date(now);
      evening.setHours(23, 0, 0, 0);
      await sweep(evening.getTime());
      expect(await mine()).toEqual([[5000, 'tomorrow', 'no-longer-needed'], [5001, 'pay', 'sent'], [5002, 'tomorrow', 'no-longer-needed'], [5003, 'tomorrow', 'sent']]);
    }, 60_000);

    it('looks before anything is sent, also when the sender comes first', async () => {
      const other = await wholeServer(dialect, withReminder(), { smtp: true });
      try {
        expect(said(await other.make('owner', 'buyers', { id: 1, email: 'ava@guests-of-the-hall.org', name: 'Ava' }))).toBe('ok');
        expect(said(await other.make('owner', 'shows', { id: 1, name: 'Later now', doors_at: DOORS }))).toBe('ok');
        expect(said(await other.make('owner', 'tickets', { id: 1, show_id: 1, buyer_id: 1 }))).toBe('ok');
        expect(said(await other.change('owner', 'tickets', 1, { status: 'paid' }))).toBe('ok');
        await other.rows(`UPDATE gig_tickets SET eve_at = '${spelled(OLD)}'`);
        await other.rows(`UPDATE gig_messages SET due = '${spelled(OLD)}'`);
        await (other.app as unknown as { outboxSender: { sweep(now: number): Promise<number> } }).outboxSender.sweep(Date.parse(OLD) + 60_000);
        expect(await other.rows('SELECT status FROM gig_messages')).toEqual([{ status: 'queued' }]);
        expect(await settingsRepo(other.meta).get('apps.followedMomentsRight')).toEqual([other.connectionId]);
      } finally {
        await other.close();
      }
    }, 180_000);
  });
}
