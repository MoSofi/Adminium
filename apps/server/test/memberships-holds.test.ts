// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE HOLDS GATE, through the public door, on SQLite, Postgres and MySQL.
 *
 * A read of classes is open only to a member, and shows only the classes of
 * services their plan covers (`plan_services`); a booking is open only to a
 * person with an active enrolment, for its class. Nobody signed in is the
 * 404 a session's entry is; a person who holds nothing is refused
 * `PUBLIC_NOT_HOLDING`; an ended membership, and a test one outside a
 * rehearsal, hold nothing. The gate reads meta and the app's rows only, so no
 * payment service is ever asked.
 */
import { validateManifest } from '@adminium/manifest';
import { membershipsRepo, snapshotsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { app as studio } from '../../../packages/manifest/test/memberships-fixture.js';
import { installInvoicing, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';
import { guest, mailReady } from './person-fixture.js';
import { servePublic, type Served } from './public-lane.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.13' }));
// The memberships word installs here as it will once the release runs it.
vi.mock('../src/crud/unbuilt-rules.js', async (original) => ({ ...(await original<typeof import('../src/crud/unbuilt-rules.js')>()), refuseUnbuiltManifest: () => undefined }));

const DAY = 86_400_000;

type Doc = Record<string, unknown>;

const pk = { ref: 'id', type: 'int', role: 'pk' };

function manifest(): Doc {
  const doc = studio();
  const schema = doc['requiredSchema'] as { tables: Doc[] };
  schema.tables.push(
    { ref: 'services', columns: [pk, { ref: 'name', type: 'text', maxLength: 120 }] },
    { ref: 'plan_services', columns: [pk, { ref: 'plan_id', type: 'fk', references: 'membership_plans' }, { ref: 'service_id', type: 'fk', references: 'services' }] },
    { ref: 'classes', columns: [pk, { ref: 'name', type: 'text', maxLength: 120 }, { ref: 'service_id', type: 'fk', references: 'services' }] },
    { ref: 'enrolments', columns: [pk, { ref: 'customer_id', type: 'fk', references: 'customers' }, { ref: 'class_id', type: 'fk', references: 'classes' }, { ref: 'status', type: 'enum', enum: ['active', 'left'], default: 'active' }] },
    // A second row source: a drop-in pass for one class.
    { ref: 'passes', columns: [pk, { ref: 'customer_id', type: 'fk', references: 'customers' }, { ref: 'class_id', type: 'fk', references: 'classes' }, { ref: 'state', type: 'enum', enum: ['valid', 'used'], default: 'valid' }] },
    { ref: 'bookings', columns: [pk, { ref: 'customer_id', type: 'fk', references: 'customers' }, { ref: 'class_id', type: 'fk', references: 'classes' }] },
  );
  doc['frontends'] = [
    { side: 'staff', kind: 'spa', entry: 'index.html' },
    { side: 'customer', kind: 'spa', entry: 'index.html' },
  ];
  doc['publicAccess'] = [
    { table: 'customers', methods: ['GET'], select: ['name', 'email'], claim: { verify: 'email-link', email: 'email' }, humanCheck: true },
    {
      table: 'classes',
      methods: ['GET'],
      select: ['id', 'name', 'service_id'],
      level: 'verified',
      holds: { membership: { table: 'memberships', cover: { table: 'plan_services', plan: 'plan_id', column: 'service_id', row: 'service_id' } } },
    },
    {
      table: 'bookings',
      methods: ['POST'],
      select: ['id', 'class_id'],
      writable: ['class_id'],
      claimedBy: { table: 'customers', column: 'customer_id' },
      level: 'verified',
      holds: {
        rows: [
          { table: 'enrolments', by: 'customer_id', where: [{ column: 'status', in: ['active'] }], match: { column: 'class_id', row: 'class_id' } },
          { table: 'passes', by: 'customer_id', where: [{ column: 'state', in: ['valid'] }], match: { column: 'class_id', row: 'class_id' } },
        ],
      },
    },
  ];
  return doc;
}

describe.each(LEGS)('the holds gate — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let shop: Served;
  let g: ReturnType<typeof guest>;
  let mia: string;
  let membersTable: string;

  beforeAll(async () => {
    if (!available) return;
    const parsed = validateManifest(manifest());
    if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
    h = await installInvoicing(dialect, manifest());
    const tables = (JSON.parse(JSON.stringify((await snapshotsRepo(h.meta).latest(h.connectionId))!.schema)) as { tables: { id: string; name: string }[] }).tables;
    membersTable = tables.find((one) => one.name === 'memberships')!.id;
    expect(await membershipsRepo(h.meta).settingsOfApp(h.connectionId, 'studio')).toHaveLength(1);
    await mailReady(h.meta);
    const yes = dialect === 'postgres' ? 'true' : '1';
    await h.rows(`insert into customers (id, name, email) values (1, 'Mia', 'mia@example.com'), (2, 'Noor', 'noor@example.com')`);
    await h.rows(`insert into membership_plans (id, name, price, period, period_count, trial_days, active, joining_fee, max_periods, minimum_periods) values (7, 'Yoga', 30.00, 'month', 1, null, ${yes}, null, null, null)`);
    await h.rows(`insert into services (id, name) values (1, 'Yoga'), (2, 'Pilates')`);
    await h.rows(`insert into plan_services (id, plan_id, service_id) values (1, 7, 1)`);
    await h.rows(`insert into classes (id, name, service_id) values (1, 'Morning yoga', 1), (2, 'Evening yoga', 1), (3, 'Reformer', 2)`);
    const keys = (h.reply['publicAccess'] as { keys: Record<string, string> }).keys;
    shop = await servePublic(h, keys['customer']!);
    g = guest(shop, h);
    mia = await g.signIn('mia@example.com');
  }, 240_000);
  afterAll(async () => {
    if (!available) return;
    await shop.close();
    await h.close();
  });

  const start = (over: Partial<Parameters<ReturnType<typeof membershipsRepo>['start']>[0]> = {}) =>
    membershipsRepo(h.meta).start({ connectionId: h.connectionId, appKey: 'studio', membersTable, customerKey: '1', way: 'link', provider: null, mode: 'live', planKey: '7', priceAmount: '30.00', currency: 'EUR', quantity: 1, status: 'active', ...over });

  it.skipIf(!available)('opens classes only to a member, and only those their plan covers', async () => {
    const nobody = await g.request('GET', '/records/classes_verified');
    // Nobody signed in: the door's one 404, as for any entry read by a session alone.
    expect(nobody.statusCode, nobody.body).toBe(404);
    const none = await g.request('GET', '/records/classes_verified', { session: mia });
    expect(none.statusCode, none.body).toBe(403);
    expect(none.json()).toMatchObject({ error: { code: 'PUBLIC_NOT_HOLDING' } });

    // A test membership holds nothing outside a rehearsal.
    const test = await start({ mode: 'test' });
    if (!test.ok) throw new Error('slot taken');
    expect((await g.request('GET', '/records/classes_verified', { session: mia })).statusCode).toBe(403);
    await membershipsRepo(h.meta).move(test.membership.id, test.membership.version, { status: 'ended' });

    const live = await start();
    if (!live.ok) throw new Error('slot taken');
    const paid = await membershipsRepo(h.meta).move(live.membership.id, live.membership.version, { paidThrough: Date.now() + 20 * DAY });
    const held = await g.request('GET', '/records/classes_verified', { session: mia });
    expect(held.statusCode, held.body).toBe(200);
    expect((held.json() as { data: { name: string }[] }).data.map((row) => row.name).sort()).toEqual(['Evening yoga', 'Morning yoga']);
    expect(held.headers['cache-control']).toContain('no-store');

    // Past its paid time a pay-link member holds nothing.
    await membershipsRepo(h.meta).move(paid!.id, paid!.version, { paidThrough: Date.now() - DAY });
    expect((await g.request('GET', '/records/classes_verified', { session: mia })).statusCode).toBe(403);
  });

  it.skipIf(!available)('opens a booking only for a class the person is enrolled in', async () => {
    const before = await g.request('POST', '/records/bookings_verified', { payload: { values: { class_id: 1 } }, session: mia });
    expect(before.statusCode, before.body).toBe(403);
    expect(before.json()).toMatchObject({ error: { code: 'PUBLIC_NOT_HOLDING' } });
    await h.rows(`insert into enrolments (id, customer_id, class_id, status) values (1, 1, 1, 'active'), (2, 1, 3, 'left'), (3, 2, 2, 'active')`);
    const booked = await g.request('POST', '/records/bookings_verified', { payload: { values: { class_id: 1 } }, session: mia });
    expect(booked.statusCode, booked.body).toBe(201);
    // An enrolment that was left, and someone else's, open nothing.
    for (const classId of [2, 3]) {
      const res = await g.request('POST', '/records/bookings_verified', { payload: { values: { class_id: classId } }, session: mia });
      expect(res.statusCode, `${classId}: ${res.body}`).toBe(403);
    }
  });

  it.skipIf(!available)('opens a booking by any one of its row sources: a valid pass beside the enrolments', async () => {
    await h.rows(`insert into passes (id, customer_id, class_id, state) values (1, 1, 2, 'valid'), (2, 1, 3, 'used')`);
    const passed = await g.request('POST', '/records/bookings_verified', { payload: { values: { class_id: 2 } }, session: mia });
    expect(passed.statusCode, passed.body).toBe(201);
    // The enrolment still opens its class; a used pass opens nothing.
    expect((await g.request('POST', '/records/bookings_verified', { payload: { values: { class_id: 1 } }, session: mia })).statusCode).toBe(201);
    expect((await g.request('POST', '/records/bookings_verified', { payload: { values: { class_id: 3 } }, session: mia })).statusCode).toBe(403);
  });
});
