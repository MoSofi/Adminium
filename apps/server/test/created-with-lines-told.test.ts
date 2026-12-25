// SPDX-License-Identifier: MIT
/**
 * A FIGURE MOVED BY ROWS THAT CAME IN TOGETHER, TOLD, through the whole
 * server on SQLite, Postgres and MySQL.
 *
 * An outing company sells places: an order with its lines, each line a number
 * of places on a day. The day counts its places (a total) and announces how
 * many are booked and whether that is enough; the order adds up its lines and
 * its payments and announces whether it is paid. Nobody writes the day, and
 * the order is written before its lines are: what waits for one of those
 * figures — a rule, a mail, an open screen — is told of it once a save, with
 * the figure as it stands at the end, whichever door the rows came through.
 */
import { connectionTenantConfig, publicKeysRepo, settingsRepo } from '@adminium/meta';
import { validateManifest } from '@adminium/manifest';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import type { RecordWriteEvent } from '../src/crud/after-record-write.js';
import { createEndpointService } from '../src/public-api/endpoint-service.js';
import { generatePublishableKey, openPublishableKey, sealPublishableKey } from '../src/public-api/keys.js';
import { solveProof } from '../src/public-api/proof.js';
import { createPublicViews } from '../src/public-api/runtime.js';
import { TEST_SECRET } from './helpers.js';
import { ORIGIN } from './public-lane.helpers.js';
import { LEGS, said, wholeServer, type Reply, type WholeServer } from './whole-server.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.16' }));

type Doc = Record<string, unknown>;
const id = { ref: 'id', type: 'int', role: 'pk' };
const text = (ref: string, more: Doc = {}) => ({ ref, type: 'text', maxLength: 120, nullable: true, ...more });
const whole = (ref: string, more: Doc = {}) => ({ ref, type: 'int', nullable: true, ...more });
const money = (ref: string, rules?: Doc) => ({ ref, type: 'decimal', scale: 2, nullable: true, ...(rules === undefined ? {} : { rules }) });
const fk = (ref: string, references: string) => ({ ref, type: 'fk', references, nullable: true });
const at = (ref: string, rules?: Doc) => ({ ref, type: 'timestamptz', nullable: true, ...(rules === undefined ? {} : { rules }) });
const en = (word: string) => ({ 'en-US': word });

/** A rule that waits for one figure and writes down what it read. */
const notes = (key: string, table: string, link: string, figure: string, changedColumn?: string): Doc => ({
  key,
  name: en(key),
  enabled: true,
  trigger: { kind: 'record', event: 'updated', table, ...(changedColumn === undefined ? {} : { changedColumn }) },
  graph: {
    version: 1,
    nodes: [
      { id: 't', kind: 'trigger', title: en('When') },
      { id: 'a', kind: 'action', title: en('Note'), action: { kind: 'record.create', table: 'notes', values: { rule: key, [link]: '{{record.id}}', figure: `{{record.${figure}}}` } } },
    ],
  },
});

function outings(): Doc {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'outings',
    name: 'Outings',
    version: '1.0.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'MIT',
    description: { key: 'd', fallback: 'Outings.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: '0.4.10' },
    requiredSchema: {
      prefixed: true,
      tables: [
        {
          ref: 'days',
          columns: [
            id,
            text('name'),
            whole('needs', { default: 4, nullable: false }),
            whole('booked', { rules: { rollup: { from: 'lines', via: 'day_id', sum: 'places' } } }),
            whole('booked_now', { rules: { formula: { coalesce: ['booked', 0] }, announce: true } }),
            whole('enough', { rules: { formula: { if: [{ gte: [{ coalesce: ['booked', 0] }, 'needs'] }, 1, 0] }, announce: true } }),
          ],
        },
        {
          ref: 'orders',
          columns: [
            id,
            text('name'),
            text('email'),
            money('total', { rollup: { from: 'lines', via: 'order_id', sum: 'amount' } }),
            money('paid', { rollup: { from: 'payments', via: 'order_id', sum: 'amount' } }),
            whole('is_paid', { rules: { formula: { if: [{ and: [{ gt: [{ coalesce: ['total', 0] }, 0] }, { gte: [{ coalesce: ['paid', 0] }, { coalesce: ['total', 0] }] }] }, 1, 0] }, announce: true } }),
            // Nothing while no line is in, and nothing to wait for in a new order either.
            { ...money('to_pay', { formula: { sub: ['total', { coalesce: ['paid', 0] }] }, announce: true }) },
            at('paid_at', { stamp: { set: 'now', on: { column: 'is_paid', values: [1] } } }),
          ],
        },
        { ref: 'lines', columns: [id, fk('order_id', 'orders'), fk('day_id', 'days'), whole('places', { default: 1, nullable: false, rules: { validation: { min: 1, max: 50 } } }), money('price'), money('amount', { formula: { mul: ['places', { coalesce: ['price', 0] }] } })] },
        { ref: 'payments', columns: [id, fk('order_id', 'orders'), money('amount')] },
        { ref: 'notes', columns: [id, text('rule'), whole('day_id'), whole('order_id'), text('figure')] },
        {
          ref: 'messages',
          columns: [id, { ref: 'kind', type: 'enum', enum: ['paid'] }, { ref: 'status', type: 'enum', enum: ['held', 'queued', 'sent', 'failed', 'skipped'] }, text('to_address'), at('due_at'), at('sent_at'), text('error'), fk('order_id', 'orders'), fk('day_id', 'days')],
        },
      ],
    },
    automations: [notes('booked', 'days', 'day_id', 'booked_now', 'booked_now'), notes('enough', 'days', 'day_id', 'enough', 'enough'), notes('paid', 'orders', 'order_id', 'is_paid', 'is_paid'), notes('any', 'orders', 'order_id', 'is_paid')],
    outbox: {
      table: 'messages',
      columns: { kind: 'kind', status: 'status', to: 'to_address', due: 'due_at', sentAt: 'sent_at', error: 'error' },
      links: { order: 'order_id' },
      recipient: { via: 'order_id', table: 'orders', email: 'email', name: 'name' },
      kinds: { paid: 'outings-paid' },
      classes: { paid: 'service' },
      producers: [{ kind: 'paid', link: 'order_id', onChange: { table: 'orders', column: 'is_paid', to: 1 }, hold: true }],
    },
    emailTemplates: [{ key: 'outings-paid', name: en('Paid'), locales: { 'en-US': { subject: 'Paid', blocks: [{ block: 'email.text', data: { text: 'Thank you.' } }] } } }],
    pages: [{ ref: 'outings-orders', template: 'page-crud', title: { key: 't', fallback: 'Orders' }, nav: { group: 'records', icon: 'list', order: 1 }, bindings: { rows: 'orders' } }],
    frontends: [
      { side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } },
      { side: 'customer', kind: 'spa', entry: 'index.html' },
    ],
    publicAccess: [
      { table: 'days', methods: ['GET'], select: ['id', 'name'], filterable: ['id'] },
      {
        table: 'orders',
        methods: ['POST'],
        humanCheck: true,
        writable: ['name', 'email'],
        select: ['id', 'total'],
        children: { lines: { via: 'order_id', writable: ['day_id', 'places'], select: ['id'], max: 20 } },
        dryRun: true,
      },
    ],
  };
}

it('is an app the installer takes', () => {
  const parsed = validateManifest(outings());
  expect(parsed.ok ? [] : parsed.issues).toEqual([]);
});

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`a figure moved by rows that came in together, on ${dialect}`, () => {
    let s: WholeServer;
    let token = '';
    let ip = 0;
    /** What the rules and the mails were told of a figure, and what open screens were shown. */
    let told: { ear: 'rules' | 'mails'; event: RecordWriteEvent }[] = [];
    let frames: { table: string; type: string; id: unknown }[] = [];

    const settled = (ear: 'rules' | 'mails', ref: string) =>
      told
        .filter((one) => one.ear === ear && one.event.cause === 'settled' && one.event.table.id === s.t(ref))
        .map(({ event }) => ({ id: Number(event.entity.pk['id']), was: event.before!, now: event.after! }));
    /** The days a rule was told of: which, from how many places to how many. */
    const daysTold = (ear: 'rules' | 'mails' = 'rules') => settled(ear, 'days').map(({ id: day, was, now }) => [day, Number(was['booked_now']), Number(now['booked_now'])]);
    const noted = async (rule: string) => (await s.rows(`SELECT day_id, order_id, figure FROM outings_notes WHERE rule = '${rule}' ORDER BY id`)).map((row) => [Number(row['day_id'] ?? row['order_id']), Number(row['figure'])]);
    const url = (ref: string, rest = '') => `/api/v1/data/${s.connectionId}/${s.t(ref)}${rest}`;
    const ok = (res: Reply): Doc => {
      expect(said(res), res.body).toBe('ok');
      return res.json() as Doc;
    };
    const order = (lines: Doc[], payments: Doc[] = [], values: Doc = { name: 'Mia', email: 'mia@example.test' }) => {
      return { values, children: { ...(lines.length === 0 ? {} : { lines: lines.map((line) => ({ values: line })) }), ...(payments.length === 0 ? {} : { payments: payments.map((payment) => ({ values: payment })) }) } };
    };
    const sell = async (lines: Doc[], payments: Doc[] = []) => ok(await s.send('owner', 'POST', url('orders'), order(lines, payments)));
    const idOf = (reply: Doc) => Number((reply['data'] as Doc)['id']);
    /** A guest's create or quote, with the human check a create asks. */
    const guest = async (path: string, payload: Doc) => {
      ip += 1;
      const remoteAddress = `10.9.${String(ip >> 8)}.${String(ip & 255)}`;
      const headers: Record<string, string> = { authorization: `Bearer ${token}`, origin: ORIGIN };
      const asked = await s.app.inject({ method: 'GET', url: '/api/v1/public/challenge?purpose=write', remoteAddress, headers });
      const c = (asked.json() as { data: { id: string; salt: string; difficulty: number } }).data;
      return s.app.inject({ method: 'POST', url: `/api/v1/public/records/${path}`, remoteAddress, headers: { ...headers, 'x-adminium-proof': `${c.id}.${solveProof(c.salt, c.difficulty)}` }, payload: payload as never });
    };
    const shown = (ref: string) => frames.filter((frame) => frame.table.endsWith(s.t(ref)));
    /** Orders a rule or a mail was told moved, as what `is_paid` went from and to. */
    const paidTold = (ear: 'rules' | 'mails' = 'rules') => settled(ear, 'orders').map(({ was, now }) => [Number(was['is_paid'] ?? 0), Number(now['is_paid'])]);
    const messages = async () => (await s.rows('SELECT order_id, kind FROM outings_messages ORDER BY id')).map((row) => [Number(row['order_id']), row['kind']]);
    const broughtIn = async (ref: string, csv: string, options: Doc = {}): Promise<Doc> => {
      const uploaded = await s.app.inject({ method: 'POST', url: '/api/v1/imports/upload?filename=lines.csv', headers: { cookie: s.cookie['owner']!, 'content-type': 'text/csv' }, payload: csv });
      const columns = csv.split('\n')[0]!.split(',').map((name) => ({ from: name, to: name }));
      const made = await s.send('owner', 'POST', '/api/v1/imports', { fileId: (uploaded.json() as { data: { fileId: string } }).data.fileId, connectionId: s.connectionId, table: s.t(ref), mapping: { columns }, options });
      expect(made.statusCode, made.body).toBe(201);
      const { id: importId } = (made.json() as { data: { import: { id: string } } }).data.import;
      expect((await s.send('owner', 'POST', `/api/v1/imports/${importId}/run`, {})).statusCode).toBe(202);
      await s.jobs();
      return ((await s.get('owner', `/api/v1/imports/${importId}`)).json() as { data: Doc }).data;
    };

    beforeAll(async () => {
      s = await wholeServer(dialect, outings(), { env: { ADMINIUM_PUBLIC_API_ORIGINS: ORIGIN } });
      await settingsRepo(s.meta).set('publicApi.enabled', true);
      const key = (await publicKeysRepo(s.meta).list()).find((one) => one.tokenEncrypted !== null)!;
      token = openPublishableKey(dsnCryptoFromSecret(TEST_SECRET), key.tokenEncrypted!);
      const { automations, outbox } = s.app as unknown as Record<'automations' | 'outbox', { onRecordEvent: (event: RecordWriteEvent) => Promise<void> }>;
      for (const [ear, one] of [['rules', automations], ['mails', outbox]] as const) {
        const real = one.onRecordEvent.bind(one);
        one.onRecordEvent = async (event) => {
          told.push({ ear, event });
          await real(event);
        };
      }
      const publish = s.hub.publish.bind(s.hub);
      s.hub.publish = ((...args: Parameters<typeof publish>) => {
        const [channel, type, data] = args;
        if (type.startsWith('record.')) frames.push({ table: channel, type, id: (data as { pk?: Doc | null }).pk?.['id'] });
        return publish(...args);
      }) as typeof s.hub.publish;
    }, 180_000);
    afterAll(async () => {
      await s?.close();
    });
    beforeEach(async () => {
      await s.jobs();
      for (const ref of ['notes', 'messages', 'payments', 'lines', 'orders', 'days']) await s.rows(`DELETE FROM outings_${ref}`);
      await s.rows(`INSERT INTO outings_days (id, name, needs, booked_now, enough) VALUES (1, 'Harbour', 4, 0, 0), (2, 'Hills', 4, 0, 0)`);
      told = [];
      frames = [];
    });

    it('sold at the desk with its lines: the day is told once, with every place of the order', async () => {
      await sell([{ day_id: 1, places: 2, price: 10 }, { day_id: 1, places: 3, price: 10 }, { day_id: 2, places: 1, price: 10 }]);
      expect(daysTold()).toEqual([[1, 0, 5], [2, 0, 1]]);
      expect(daysTold('mails')).toEqual([[1, 0, 5], [2, 0, 1]]);
      await s.jobs();
      expect(await noted('booked')).toEqual([[1, 5], [2, 1]]);
      expect(await noted('enough')).toEqual([[1, 1]]);
      // A second order on the same day: told from what the first one left.
      told = [];
      await sell([{ day_id: 1, places: 1, price: 10 }]);
      expect(daysTold()).toEqual([[1, 5, 6]]);
    });

    it('shows an open screen of the days what they come to, once a day', async () => {
      await sell([{ day_id: 1, places: 2 }, { day_id: 1, places: 3 }]);
      expect(shown('days').map((frame) => [frame.type, Number(frame.id)])).toEqual([['record.update', 1]]);
      // The order was shown as a new row with its figures in: not once more.
      expect(shown('orders').map((frame) => frame.type)).toEqual(['record.create']);
    });

    it('sold and paid in one save: the order is told paid once, one mail, and whoever hears any change hears none', async () => {
      const made = await sell([{ day_id: 1, places: 2, price: 10 }], [{ amount: 20 }]);
      expect(paidTold()).toEqual([[0, 1]]);
      await s.jobs();
      const key = idOf(made);
      expect(await noted('paid')).toEqual([[key, 1]]);
      expect(await noted('any')).toEqual([]);
      expect(await messages()).toEqual([[key, 'paid']]);
      // The stamp a total sets off is in the row, as after a payment typed later.
      expect((await s.rows(`SELECT paid_at FROM outings_orders WHERE id = ${String(key)}`))[0]!['paid_at']).not.toBeNull();
    });

    it('is never told of a figure as it stood between two steps: paid less than it costs is not paid', async () => {
      const key = idOf(await sell([{ day_id: 1, places: 2, price: 10 }], [{ amount: 15 }]));
      expect(settled('rules', 'orders').map(({ was, now }) => [Number(was['is_paid']), Number(now['is_paid']), Number(was['to_pay']), Number(now['to_pay'])])).toEqual([[0, 0, 0, 5]]);
      await s.jobs();
      expect([await noted('paid'), await messages()]).toEqual([[], []]);
      expect((await s.rows(`SELECT paid_at FROM outings_orders WHERE id = ${String(key)}`))[0]!['paid_at']).toBeNull();
    });

    it('a figure that stands as it stood is told to nobody', async () => {
      // No lines; and a line that costs nothing.
      ok(await s.make('owner', 'orders', { name: 'Nobody yet' }));
      await sell([], [{ amount: 0 }]);
      await sell([{ places: 1, price: 0 }]);
      expect(told.filter((one) => one.event.cause === 'settled')).toEqual([]);
    });

    it('a guest’s order with its lines tells the day as the desk’s does; its quote tells nobody', async () => {
      const lines = [{ day_id: 1, places: 2 }, { day_id: 1, places: 2 }];
      const quote = await guest('outings_orders/dry-run', order(lines));
      expect(quote.statusCode, quote.body).toBe(200);
      const desk = await s.send('owner', 'POST', url('orders', '/dry-run'), order(lines.map((line) => ({ ...line, price: 5 }))));
      expect(desk.statusCode, desk.body).toBe(200);
      expect(told).toEqual([]);
      const made = await guest('outings_orders', order(lines));
      expect(made.statusCode, made.body).toBe(201);
      expect(daysTold()).toEqual([[1, 0, 4]]);
      expect(daysTold('mails')).toEqual([[1, 0, 4]]);
      await s.jobs();
      expect(await noted('enough')).toEqual([[1, 1]]);
    });

    it('every new row of the save is told before the figures they moved', async () => {
      await sell([{ day_id: 1, places: 2 }, { day_id: 2, places: 3 }]);
      const order_ = told.filter((one) => one.ear === 'rules').map((one) => (one.event.cause === 'settled' ? 'figure' : one.event.action));
      expect(order_.lastIndexOf('create')).toBeLessThan(order_.indexOf('figure'));
    });

    it('lines added under a change of the order tell the day once', async () => {
      const key = idOf(await sell([{ day_id: 1, places: 1, price: 10 }]));
      told = [];
      ok(await s.send('owner', 'PATCH', url('orders', `/${String(key)}`), { values: { name: 'Mia R.' }, children: { lines: [{ values: { day_id: 1, places: 2, price: 10 } }, { values: { day_id: 1, places: 3, price: 10 } }] } }));
      const days = daysTold();
      expect(days).toHaveLength(1);
      expect([days[0]![0], days[0]![1]]).toEqual([1, 1]);
      expect(settled('rules', 'orders')).toEqual([]);
    });

    it('a change of many lines at once tells each day once', async () => {
      await sell([{ day_id: 1, places: 1 }, { day_id: 1, places: 1 }, { day_id: 2, places: 1 }]);
      const ids = (await s.rows('SELECT id FROM outings_lines ORDER BY id')).map((row) => Number(row['id']));
      told = [];
      ok(await s.send('owner', 'POST', url('lines', '/bulk'), { action: 'update', ids, values: { places: 4 } }));
      expect(daysTold()).toEqual([[1, 2, 8], [2, 1, 4]]);
      told = [];
      ok(await s.send('owner', 'POST', url('lines', '/bulk'), { action: 'delete', ids }));
      expect(daysTold()).toEqual([[1, 8, 0], [2, 4, 0]]);
    });

    it('a record made once for each value, and a guest page’s many rows at once, tell each day once', async () => {
      ok(await s.send('owner', 'POST', url('lines'), { values: { day_id: 1 }, repeat: { column: 'places', values: ['1', '2', '3'] } }));
      expect(daysTold()).toEqual([[1, 0, 6]]);
      told = [];
      // The operator's own door on the lines, open for many rows in one request.
      const views = createPublicViews(s.meta);
      const service = createEndpointService({ meta: s.meta, viewFor: views.viewFor, tenantConfigOf: async (cid) => (await connectionTenantConfig(s.meta, cid)) ?? undefined });
      await service.saveEndpoint({
        connectionId: s.connectionId,
        ref: 'lines_door',
        origin: 'custom',
        definition: { path: '/lines_door', source: (await views.viewFor(s.connectionId))!.table(s.t('lines')).id, methods: ['POST', 'BATCH'], select: ['id'], filters: [], pagination: { default_limit: 50, max_limit: 200, order: 'id.asc' }, auth: { role: 'anon' }, rate_limit: { requests: 60, window: '1m' }, response: { shape: 'object', envelope: 'data' }, writable: ['day_id', 'places'] },
      });
      const secret = generatePublishableKey('browser');
      await service.createKey({ connectionId: s.connectionId, name: 'lines door', access: [{ ref: 'lines_door', methods: ['POST', 'BATCH'] }], secret: { prefix: secret.prefix, tokenHash: secret.tokenHash, tokenEncrypted: sealPublishableKey(dsnCryptoFromSecret(TEST_SECRET), secret.token) }, origins: [], kind: 'browser' });
      const res = await s.app.inject({ method: 'POST', url: '/api/v1/public/records/lines_door/batch', remoteAddress: '10.8.0.1', headers: { authorization: `Bearer ${secret.token}`, origin: ORIGIN }, payload: { rows: [{ day_id: 1, places: 2 }, { day_id: 1, places: 2 }, { day_id: 2, places: 1 }] } });
      expect(res.statusCode, res.body).toBe(200);
      expect(daysTold()).toEqual([[1, 6, 10], [2, 0, 1]]);
    });

    it('a sale taken back is shown, and sets off no rule', async () => {
      const made = await sell([{ day_id: 1, places: 5 }]);
      told = [];
      frames = [];
      ok(await s.send('owner', 'POST', `/api/v1/data/undo/${String(made['undoToken'])}`, {}));
      expect(shown('days').map((frame) => Number(frame.id))).toEqual([1]);
      expect(told.filter((one) => one.ear === 'rules')).toEqual([]);
      expect(told.filter((one) => one.event.table.id === s.t('days')).map(({ ear, event }) => [ear, event.cause, Number(event.before!['booked_now']), Number(event.after!['booked_now'])])).toEqual([['mails', 'undo', 5, 0]]);
    });

    it('a file of lines and payments is history: screens look again, no rule runs and nobody is mailed', async () => {
      await s.rows(`INSERT INTO outings_orders (id, name, email, total, is_paid) VALUES (900, 'Old', 'old@example.test', 0, 0)`);
      frames = [];
      const lines = await broughtIn('lines', 'order_id,day_id,places,price\n900,1,3,10\n900,1,2,10\n');
      expect(lines['status']).toBe('succeeded');
      await broughtIn('payments', 'order_id,amount\n900,50\n');
      expect(Number((await s.rows('SELECT is_paid FROM outings_orders WHERE id = 900'))[0]!['is_paid'])).toBe(1);
      expect(told.filter((one) => one.event.cause !== undefined)).toEqual([]);
      expect(shown('days')).not.toEqual([]);
      await s.jobs();
      expect([await noted('booked'), await noted('paid'), await messages()]).toEqual([[], [], []]);
    });
  });
}
