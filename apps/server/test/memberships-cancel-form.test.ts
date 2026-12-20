// SPDX-License-Identifier: MIT
/**
 * THE PUBLIC CANCEL FORM, through the public door, on SQLite, Postgres and
 * MySQL, with a studio app installed whose memberships are switched on.
 *
 * The form needs no session: a name, an address and a human check. It
 * answers 202 with the masked address whatever the address is. The job then
 * cancels the one live membership of the person with that address whose
 * name agrees, at its period's end, and mails at once when the cancellation
 * arrived and when the membership ends. A name that does not agree, or an
 * address that is nobody's, cancels nothing: the address is told someone
 * will look, and the payment managers are told whom to look up. Three
 * receipts a day per address, the fourth held.
 *
 * A cancel made here is marked as the cancel page's, with the moment it
 * arrived; a serious reason waits in the owner's list, sealed. A parent's
 * address on two children's memberships of one plan matches both, and the
 * member's first name tells them apart.
 */
import { validateManifest, type AppManifest } from '@adminium/manifest';
import { membershipsRepo, notificationsRepo, permissionsRepo, rolesRepo, snapshotsRepo, usersRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { app as studio } from '../../../packages/manifest/test/memberships-fixture.js';
import { CANCEL_FORM_JOB_KIND, momentText, namesAgree } from '../src/memberships/cancel-form.js';
import { installMemberships } from '../src/memberships/install.js';
import { installInvoicing, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';
import { guest, mailOf, mailReady } from './person-fixture.js';
import { servePublic, type Served } from './public-lane.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.13' }));

const REFS = ['customers', 'membership_plans', 'memberships', 'membership_periods', 'payments'] as const;
const DAY = 86_400_000;

function manifest(): Record<string, unknown> {
  const doc = studio();
  doc['frontends'] = [
    { side: 'staff', kind: 'spa', entry: 'index.html' },
    { side: 'customer', kind: 'spa', entry: 'index.html' },
  ];
  doc['publicAccess'] = [
    { table: 'customers', methods: ['GET'], select: ['name', 'email'], claim: { verify: 'email-link', email: 'email' }, humanCheck: true },
    { table: 'membership_plans', methods: ['GET'], select: ['id', 'name', 'price', 'period', 'period_count', 'trial_days', 'active', 'joining_fee', 'max_periods', 'minimum_periods'] },
  ];
  return doc;
}

describe('a name typed and the name on the row', () => {
  it('agree word for word, in any case and without accents, a first name with a full one', () => {
    expect(namesAgree('ada lovelace', 'Ada Lovelace')).toBe(true);
    expect(namesAgree('Ada King Lovelace', 'Ada Lovelace')).toBe(true);
    expect(namesAgree('Ada', 'Ada Lovelace')).toBe(true);
    expect(namesAgree('Zoë Müller', 'Zoe Muller')).toBe(true);
    expect(namesAgree('Ada Byron', 'Ada Lovelace')).toBe(false);
    expect(namesAgree('  ', 'Ada')).toBe(false);
  });
  it('says the moment in the app’s own zone, named', () => {
    expect(momentText(Date.UTC(2026, 11, 16, 13, 5), 'en_US', 'Europe/Berlin')).toMatch(/December 16, 2026.*02:05\s?PM.*GMT\+1/);
  });
});

describe.each(LEGS)('the public cancel form — %s', (dialect, available) => {
  let h: InvoicingHarness & { reply: Record<string, unknown> };
  let shop: Served;
  let g: ReturnType<typeof guest>;
  let tableId: (ref: string) => string;

  /** Runs the forms queued, as the worker would. */
  const drainForms = async () => {
    const queued = await h.meta.db.selectFrom('adminium_jobs').selectAll().where('kind', '=', CANCEL_FORM_JOB_KIND).where('status', '=', 'pending').orderBy('createdAt').execute();
    const entry = shop.composed.jobs.registry.get(CANCEL_FORM_JOB_KIND)!;
    for (const job of queued) {
      await entry.run(entry.schema.parse(typeof job.payload === 'string' ? JSON.parse(job.payload) : job.payload), {} as never);
      await h.meta.db.deleteFrom('adminium_jobs').where('id', '=', job.id).execute();
    }
    return queued.length;
  };
  const receipts = async (to: string) => (await mailOf(h.meta)).filter((one) => one.template === 'membership-cancel-received' && one.to === to);
  let mara: string;
  let rafa: string;
  /** What the payment manager was told to look up. */
  const looks = async () => (await notificationsRepo(h.meta).listForUser(mara, { limit: 50 })).filter((one) => one.kind === 'payments.needs-look');

  beforeAll(async () => {
    if (!available) return;
    const { memberships: _word, ...plain } = manifest();
    h = await installInvoicing(dialect, plain);
    const parsed = validateManifest(manifest());
    if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
    const tables = (JSON.parse(JSON.stringify((await snapshotsRepo(h.meta).latest(h.connectionId))!.schema)) as { tables: { id: string; name: string }[] }).tables;
    tableId = (ref) => tables.find((one) => one.name === ref)?.id ?? ref;
    await installMemberships({ meta: h.meta, manifest: parsed.manifest as AppManifest, connectionId: h.connectionId, realId: (ref) => ((REFS as readonly string[]).includes(ref) ? tableId(ref) : null), payables: { written: ['payable:membership_periods'], skipped: [] }, at: Date.now() });
    await mailReady(h.meta);
    await h.meta.db.updateTable('adminium_connections').set({ currency: 'EUR' }).where('id', '=', h.connectionId).execute();
    await h.rows(`insert into customers (id, name, email) values (1, 'Mia Weber', 'mia@example.com'), (2, 'Noor', 'noor@example.com'), (3, 'Lena Roth', 'lena@example.com')`);
    await h.rows(`insert into membership_plans (id, name, price, period, period_count, trial_days, active, joining_fee, max_periods, minimum_periods) values (7, 'Monthly', 30.00, 'month', 1, null, ${dialect === 'postgres' ? 'true' : '1'}, null, null, null)`);
    const [settings] = await membershipsRepo(h.meta).settingsOfApp(h.connectionId, 'studio');
    await membershipsRepo(h.meta).changeSettings(settings!.id, settings!.version, { enabled: true, ways: ['link'] }, null);
    const owner = await usersRepo(h.meta).create({ email: 'mara@adminium.test', name: 'Mara', status: 'active' });
    await rolesRepo(h.meta).assignToUser(owner.id, (await rolesRepo(h.meta).findBySlug('super-admin'))!.id);
    mara = owner.id;
    // A payment manager who is not the owner.
    const role = await rolesRepo(h.meta).create({ name: 'Money', slug: 'money' });
    await permissionsRepo(h.meta).grant(role.id, 'system', 'payments.manage', { allowed: true } as never);
    const manager = await usersRepo(h.meta).create({ email: 'rafa@adminium.test', name: 'Rafa', status: 'active' });
    await rolesRepo(h.meta).assignToUser(manager.id, role.id);
    rafa = manager.id;
    const keys = (h.reply['publicAccess'] as { keys: Record<string, string> }).keys;
    shop = await servePublic(h, keys['customer']!);
    g = guest(shop, h);
  }, 240_000);
  afterAll(async () => {
    if (!available) return;
    await shop.close();
    await h.close();
  });

  /** A live pay-link membership, paid a month ahead. */
  const member = async (customerKey: string) => {
    const started = await membershipsRepo(h.meta).start({ connectionId: h.connectionId, appKey: 'studio', membersTable: tableId('memberships'), customerKey, way: 'link', provider: null, mode: 'live', planKey: '7', priceAmount: '30.00', currency: 'EUR', quantity: 1, status: 'active' });
    if (!started.ok) throw new Error('slot taken');
    const paid = await membershipsRepo(h.meta).move(started.membership.id, started.membership.version, { paidThrough: Date.now() + 20 * DAY, renewsOn: Date.now() + 20 * DAY }, Date.now());
    return paid!;
  };

  it.skipIf(!available)('owes a human check, and answers the same for any address', async () => {
    const payload = { name: 'Mia Weber', email: 'mia@example.com' };
    const unproved = await g.request('POST', '/memberships/cancel-form', { payload });
    expect(unproved.statusCode, unproved.body).toBe(403);
    const bad = await g.request('POST', '/memberships/cancel-form', { payload: { ...payload, email: 'not an address' }, proof: 'claim' });
    expect(bad.statusCode, bad.body).toBe(400);
    const somebody = await g.request('POST', '/memberships/cancel-form', { payload: { name: 'Mia', email: 'nobody@example.com' }, proof: 'claim' });
    expect(somebody.statusCode, somebody.body).toBe(202);
    const other = await g.request('POST', '/memberships/cancel-form', { payload: { name: 'Mia', email: 'noor@example.com' }, proof: 'claim' });
    expect(other.statusCode, other.body).toBe(202);
    expect(Object.keys((somebody.json() as { data: object }).data)).toEqual(Object.keys((other.json() as { data: object }).data));
    await drainForms();
  });

  it.skipIf(!available)('cancels the one live membership at its period’s end, and says when at once', async () => {
    const mia = await member('1');
    const res = await g.request('POST', '/memberships/cancel-form', { payload: { name: 'mia weber', email: 'Mia@Example.com' }, proof: 'claim' });
    expect(res.statusCode, res.body).toBe(202);
    expect(res.json()).toEqual({ data: { sentTo: 'm•••@e•••.com', receivedAt: expect.stringMatching(/^\d{4}-\d{2}-\d{2}T/), kind: 'ordinary', endsOn: null, plan: null } });
    expect(await drainForms()).toBe(1);
    const after = (await membershipsRepo(h.meta).get(mia.id))!;
    expect(after).toMatchObject({ status: 'cancelling', cancelAtPeriodEnd: true, cancelledBy: 'form' });
    expect(Date.parse((res.json() as { data: { receivedAt: string } }).data.receivedAt)).toBe(after.cancelReceivedAt);
    const sent = await receipts('Mia@Example.com');
    expect(sent).toHaveLength(1);
    expect(sent[0]!.text).toContain('received your cancellation on');
    expect(sent[0]!.text).toContain('Your membership ends on');
    expect(sent[0]!.text).toContain('Sign in before then');
    // What was sent, quoted back (§ 312k(4) BGB).
    expect(sent[0]!.text).toContain('Type: ordinary cancellation');
    expect(sent[0]!.text).toContain('End asked for: the earliest possible date');
    expect(sent[0]!.text).toContain('Name: mia weber');
    expect(sent[0]!.text).toContain('Membership: Monthly');
    // A second form for a membership already ending says when it ends again, and changes nothing.
    await g.request('POST', '/memberships/cancel-form', { payload: { name: 'Mia', email: 'mia@example.com' }, proof: 'claim' });
    await drainForms();
    expect((await membershipsRepo(h.meta).get(mia.id))!.version).toBe(after.version);
    expect((await receipts('mia@example.com')).at(-1)!.text).toContain('Your membership ends on');
  });

  it.skipIf(!available)('cancels nothing for a name that does not agree, nor for an address that is nobody’s: someone looks', async () => {
    const lena = await member('3');
    const before = (await looks()).length;
    await g.request('POST', '/memberships/cancel-form', { payload: { name: 'Lena Schmidt', email: 'lena@example.com' }, proof: 'claim' });
    await drainForms();
    expect((await membershipsRepo(h.meta).get(lena.id))!).toMatchObject({ status: 'active', cancelAtPeriodEnd: false });
    const told = (await receipts('lena@example.com')).at(-1)!;
    expect(told.text).toContain('Someone will look at it');
    expect(told.text).not.toContain('Your membership ends on');
    const told2 = await looks();
    expect(told2.length).toBeGreaterThan(before);
    expect(JSON.stringify(told2)).toContain('lena@example.com');
    // Nobody's address: the receipt says the same.
    expect((await receipts('nobody@example.com')).at(-1)!.text).toContain('Someone will look at it');
  });

  it.skipIf(!available)('asks a serious reason’s words, ends at the earliest meanwhile, and tells the managers the reason', async () => {
    const noReason = await g.request('POST', '/memberships/cancel-form', { payload: { name: 'Noor', email: 'noor@example.com', kind: 'extraordinary' }, proof: 'claim' });
    expect(noReason.statusCode, noReason.body).toBe(400);
    expect(noReason.json()).toMatchObject({ error: { params: { column: 'reason', problem: 'missing' } } });
    const link = await g.request('POST', '/memberships/cancel-form', { payload: { name: 'Noor', email: 'noor@example.com', kind: 'extraordinary', reason: 'see https://spam.example' }, proof: 'claim' });
    expect(link.statusCode, link.body).toBe(400);
    const noor = await member('2');
    const res = await g.request('POST', '/memberships/cancel-form', { payload: { name: 'Noor', email: 'noor@example.com', kind: 'extraordinary', reason: 'A long illness: I cannot train any more.' }, proof: 'claim' });
    expect(res.statusCode, res.body).toBe(202);
    expect(res.json()).toMatchObject({ data: { kind: 'extraordinary', endsOn: null } });
    const before = (await looks()).length;
    await drainForms();
    expect((await membershipsRepo(h.meta).get(noor.id))!).toMatchObject({ status: 'cancelling', cancelAtPeriodEnd: true });
    const sent = (await receipts('noor@example.com')).at(-1)!;
    expect(sent.text).toContain('Type: extraordinary cancellation for a serious reason');
    expect(sent.text).toContain('Reason: A long illness: I cannot train any more.');
    expect(sent.text).toContain('at the latest');
    expect(sent.text).toContain('Please do not send a doctor’s note or name an illness by e-mail');
    // The owner reads the reason; a payment manager who is not the owner learns only that one waits.
    const told = await looks();
    expect(told.length).toBeGreaterThan(before);
    expect(JSON.stringify(told)).toContain('A long illness');
    const theirs = (await notificationsRepo(h.meta).listForUser(rafa, { limit: 50 })).filter((one) => one.kind === 'payments.needs-look');
    expect(JSON.stringify(theirs)).toContain('waiting for the owner’s decision');
    expect(JSON.stringify(theirs)).not.toContain('A long illness');
    // Waiting in the owner's list, the reason and the address sealed, the ordinary end set as the fallback.
    const [request] = await membershipsRepo(h.meta).cancelRequestsFor(noor.id);
    expect(request).toMatchObject({ source: 'form', state: 'open', wishedOn: null, fallbackAt: noor.paidThrough });
    expect(request!.reason).not.toContain('illness');
    expect(request!.address).not.toContain('noor@');
  });

  it.skipIf(!available)('matches the memberships a parent’s address is on, told apart by the member’s first name', async () => {
    await h.rows(`insert into customers (id, name, email) values (8, 'Gina Gast', 'gina@example.com'), (5, 'Lena Gast', 'lena.gast@example.com'), (6, 'Tom Gast', 'tom.gast@example.com')`);
    await h.rows(`insert into memberships (id, customer_id, email, plan_id, status, way) values (501, 5, 'gina@example.com', 7, 'active', 'link'), (502, 6, 'gina@example.com', 7, 'active', 'link')`);
    const child = async (customerKey: string, memberKey: string) => {
      const one = await member(customerKey);
      return (await membershipsRepo(h.meta).move(one.id, one.version, { memberKey }, Date.now()))!;
    };
    const lena = await child('5', '501');
    const tom = await child('6', '502');
    // Two of one plan, and nothing to tell them apart: not guessed at.
    await g.request('POST', '/memberships/cancel-form', { payload: { name: 'Gina Gast', email: 'gina@example.com', plan: '7' }, proof: 'claim' });
    await drainForms();
    expect((await membershipsRepo(h.meta).get(lena.id))!.cancelAtPeriodEnd).toBe(false);
    expect((await receipts('gina@example.com')).at(-1)!.text).toContain('Someone will look at it');
    // The member's first name: the one of them.
    const named = await g.request('POST', '/memberships/cancel-form', { payload: { name: 'Gina Gast', email: 'gina@example.com', plan: '7', member: 'Tom' }, proof: 'claim' });
    expect(named.statusCode, named.body).toBe(202);
    await drainForms();
    expect((await membershipsRepo(h.meta).get(tom.id))!).toMatchObject({ status: 'cancelling', cancelledBy: 'form' });
    expect((await membershipsRepo(h.meta).get(lena.id))!.cancelAtPeriodEnd).toBe(false);
    expect((await receipts('gina@example.com')).at(-1)!.text).toContain('Your membership ends on');
    const digits = await g.request('POST', '/memberships/cancel-form', { payload: { name: 'Gina Gast', email: 'gina@example.com', member: 'Tom 2' }, proof: 'claim' });
    expect(digits.statusCode, digits.body).toBe(400);
  });

  it.skipIf(!available)('keeps a pay link running to the later day asked, and says that day', async () => {
    await h.rows(`insert into customers (id, name, email) values (4, 'Ida Holm', 'ida@example.com')`);
    const ida = await member('4');
    const day = new Date(Date.now() + 45 * DAY).toISOString().slice(0, 10);
    const res = await g.request('POST', '/memberships/cancel-form', { payload: { name: 'Ida Holm', email: 'ida@example.com', endsOn: day }, proof: 'claim' });
    expect(res.statusCode, res.body).toBe(202);
    expect(res.json()).toMatchObject({ data: { kind: 'ordinary', endsOn: day } });
    await drainForms();
    const after = (await membershipsRepo(h.meta).get(ida.id))!;
    // Paid through 20 days: the period after that reaches day 45, and it ends at that period's end.
    expect(after).toMatchObject({ status: 'active', cancelAtPeriodEnd: false });
    expect(after.endsOn).toBeGreaterThan(ida.paidThrough!);
    expect(after.endsOn! - Date.parse(`${day}T00:00:00Z`)).toBeGreaterThan(-DAY);
    const sent = (await receipts('ida@example.com')).at(-1)!;
    expect(sent.text).toContain('End asked for:');
    expect(sent.text).not.toContain('the earliest possible date');
    expect(sent.text).toContain('Your membership ends on');
    const bad = await g.request('POST', '/memberships/cancel-form', { payload: { name: 'Ida Holm', email: 'ida@example.com', endsOn: '31.03.2027' }, proof: 'claim' });
    expect(bad.statusCode, bad.body).toBe(400);
  });

  it.skipIf(!available)('sends an address three receipts a day, and holds the fourth', async () => {
    for (let i = 0; i < 4; i += 1) {
      const res = await g.request('POST', '/memberships/cancel-form', { payload: { name: 'Sam', email: 'often@example.com' }, proof: 'claim' });
      expect(res.statusCode, res.body).toBe(202);
    }
    await drainForms();
    expect(await receipts('often@example.com')).toHaveLength(3);
  });
});
