// SPDX-License-Identifier: MIT
/**
 * `forget.copies`: "delete my details" also blanks the person's copies on the
 * rows linked to them, on every engine, as the person themselves.
 *
 *  - their linked rows lose the declared copies, in one transaction with their
 *    own row, and nothing else on the row moves;
 *  - a row that holds the same typed address with no link, and another
 *    customer's row, stay as they are;
 *  - a table the law keeps stays whole, but for a copy declared `evenIfKept`,
 *    one on its own row or on a row reached through its parent (a receipt's
 *    line, through the receipt);
 *  - the files their blanked rows and their own row named go with them, and
 *    nobody else's do;
 *  - a file that another row, or another column, names as well stays;
 *  - while a hold is in the way nothing at all is deleted, the answer does not
 *    say why, and what they asked for waits for the team;
 *  - no rule, mail or hook runs for the rows blanked;
 *  - an app without the word behaves as before.
 */
import { validateManifest } from '@adminium/manifest';
import { auditRepo, filesRepo, holdsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { LET_GO_JOB } from '../src/privacy/let-go.js';
import { loadSnapshotView } from '../src/data-io/snapshot-view.js';

// A copy reached through its parent row is read from the release to come.
vi.mock('../src/version.js', () => ({ APP_VERSION: '0.3.83' }));

import { installInvoicing, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';
import { guest, mailReady, shopManifest } from './person-fixture.js';
import { servePublic } from './public-lane.helpers.js';

type Doc = Record<string, unknown>;

function shop(word: boolean): Doc {
  const manifest = shopManifest({
    entries: (entries) =>
      entries.map((entry) => (entry['table'] === 'customers' && entry['forget'] !== undefined ? { ...entry, forget: { columns: ['email', 'name', 'phone', ...(word ? ['portrait'] : [])], stamp: 'forgotten_at', ...(word ? { copies: true } : {}) } } : entry)),
  });
  const tables = (manifest['requiredSchema'] as { tables: Doc[] }).tables;
  const file = (ref: string) => ({ ref, type: 'text', maxLength: 64, nullable: true, rules: { file: { accept: ['png'], maxBytes: 1_048_576 } } });
  const columnsOf = (ref: string) => tables.find((table) => table['ref'] === ref)!['columns'] as Doc[];
  columnsOf('customers').push(file('portrait'));
  // What they sent in, and what staff put on the order: no copy of theirs.
  columnsOf('orders').push(file('photo'), file('worksheet'));
  tables.push({
    ref: 'receipts',
    keep: { law: 'tax' },
    columns: [
      { ref: 'id', type: 'int', role: 'pk' },
      { ref: 'customer_id', type: 'fk', references: 'customers', nullable: true },
      { ref: 'buyer_email', type: 'text', maxLength: 254, nullable: true },
      { ref: 'buyer_phone', type: 'text', maxLength: 32, nullable: true },
    ],
  });
  tables.push({
    ref: 'receipt_lines',
    keep: { law: 'tax' },
    columns: [
      { ref: 'id', type: 'int', role: 'pk' },
      { ref: 'receipt_id', type: 'fk', references: 'receipts', nullable: true },
      { ref: 'price', type: 'int', nullable: true },
      { ref: 'words', type: 'text', maxLength: 40, nullable: true },
    ],
  });
  (manifest['compatibility'] as Doc)['minAdminiumVersion'] = '0.3.83';
  (manifest['outbox'] as Doc)['classes'] = { 'order-placed': 'service' };
  manifest['people'] = [
    {
      table: 'customers',
      kind: 'people',
      email: 'email',
      name: 'name',
      copies: [
        { table: 'orders', column: 'email', holds: 'email', via: 'customer_id' },
        { table: 'orders', column: 'name', holds: 'name', via: 'customer_id' },
        { table: 'orders', column: 'note', holds: 'details', via: 'customer_id' },
        { table: 'orders', column: 'photo', holds: 'details', via: 'customer_id' },
        { table: 'receipts', column: 'buyer_email', holds: 'email', via: 'customer_id' },
        { table: 'receipts', column: 'buyer_phone', holds: 'details', via: 'customer_id', evenIfKept: true },
        { table: 'receipt_lines', column: 'words', holds: 'details', via: ['receipt_id', 'customer_id'], evenIfKept: true },
      ],
    },
  ];
  return manifest;
}

describe('the word', () => {
  it('is taken where a copy is kept through a link', () => {
    const checked = validateManifest(shop(true));
    expect(checked.ok, JSON.stringify(checked).slice(0, 600)).toBe(true);
  });

  it('is refused where no copy is kept through a link', () => {
    const manifest = shop(true);
    manifest['people'] = [{ table: 'customers', kind: 'people', email: 'email', name: 'name', copies: [{ table: 'orders', column: 'email', holds: 'email' }] }];
    const checked = validateManifest(manifest);
    expect(checked.ok).toBe(false);
    expect(JSON.stringify(checked)).toContain('forget');
  });

  it('needs the release that reads it', () => {
    const manifest = shop(true);
    (manifest['compatibility'] as Doc)['minAdminiumVersion'] = '0.3.70';
    const checked = validateManifest(manifest);
    expect(checked.ok).toBe(false);
    expect(JSON.stringify(checked)).toContain('publicAccess.forget.copies');
  });
});

describe.each(LEGS)('"delete my details" with its copies — %s', (dialect, available) => {
  const stand = async (word: boolean) => {
    const h = await installInvoicing(dialect, shop(word));
    await mailReady(h.meta);
    const keys = (h.reply['publicAccess'] as { keys: Record<string, string> }).keys;
    const customer = await servePublic(h, keys['customer']!);
    return { h, customer, g: guest(customer, h) };
  };
  let on: Awaited<ReturnType<typeof stand>>;
  let off: Awaited<ReturnType<typeof stand>>;
  const ids = {} as Record<string, number>;
  const files = {} as Record<string, string>;
  /** A file on a row of the app, named by one of its columns. */
  const fileOn = async (name: string, ref: string, row: number, column: string) => {
    const made = await filesRepo(on.h.meta).create({ filename: `${name}.png`, mime: 'image/png', sizeBytes: 5, sha256: '0'.repeat(64), kind: 'upload', attachedAt: Date.now(), entity: { connectionId: on.h.connectionId, table: on.h.real(ref), pk: { id: row }, label: String(row) } });
    files[name] = made.id;
    await on.h.rows(`update ${on.h.real(ref)} set ${column} = '${files[name]}' where id = ${String(row)}`);
  };

  const order = async (s: { h: InvoicingHarness; g: ReturnType<typeof guest> }, email: string, name: string, note: string) => {
    const res = await s.g.request('POST', `/records/${s.h.real('orders')}_verified_2`, { payload: { values: { email, name, note }, children: { order_items: [{ values: { dish: 'Soup', qty: 1 } }] } }, proof: 'write' });
    expect(res.statusCode, res.body).toBe(201);
    return (res.json() as { data: { id: number } }).data.id;
  };
  const orderRow = async (s: { h: InvoicingHarness }, id: number) => (await s.h.rows(`select * from ${s.h.real('orders')} where id = ${String(id)}`))[0]!;

  beforeAll(async () => {
    if (!available) return;
    on = await stand(true);
    off = await stand(false);
    ids['mine'] = await order(on, 'lea@fieldmail.io', 'Lea Stone', 'Nut allergy');
    ids['other'] = await order(on, 'max@fieldmail.io', 'Max Bell', 'Window seat');
    const [lea] = await on.h.rows(`select id from ${on.h.real('customers')} where email = 'lea@fieldmail.io'`);
    ids['lea'] = Number(lea!['id']);
    // Her address, typed on a row with no link to her.
    await on.h.rows(`insert into ${on.h.real('orders')} (email, name, note, status) values ('lea@fieldmail.io', 'Someone Else', 'Not hers', 'placed')`);
    const [unlinked] = await on.h.rows(`select id from ${on.h.real('orders')} where name = 'Someone Else'`);
    ids['unlinked'] = Number(unlinked!['id']);
    await on.h.rows(`insert into ${on.h.real('receipts')} (customer_id, buyer_email, buyer_phone) values (${String(ids['lea'])}, 'lea@fieldmail.io', '+49 30 1234567')`);
    // Her receipt's line holds the words she had printed; so does Max's.
    const [max] = await on.h.rows(`select id from ${on.h.real('customers')} where email = 'max@fieldmail.io'`);
    await on.h.rows(`insert into ${on.h.real('receipts')} (customer_id, buyer_email) values (${String(max!['id'])}, 'max@fieldmail.io')`);
    for (const [who, words] of [[ids['lea'], 'LEA'], [Number(max!['id']), 'MAX']] as const) {
      const [receipt] = await on.h.rows(`select id from ${on.h.real('receipts')} where customer_id = ${String(who)}`);
      await on.h.rows(`insert into ${on.h.real('receipt_lines')} (receipt_id, price, words) values (${String(receipt!['id'])}, 1200, '${words}')`);
    }
    await fileOn('portrait', 'customers', ids['lea']!, 'portrait');
    await fileOn('photo', 'orders', ids['mine']!, 'photo');
    await fileOn('worksheet', 'orders', ids['mine']!, 'worksheet');
    await fileOn('other', 'orders', ids['other']!, 'photo');
    const session = await on.g.signIn('lea@fieldmail.io');
    const gone = await on.g.request('DELETE', '/account', { session });
    expect(gone.statusCode, gone.body).toBe(200);
    // Sent again, with the session it ended: refused, and nothing further changes.
    const before = await orderRow(on, ids['mine']!);
    const again = await on.g.request('DELETE', '/account', { session });
    expect(again.statusCode, again.body).toBeGreaterThanOrEqual(400);
    expect(await orderRow(on, ids['mine']!)).toEqual(before);
  }, 240_000);

  afterAll(async () => {
    if (!available) return;
    await on.customer.close();
    await on.h.close();
    await off.customer.close();
    await off.h.close();
  });

  it.skipIf(!available)('blanks their linked row, and leaves its link, state and the rest', async () => {
    const row = await orderRow(on, ids['mine']!);
    expect(row['email']).not.toBe('lea@fieldmail.io');
    expect(row['name']).not.toBe('Lea Stone');
    expect(row['note']).toBeNull();
    expect(Number(row['customer_id'])).toBe(ids['lea']);
    expect(row['status']).toBe('placed');
    expect(Number(row['item_count'])).toBe(1);
  });

  it.skipIf(!available)('takes the files those rows and their own named, and nobody else\'s', async () => {
    const left: string[] = [];
    for (const [name, id] of Object.entries(files)) if ((await filesRepo(on.h.meta).findById(id)) !== null) left.push(name);
    expect(left.sort()).toEqual(['other', 'worksheet']);
    // Written down before the delete stood, should the server stop in between: found done when it is looked at.
    expect((await on.h.meta.db.selectFrom('adminium_jobs').select('kind').where('kind', '=', LET_GO_JOB).execute()).length).toBe(2);
  });

  it.skipIf(!available)("leaves another customer's row", async () => {
    const row = await orderRow(on, ids['other']!);
    expect([row['email'], row['name'], row['note']]).toEqual(['max@fieldmail.io', 'Max Bell', 'Window seat']);
  });

  it.skipIf(!available)('leaves a row that only holds the same typed address', async () => {
    const row = await orderRow(on, ids['unlinked']!);
    expect([row['email'], row['name'], row['note']]).toEqual(['lea@fieldmail.io', 'Someone Else', 'Not hers']);
  });

  it.skipIf(!available)('leaves a table the law keeps, but for a detail the record does not need', async () => {
    const [row] = await on.h.rows(`select buyer_email, buyer_phone from ${on.h.real('receipts')} where customer_id = ${String(ids['lea'])}`);
    expect(row!['buyer_email']).toBe('lea@fieldmail.io');
    expect(row!['buyer_phone']).toBeNull();
  });

  it.skipIf(!available)("empties the words on her receipt's line, reached through the receipt, and leaves Max's", async () => {
    const lines = await on.h.rows(`select price, words from ${on.h.real('receipt_lines')}`);
    expect(lines.map((line) => [Number(line['price']), line['words']]).sort((a, b) => String(a[1]).localeCompare(String(b[1])))).toEqual([
      [1200, 'MAX'],
      [1200, null],
    ]);
  });

  it.skipIf(!available)('empties their own row as before', async () => {
    const [row] = await on.h.rows(`select email, name, forgotten_at from ${on.h.real('customers')} where id = ${String(ids['lea'])}`);
    expect([row!['email'], row!['name']]).toEqual([null, null]);
    expect(row!['forgotten_at']).not.toBeNull();
  });

  it.skipIf(!available)('tells the calendar sync which rows lost a name, so a staff calendar loses it too', async () => {
    const id = await order(on, 'zoe@fieldmail.io', 'Zoe Hart', 'Corner table');
    const session = await on.g.signIn('zoe@fieldmail.io');
    const told = vi.spyOn(on.customer.composed.calendarSync, 'onErased');
    try {
      const gone = await on.g.request('DELETE', '/account', { session });
      expect(gone.statusCode, gone.body).toBe(200);
      expect(told).toHaveBeenCalledTimes(1);
      expect(told.mock.calls[0]![0].rows.some((row) => row.key === String(id))).toBe(true);
    } finally {
      told.mockRestore();
    }
  });

  it.skipIf(!available)('takes their words out of the audit log and the removed-row history', async () => {
    const id = await order(on, 'yan@fieldmail.io', 'Yan Cole', 'Peanut allergy');
    const orders = (await loadSnapshotView(on.h.meta, on.h.connectionId)).model.tables.find((table) => table.name === on.h.real('orders'))!.id;
    const entity = { connectionId: on.h.connectionId, table: orders, pk: { id }, label: String(id) };
    await auditRepo(on.h.meta).append({ actorKind: 'user', actorId: null, actorLabel: 'The desk', category: 'data', action: 'data.update', entity, changes: { before: { name: 'Yan Cole', note: 'Peanut allergy' }, after: { note: 'Peanut allergy, severe' } } });
    await on.h.meta.db
      .insertInto('adminium_removed_rows')
      .values({ id: `rmv_${String(id)}`, connectionId: on.h.connectionId, entityTable: orders, entityId: String(id), pk: JSON.stringify({ id }), via: '', parentTable: '', parentValue: '', removedAt: Date.now(), actorKind: 'user', actorId: null, actorLabel: 'The desk', reason: null, image: JSON.stringify({ id, name: 'Yan Cole', note: 'Peanut allergy' }) })
      .execute();
    const session = await on.g.signIn('yan@fieldmail.io');
    const gone = await on.g.request('DELETE', '/account', { session });
    expect(gone.statusCode, gone.body).toBe(200);
    const logged = await on.h.meta.db.selectFrom('adminium_audit_log').select('changes').where('action', '=', 'data.update').where('entityId', '=', String(id)).execute();
    expect(logged).toHaveLength(1);
    expect(JSON.stringify(logged[0]!.changes)).not.toMatch(/Yan Cole|Peanut/);
    const kept = await on.h.meta.db.selectFrom('adminium_removed_rows').select('image').where('id', '=', `rmv_${String(id)}`).executeTakeFirstOrThrow();
    expect(JSON.stringify(kept.image)).not.toMatch(/Yan Cole|Peanut/);
  });

  const there = async (name: string) => (await filesRepo(on.h.meta).findById(files[name]!)) !== null;
  const customerOf = async (email: string) => Number((await on.h.rows(`select id from ${on.h.real('customers')} where email = '${email}'`))[0]!['id']);
  const tableId = async (ref: string) => (await loadSnapshotView(on.h.meta, on.h.connectionId)).model.tables.find((table) => table.name === on.h.real(ref))!.id;

  it.skipIf(!available)('keeps a file that another row, or another column of the row, names as well', async () => {
    const mine = await order(on, 'ann@fieldmail.io', 'Ann Reed', 'Aisle');
    const theirs = await order(on, 'bob@fieldmail.io', 'Bob Lane', 'Bench');
    await fileOn('shared', 'orders', mine, 'photo');
    await on.h.rows(`update ${on.h.real('orders')} set photo = '${files['shared']!}' where id = ${String(theirs)}`);
    const twice = await order(on, 'cat@fieldmail.io', 'Cat Moss', 'Corner');
    await fileOn('twice', 'orders', twice, 'photo');
    await on.h.rows(`update ${on.h.real('orders')} set worksheet = '${files['twice']!}' where id = ${String(twice)}`);
    for (const email of ['ann@fieldmail.io', 'cat@fieldmail.io']) {
      const gone = await on.g.request('DELETE', '/account', { session: await on.g.signIn(email) });
      expect(gone.statusCode, gone.body).toBe(200);
    }
    expect([(await orderRow(on, mine))['photo'], (await orderRow(on, twice))['photo']]).toEqual([null, null]);
    expect([await there('shared'), await there('twice')]).toEqual([true, true]);
  });

  it.skipIf(!available)('deletes nothing while a hold is in the way, does not say why, and keeps what they asked for', async () => {
    const mine = await order(on, 'hal@fieldmail.io', 'Hal Marsh', 'By the door');
    const hal = await customerOf('hal@fieldmail.io');
    await fileOn('held', 'orders', mine, 'photo');
    const whole = async () => JSON.stringify([await orderRow(on, mine), await on.h.rows(`select * from ${on.h.real('customers')} where id = ${String(hal)}`)]);
    const before = await whole();
    const holds = holdsRepo(on.h.meta);
    const input = { connectionId: on.h.connectionId, appKey: 'shop', personTable: await tableId('customers'), reason: 'A claim at court', placedBy: 'usr_keeper' };
    const own = await holds.place({ ...input, personKey: String(hal) });

    const session = await on.g.signIn('hal@fieldmail.io');
    const ask = async () => {
      const said = await on.g.request('DELETE', '/account', { session });
      expect(said.statusCode, said.body).toBe(409);
      expect(said.json()).toMatchObject({ error: { code: 'PUBLIC_FORGET_LATER', message: "We can't delete this right now. Your request has reached the team." } });
      expect(said.body).not.toMatch(/hold|held|court|claim|legal|dispute/i);
      expect(await whole()).toBe(before);
      expect(await there('held')).toBe(true);
    };
    await ask();
    const first = (await holds.asked()).find((one) => one.id === own.id)!.asks;
    expect(first).toEqual([{ table: input.personTable, key: String(hal), email: 'email', choice: null, at: expect.any(Number) }]);
    // Asked twice: still signed in, one request, the first day.
    await ask();
    expect((await holds.asked()).find((one) => one.id === own.id)!.asks).toEqual(first);
    await holds.lift(own.id, 'usr_keeper');

    // Somebody else's hold that keeps the order is as much in the way of emptying it.
    const other = await holds.place({ ...input, personKey: '999999' });
    await holds.replaceKeys(other.id, [{ connectionId: on.h.connectionId, tableRef: await tableId('orders'), rowKey: String(mine) }]);
    await ask();
    await holds.lift(other.id, 'usr_keeper');

    // A hold on somebody else entirely is in nobody's way.
    const max = await holds.place({ ...input, personKey: String(await customerOf('max@fieldmail.io')) });
    const gone = await on.g.request('DELETE', '/account', { session });
    expect(gone.statusCode, gone.body).toBe(200);
    expect((await orderRow(on, mine))['note']).toBeNull();
    expect(await there('held')).toBe(false);
    await holds.lift(max.id, 'usr_keeper');
  });

  it.skipIf(!available)('without the word, the rows linked to them stay as they were', async () => {
    const id = await order(off, 'nia@fieldmail.io', 'Nia Holt', 'Quiet table');
    const [nia] = await off.h.rows(`select id from ${off.h.real('customers')} where email = 'nia@fieldmail.io'`);
    await off.h.rows(`insert into ${off.h.real('receipts')} (customer_id, buyer_email, buyer_phone) values (${String(nia!['id'])}, 'nia@fieldmail.io', '+49 30 7654321')`);
    const [niaReceipt] = await off.h.rows(`select id from ${off.h.real('receipts')} where customer_id = ${String(nia!['id'])}`);
    await off.h.rows(`insert into ${off.h.real('receipt_lines')} (receipt_id, price, words) values (${String(niaReceipt!['id'])}, 900, 'NIA')`);
    const session = await off.g.signIn('nia@fieldmail.io');
    const gone = await off.g.request('DELETE', '/account', { session });
    expect(gone.statusCode, gone.body).toBe(200);
    const row = await orderRow(off, id);
    expect([row['email'], row['name'], row['note']]).toEqual(['nia@fieldmail.io', 'Nia Holt', 'Quiet table']);
    // A copy marked to go in any case goes all the same, and only that one.
    const [receipt] = await off.h.rows(`select buyer_email, buyer_phone from ${off.h.real('receipts')} where customer_id = ${String(nia!['id'])}`);
    expect([receipt!['buyer_email'], receipt!['buyer_phone']]).toEqual(['nia@fieldmail.io', null]);
    const [line] = await off.h.rows(`select price, words from ${off.h.real('receipt_lines')} where receipt_id = ${String(niaReceipt!['id'])}`);
    expect([Number(line!['price']), line!['words']]).toEqual([900, null]);
  });
});
