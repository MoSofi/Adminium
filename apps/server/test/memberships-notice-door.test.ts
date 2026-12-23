// SPDX-License-Identifier: MIT
/**
 * WHAT A MEMBER IS TOLD OF A MONTH'S NOTICE, through the public door on
 * SQLite, Postgres and MySQL: the day and the sum on their page before they
 * cancel and after, the same in the receipt of the cancel page and of a letter
 * staff record, and on the app's own row. The sum is for who pays: a teenager
 * whose guardian pays reads the day and nothing of the money. A stranger reads
 * neither.
 */
import { paymentAttemptsRepo, type Membership } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import type { Doc } from '../../../packages/manifest/test/memberships-fixture.js';
import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import { noticeSum } from '../src/memberships/give-back.js';
import { recordLetter } from '../src/memberships/requests.js';
import { entryOf } from '../src/memberships/settle.js';
import { createPayableSources } from '../src/payments/payables.js';
import { TEST_SECRET } from './helpers.js';
import { LEGS } from './invoicing-install.helpers.js';
import { addInterval } from './memberships-world.helpers.js';
import { openFamily, type Family } from './memberships-family.helpers.js';
import { mailOf } from './person-fixture.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.13' }));

const DAY = 86_400_000;

function withNotice(doc: Doc): void {
  const word = (doc['memberships'] as Doc[])[0]!;
  (word['plans'] as Doc)['noticeMonths'] = 'notice_months';
  (word['member'] as Doc)['endsAt'] = 'ends_at';
  const tables = (doc['requiredSchema'] as { tables: { ref: string; columns: Doc[] }[] }).tables;
  tables.find((one) => one.ref === 'membership_plans')!.columns.push({ ref: 'notice_months', type: 'int', nullable: true });
  tables.find((one) => one.ref === 'memberships')!.columns.push({ ref: 'ends_at', type: 'timestamptz', nullable: true });
  const entries = doc['publicAccess'] as { table: string; select: string[] }[];
  entries.find((one) => one.table === 'membership_plans')!.select.push('notice_months');
  doc['compatibility'] = { minAdminiumVersion: '0.4.13' };
}

/** The clock of the family's app. */
const ZONE = 'Europe/Berlin';

type Money = { amount: string; currency: string } | null;
type Line = { id: string; status: string; endsAt: string | null; givesBack: Money; cancelTakesAt: string | null; cancelGivesBack: Money; actions: string[]; paidByOther: boolean };

describe.each(LEGS)('a month’s notice, as its member reads it — %s', (dialect, available) => {
  let f: Family;
  const s: Record<'gus' | 'ida' | 'sam', string> = {} as never;
  const lines = async (session: string) => ((await f.g.request('GET', '/memberships/mine', { session })).json() as { data: { memberships: Line[] } }).data.memberships;
  const line = async (session: string, id: string) => (await lines(session)).find((one) => one.id === id);
  const post = (session: string, path: string, id: string) => f.g.request('POST', `/memberships/${path}`, { payload: { id }, session });
  const row = async (one: Membership) => (await f.h.rows(`select * from memberships where id = ${one.memberKey!}`))[0]!;
  let start: number;
  let paid = 0;
  /** A yearly membership renewed three months ago, both years paid online. */
  const yearly = async (customer: number, payer: number | null): Promise<Membership> => {
    const renewal = addInterval(start, 'year', 1);
    const through = addInterval(start, 'year', 2);
    const held = await f.member({ customerKey: String(customer), payerKey: payer === null ? null : String(payer), memberKey: await f.memberRow(customer, payer), planKey: '8', priceAmount: '190.00' });
    await f.h.meta.db.updateTable('adminium_memberships').set({ createdAt: start }).where('id', '=', held.id).execute();
    for (const [startsAt, endsAt] of [[start, renewal], [renewal, through]] as const) {
      const made = (await paymentAttemptsRepo(f.h.meta).create({ provider: 'demo', mode: 'live', accountId: null, payable: { kind: 'profile', connectionId: f.h.connectionId, tableName: f.tableId('membership_periods'), rowKey: String((paid += 1)) }, payableLabel: 'Yearly', amount: '190.00', currency: 'EUR', linkId: null, nonce: `n${String(paid)}`.padEnd(22, 'x'), createdBy: null }))!;
      await f.repo().addPeriod({ membershipId: held.id, kind: 'period', state: 'paid', amount: '190.00', currency: 'EUR', startsAt, endsAt, attemptId: made.id, periodKey: null, providerRef: null }, startsAt);
      await f.h.meta.db.updateTable('adminium_payment_attempts').set({ state: 'recorded' }).where('id', '=', made.id).execute();
    }
    return (await f.repo().move(held.id, held.version, { paidThrough: through, renewsOn: through }))!;
  };
  /** The day and the sum a cancel now comes to, worked out apart from the route. */
  const expected = async (one: Membership) => {
    // A month after today where the app is, to the last moment of that day there.
    const [year, month, day] = new Intl.DateTimeFormat('en-CA', { timeZone: ZONE }).format(new Date()).split('-').map(Number) as [number, number, number];
    const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
    const asUtc = Date.UTC(year, month, Math.min(day, last) + 1) - 1;
    const there = Date.parse(`${new Date(asUtc).toLocaleString('sv-SE', { timeZone: ZONE }).replace(' ', 'T')}.999Z`);
    const endsAt = asUtc - (there - asUtc);
    return { endsAt: new Date(endsAt).toISOString(), back: { amount: (await noticeSum(f.h.meta, await f.repo().periodsOf(one.id), endsAt, ZONE))!, currency: 'EUR' } };
  };

  beforeAll(async () => {
    if (!available) return;
    start = Date.now() - 455 * DAY;
    f = await openFamily(dialect, withNotice);
    // A new connection takes the machine's own zone.
    await f.h.meta.db.updateTable('adminium_connections').set({ timezone: ZONE }).where('id', '=', f.h.connectionId).execute();
    const yes = dialect === 'postgres' ? 'true' : '1';
    await f.h.rows(`insert into membership_plans (id, name, price, period, period_count, trial_days, active, joining_fee, max_periods, minimum_periods, notice_months) values (8, 'Yearly', 190.00, 'year', 1, 0, ${yes}, null, null, null, 1)`);
    s.gus = await f.g.signIn('gus@example.com');
    s.ida = await f.g.signIn('ida@example.com');
    s.sam = await f.g.signIn('sam@example.com');
  }, 240_000);
  afterAll(async () => {
    if (available) await f.close();
  });

  it.skipIf(!available)('names a plan’s months of notice to whoever may join, and none where it has none', async () => {
    const res = (await f.g.request('GET', '/memberships/available')).json() as { data: { plans: { key: string; noticeMonths: number | null }[] } };
    expect(Object.fromEntries(res.data.plans.map((one) => [one.key, one.noticeMonths]))).toEqual({ '7': null, '8': 1 });
  });

  it.skipIf(!available)('says the day and the sum before the cancel and after, and takes both back', async () => {
    const own = await yearly(1, null);
    const want = await expected(own);
    expect(Number(want.back.amount)).toBeGreaterThan(80);
    expect(await line(s.gus, own.id)).toMatchObject({ endsAt: null, givesBack: null, cancelTakesAt: want.endsAt, cancelGivesBack: want.back });
    expect((await post(s.gus, 'cancel', own.id)).statusCode).toBe(200);
    expect(await line(s.gus, own.id)).toMatchObject({ status: 'cancelling', endsAt: want.endsAt, givesBack: want.back, cancelTakesAt: null, cancelGivesBack: null, actions: expect.arrayContaining(['undo-cancel']) });
    const stored = await row(own);
    const at = stored['ends_at'];
    // SQLite keeps the server's own wall clock.
    const kept = at instanceof Date ? at.getTime() : new Date(String(at).replace(' ', 'T')).getTime();
    // To the second: a database may keep no more of a moment.
    expect(Math.abs(kept - Date.parse(want.endsAt))).toBeLessThanOrEqual(1000);
    expect(kept).toBeLessThan(own.paidThrough!);
    expect(await line(s.sam, own.id), 'nobody else reads any of it').toBeUndefined();
    expect((await post(s.sam, 'undo-cancel', own.id)).statusCode).toBe(404);
    expect((await post(s.gus, 'undo-cancel', own.id)).statusCode).toBe(200);
    expect(await line(s.gus, own.id)).toMatchObject({ status: 'active', endsAt: null, givesBack: null, cancelTakesAt: want.endsAt });
    expect((await row(own))['ends_at']).toBeNull();
  });

  it.skipIf(!available)('says the sum to who pays, and to the member only the day', async () => {
    const hers = await yearly(4, 1);
    const want = await expected(hers);
    expect(await line(s.ida, hers.id)).toMatchObject({ paidByOther: true, actions: [], cancelTakesAt: null, cancelGivesBack: null, givesBack: null });
    expect((await post(s.ida, 'cancel', hers.id)).statusCode).toBe(403);
    expect((await post(s.gus, 'cancel', hers.id)).statusCode).toBe(200);
    expect(await line(s.gus, hers.id)).toMatchObject({ endsAt: want.endsAt, givesBack: want.back });
    expect(await line(s.ida, hers.id)).toMatchObject({ endsAt: want.endsAt, givesBack: null });
    await f.repo().move(hers.id, (await f.repo().get(hers.id))!.version, { status: 'ended' });
  });

  it.skipIf(!available)('says both in the receipt of the cancel page, and nothing of either on the page itself', async () => {
    const own = (await f.repo().forCustomer(f.name(), '1')).find((one) => one.live)!;
    const want = await expected(own);
    const res = await f.g.request('POST', '/memberships/cancel-form', { payload: { name: 'Gus Berg', email: 'gus@example.com' }, proof: 'claim' });
    expect(res.statusCode, res.body).toBe(202);
    expect(res.body).not.toContain(want.back.amount);
    await f.drainForms();
    expect(await f.repo().get(own.id)).toMatchObject({ status: 'cancelling', cancelledBy: 'form', noticeEnd: Date.parse(want.endsAt) });
    const [mail] = (await mailOf(f.h.meta)).filter((one) => one.template === 'membership-cancel-received').slice(-1);
    expect(mail!.to).toBe('gus@example.com');
    expect(mail!.text).toContain(`Your membership ends on ${new Intl.DateTimeFormat('en-US', { day: 'numeric', month: 'long', year: 'numeric', timeZone: ZONE }).format(new Date(want.endsAt))}.`);
    expect(mail!.text).toContain(`We refund €${want.back.amount} to you`);
    await f.repo().move(own.id, (await f.repo().get(own.id))!.version, { status: 'ended' });
  });

  it.skipIf(!available)('counts a letter from its arrival: ended at once with its days back when that month is over', async () => {
    const asked: string[] = [];
    const sources = createPayableSources({ meta: f.h.meta, manager: f.h.manager });
    const deps = { meta: f.h.meta, sources, subscriptionFor: async () => ({ ok: false, code: 'NOT_INSTALLED', message: 'no' }) as never, enqueue: async () => undefined, secret: TEST_SECRET, crypto: dsnCryptoFromSecret(TEST_SECRET), refund: async (_id: string, amount: string) => asked.push(amount) > 0 };
    const letter = async (one: Membership, receivedAt: number) => recordLetter(deps as never, (await entryOf(await f.repo().settingsFor(one)))!, one, { receivedAt, kind: 'ordinary', reason: null, endsOn: null, locale: 'en_US' });

    // Ten days ago: it ends a month after that, not after today.
    const soon = await yearly(5, null);
    const arrived = Date.now() - 10 * DAY;
    const done = await letter(soon, arrived);
    if (!done.ok) throw new Error(done.message);
    const monthOn = addInterval(arrived, 'month', 1);
    expect(done.endsAt! - monthOn).toBeLessThan(DAY);
    expect(done.endsAt! - monthOn).toBeGreaterThanOrEqual(0);
    expect(asked).toEqual([]);
    await f.repo().move(soon.id, (await f.repo().get(soon.id))!.version, { status: 'ended' });

    // Forty-five days ago: that month is over. It ends now, and the days since are given back too.
    const late = await yearly(5, null);
    const then = Date.now() - 45 * DAY;
    expect(await letter(late, then)).toMatchObject({ ok: true });
    const gone = (await f.repo().get(late.id))!;
    expect(gone).toMatchObject({ status: 'ended', withdrawal: 'notice' });
    expect(gone.noticeEnd!).toBeLessThan(Date.now());
    expect(asked).toEqual([await noticeSum(f.h.meta, await f.repo().periodsOf(late.id), gone.noticeEnd, ZONE)]);
  });
});
