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
import { runAs } from '../src/demo/context.js';
import { gigs } from './gigs.helpers.js';
import { loseRaceAt } from './lose-race.helpers.js';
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
      expect(said(await s.make('owner', 'buyers', { id: 1, email: 'ava@guests-of-the-hall.org', name: 'Ava Lindqvist' }))).toBe('ok');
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
      // Where Adminium doesn't write, nothing is put right by itself, and it is not ticked off.
      await s.manager.connections.update(s.connectionId, { readOnly: true });
      await scan(NOW - 3_600_000);
      expect([await eve(2), await settingsRepo(s.meta).get('apps.followedMomentsRight')]).toEqual([OLD, []]);
      await s.manager.connections.update(s.connectionId, { readOnly: false });
      await scan(NOW);
      for (const key of [1, 2, 3, 1000, 999 + MANY]) expect(await eve(key), String(key)).toBe(EVE);
      expect(await s.rows('SELECT COUNT(*) AS n FROM gig_tickets WHERE show_id = 1 GROUP BY eve_at')).toHaveLength(1);
      // A show brought forward and over since: its evening is over as well. Nobody is told of tomorrow: held, then let go of.
      expect(await eve(4)).toBe(OVER_EVE);
      // Waiting: on the new evening. Sent: on record, and not again.
      expect(await mails()).toEqual([[1, 'sent', OLD], [2, 'queued', DUE], [4, 'queued', OLD]]);
      await scan(NOW + 60_000);
      expect((await mails()).filter((row) => row[0] === 1)).toEqual([[1, 'sent', OLD]]);
    });

    it('looks once', async () => {
      expect(await settingsRepo(s.meta).get('apps.followedMomentsRight')).toEqual([s.connectionId]);
      await s.rows(`UPDATE gig_tickets SET eve_at = '${spelled(OLD)}' WHERE id = 2`);
      await scan(NOW + 2 * 3_600_000);
      expect(await eve(2)).toBe(OLD);
    });

    it('once for each visitor of a public demo, whose copies are looked through apart', async () => {
      await settingsRepo(s.meta).set('apps.followedMomentsRight', []);
      await scan(NOW + 3 * 3_600_000);
      expect(await eve(2)).toBe(OLD);
      await runAs({ id: 'ada', database: 'demo_ada' }, () => scan(NOW + 3 * 3_600_000));
      expect(await eve(2)).toBe(EVE);
      expect(await settingsRepo(s.meta).get('apps.followedMomentsRight')).toEqual([s.connectionId]);
    });

    const DAY = 86_400_000;
    /** What was queued for these tickets. */
    const lines = async (from: number, to: number) => (await s.rows(`SELECT ticket_id, kind, status, skip_reason FROM gig_messages WHERE ticket_id BETWEEN ${String(from)} AND ${String(to)} ORDER BY ticket_id, id`)).map((row) => [Number(row['ticket_id']), row['kind'], row['skip_reason'] ?? row['status']]);
    const show = async (id: number, doors: number) => expect(said(await s.make('owner', 'shows', { id, name: `Show ${String(id)}`, doors_at: new Date(doors).toISOString() }))).toBe('ok');
    const ticket = async (id: number, of: number, status?: string) => {
      expect(said(await s.make('owner', 'tickets', { id, show_id: of, buyer_id: 1 }))).toBe('ok');
      if (status !== undefined) expect(said(await s.change('owner', 'tickets', id, { status }))).toBe('ok');
    };
    const moves = (id: number, doors: number) => s.change('owner', 'shows', id, { doors_at: new Date(doors).toISOString() });
    /** At this hour, so many days from today, on this server's clock. */
    const hour = (now: number, days: number, of: number) => new Date(now + days * DAY).setHours(of, 0, 0, 0);

    it('never sends a reminder of tomorrow once tomorrow has come: held back, then let go of; and still asks for a payment', async () => {
      const now = Date.now();
      await show(10, now + 9 * DAY);
      await show(11, now);
      await show(12, now + DAY);
      await ticket(5000, 10, 'paid');
      await ticket(5001, 10, 'reserved');
      await scan(now);
      expect(await lines(5000, 5003)).toEqual([[5000, 'tomorrow', 'queued'], [5001, 'pay', 'queued']]);
      // Brought forward to today: tomorrow is over, what is owed is not.
      expect(said(await moves(10, now))).toBe('ok');
      await scan(now);
      // Bought on the day itself; and bought the day before, once the evening's time has come.
      await ticket(5002, 11, 'paid');
      await ticket(5003, 12, 'paid');
      await sweep(hour(now, 0, 23));
      expect(await lines(5000, 5003)).toEqual([[5000, 'tomorrow', 'queued'], [5001, 'pay', 'sent'], [5002, 'tomorrow', 'queued'], [5003, 'tomorrow', 'sent']]);
      // The day after: held still. Then both let go of, the one whose evening was days ahead once that is over too.
      await sweep(hour(now, 1, 23));
      expect((await lines(5002, 5002))[0]![2]).toBe('queued');
      await sweep(hour(now, 2, 1));
      expect((await lines(5002, 5002))[0]![2]).toBe('no-longer-needed');
      await sweep(hour(now, 8, 23));
      expect((await lines(5000, 5000))[0]![2]).toBe('queued');
      await sweep(hour(now, 10, 1));
      expect((await lines(5000, 5000))[0]![2]).toBe('no-longer-needed');
    }, 60_000);

    it.each([['typed again', 14, false], ['by Undo', 15, true]] as const)('keeps the reminder of a show whose date was typed wrong and put right, %s', async (_how, id, undo) => {
      const now = Date.now();
      const of = 5000 + id;
      await show(id, now + 9 * DAY);
      await ticket(of, id, 'paid');
      await scan(now);
      const due = async () => at((await s.rows(`SELECT id FROM gig_messages WHERE ticket_id = ${String(of)}`)).length === 1 ? (await read('messages', Number((await s.rows(`SELECT id FROM gig_messages WHERE ticket_id = ${String(of)}`))[0]!['id'])))['due'] : null);
      const evening = await due();
      const wrong = await moves(id, now - 300 * DAY);
      // Looked at and swept meanwhile: neither sent at once nor dropped.
      await scan(now + 60_000);
      await sweep(now + 60_000);
      expect([await lines(of, of), await due()]).toEqual([[[of, 'tomorrow', 'queued']], evening]);
      // Its evening comes while the date is still wrong: held, not lost.
      await sweep(hour(now, 8, 19));
      expect(await lines(of, of)).toEqual([[of, 'tomorrow', 'queued']]);
      if (undo) expect((await s.send('owner', 'POST', `/api/v1/data/undo/${String((wrong.json() as { undoToken?: string }).undoToken)}`, {})).statusCode).toBe(200);
      else expect(said(await moves(id, now + 9 * DAY))).toBe('ok');
      await scan(now + 120_000);
      expect([await lines(of, of), await due()]).toEqual([[[of, 'tomorrow', 'queued']], evening]);
      await sweep(hour(now, 8, 19));
      expect(await lines(of, of)).toEqual([[of, 'tomorrow', 'sent']]);
    }, 60_000);

    it('takes an undo back whole where a row that follows cannot come along, and lets it be tried again', async () => {
      const now = Date.now();
      await show(16, now + 20 * DAY);
      await ticket(5016, 16);
      const token = String(((await moves(16, now + 30 * DAY)).json() as { undoToken?: string }).undoToken);
      const undo = () => s.send('owner', 'POST', `/api/v1/data/undo/${token}`, {});
      const both = async () => [at((await read('shows', 16))['doors_at']), at((await read('tickets', 5016))['doors_at'])];
      const moved = await both();
      expect(moved[1]).toBe(moved[0]);
      const restore = loseRaceAt(dialect, /^update \S*gig_tickets/i, 'race', 0, true);
      const lost = await undo();
      restore();
      expect([lost.statusCode, await both()]).toEqual([409, moved]);
      expect((await undo()).statusCode).toBe(200);
      const back = await both();
      expect(back[1]).toBe(back[0]);
      expect(back[0]).not.toBe(moved[0]);
    }, 60_000);

    it('writes the message of a save made while the outbox was held: half a minute later, once', async () => {
      const now = Date.now();
      await show(17, now + 20 * DAY);
      await ticket(5017, 17);
      const restore = loseRaceAt(dialect, /^insert into \S*gig_messages/i, 'race', 0, true);
      const paid = await s.change('owner', 'tickets', 5017, { status: 'paid' });
      restore();
      expect([said(paid), await lines(5017, 5017)]).toEqual(['ok', []]);
      const asked = (await s.meta.db.selectFrom('adminium_jobs').select(['payload', 'runAt']).where('kind', '=', 'outbox.queue-again').execute()) as { payload: unknown; runAt: unknown }[];
      expect(asked).toHaveLength(1);
      const payload = (typeof asked[0]!.payload === 'string' ? JSON.parse(asked[0]!.payload) : asked[0]!.payload) as Row;
      // The row it is about, by its key: no address, and no name.
      expect(payload).toMatchObject({ kind: 'tomorrow', pk: 5017 });
      // The whole name: the payload holds ids made at random, and three letters of them may spell a short one.
      expect(JSON.stringify(payload)).not.toMatch(/ava lindqvist|ava@guests-of-the-hall/i);
      const again = () => (s.app as unknown as { outbox: { queueAgain(payload: unknown): Promise<boolean> } }).outbox.queueAgain(payload);
      expect(await again()).toBe(true);
      expect(await again()).toBe(false);
      expect(await lines(5017, 5017)).toEqual([[5017, 'tomorrow', 'queued']]);
    }, 60_000);

    it('writes no message for a ticket cancelled before the outbox was free again', async () => {
      await show(28, Date.now() + 20 * DAY);
      await ticket(5028, 28);
      const restore = loseRaceAt(dialect, /^insert into \S*gig_messages/i, 'race', 0, true);
      await s.change('owner', 'tickets', 5028, { status: 'reserved' });
      restore();
      expect(said(await s.change('owner', 'tickets', 5028, { status: 'cancelled' }))).toBe('ok');
      const asked = ((await s.meta.db.selectFrom('adminium_jobs').select(['payload']).where('kind', '=', 'outbox.queue-again').execute()) as { payload: unknown }[]).map((one) => (typeof one.payload === 'string' ? JSON.parse(one.payload) : one.payload) as Row).filter((one) => one['pk'] === 5028);
      expect(asked).toHaveLength(1);
      const again = () => (s.app as unknown as { outbox: { queueAgain(payload: unknown): Promise<boolean> } }).outbox.queueAgain(asked[0]);
      expect([await again(), await lines(5028, 5028)]).toEqual([false, []]);
      // Reserved once more: it is wanted again.
      const second = loseRaceAt(dialect, /^insert into \S*gig_messages/i, 'race', 0, true);
      await s.change('owner', 'tickets', 5028, { status: 'reserved' });
      second();
      expect([await again(), await lines(5028, 5028)]).toEqual([true, [[5028, 'pay', 'queued']]]);
    }, 60_000);

    it('gives a removed ticket the evening of its show as it stands when the removal is undone', async () => {
      // A time worked out from another is kept to the second.
      const now = Date.now();
      await show(29, now + 20 * DAY);
      await ticket(5029, 29);
      const gone = await s.send('owner', 'DELETE', `/api/v1/data/${s.connectionId}/${s.t('tickets')}/5029?confirm=true`);
      const { undoToken } = gone.json() as { undoToken?: string };
      expect(said(await moves(29, now + 30 * DAY))).toBe('ok');
      expect((await s.send('owner', 'POST', `/api/v1/data/undo/${String(undoToken)}`, {})).statusCode).toBe(200);
      const doors = at((await read('shows', 29))['doors_at'])!;
      expect([at((await read('tickets', 5029))['doors_at']), await eve(5029)]).toEqual([doors, new Date(Math.floor((Date.parse(doors) - DAY) / 1000) * 1000).toISOString()]);
    }, 60_000);

    it('times a big show again page by page, and queues what is asked for meanwhile', async () => {
      const now = Date.now();
      const N = 700;
      await show(18, now + 20 * DAY);
      await show(19, now + 12 * DAY);
      await ticket(5018, 18, 'paid');
      await ticket(5019, 19);
      await scan(now);
      const kept = 'show_id, buyer_id, places, doors_at, eve_at, status';
      await s.rows(`INSERT INTO gig_tickets (id, ${kept}) SELECT 300000 + a.n * 100 + b.n * 10 + c.n, ${kept.split(', ').map((column) => `t.${column}`).join(', ')} FROM ${['a', 'b', 'c'].map((name) => `(${Array.from({ length: 10 }, (_ten, i) => `SELECT ${String(i)} AS n`).join(' UNION ALL ')}) ${name}`).join(', ')}, gig_tickets t WHERE t.id = 5018 AND a.n < 7`);
      await s.rows(`INSERT INTO gig_messages (kind, status, to_address, buyer_id, ticket_id, due) SELECT 'tomorrow', 'queued', m.to_address, m.buyer_id, t.id, m.due FROM gig_messages m, gig_tickets t WHERE m.ticket_id = 5018 AND t.id >= 300000`);
      expect(said(await moves(18, now + 27 * DAY))).toBe('ok');
      const order: string[] = [];
      const looking = scan(now + 60_000).then(() => order.push('timed again'));
      await new Promise((resolve) => setTimeout(resolve, 50));
      expect(said(await s.change('owner', 'tickets', 5019, { status: 'paid' }))).toBe('ok');
      order.push('paid');
      await looking;
      expect(order).toEqual(['paid', 'timed again']);
      expect(await lines(5019, 5019)).toEqual([[5019, 'tomorrow', 'queued']]);
      expect(await s.rows('SELECT due, COUNT(*) AS n FROM gig_messages WHERE ticket_id >= 300000 GROUP BY due')).toHaveLength(1);
      expect(Number((await s.rows(`SELECT COUNT(*) AS n FROM gig_messages WHERE ticket_id >= 300000 AND due > '${spelled(new Date(now + 24 * DAY).toISOString())}'`))[0]!['n'])).toBe(N);
    }, 120_000);

    it('looks before anything is sent, also when the sender comes first', async () => {
      const other = await wholeServer(dialect, withReminder(), { smtp: true });
      try {
        expect(said(await other.make('owner', 'buyers', { id: 1, email: 'ava@guests-of-the-hall.org', name: 'Ava Lindqvist' }))).toBe('ok');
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
