// SPDX-License-Identifier: MIT
/**
 * Two apps in a public demo, for the suites that ask what one visitor sees of
 * another: a workshop with status pages, estimates, invoices and its own
 * messages, and a studio with memberships. Installed as an operator installs
 * them, before the template is made; and everything a visitor does in them.
 */
import { membershipsRepo, outsideSendsRepo, settingsRepo, snapshotsRepo } from '@adminium/meta';
import { parseDatabaseModel } from '@adminium/engine';
import { expect } from 'vitest';

import { app as studio, withRenewalReminder } from '../../../packages/manifest/test/memberships-fixture.js';
import { mayGoWithout, workshopWithAnswers, type Doc } from '../../../packages/manifest/test/status-pages-fixture.js';
import { sha512Integrity } from '../src/add-ons/store.js';
import { channelMarkOf } from '../src/outside-sends/service.js';
import { packageTarball } from './app-bundle-helpers.js';
import { ORIGIN, type Browser, type DemoServer } from './demo-server.js';

const DAY = 86_400_000;
const day = (offset: number): string => new Date(Date.now() + offset * DAY).toISOString().slice(0, 10);

/** What is in every copy: a job with its customer, and two running memberships. */
export interface DemoApps {
  t: (app: 'workshop' | 'studio', ref: string) => string;
  /** The memberships everybody starts with, by their id in the store. */
  members: [string, string];
  /** The line to a company of a bookkeeping service nobody is signed in to. */
  books: string;
}

export async function appsInTemplate(server: DemoServer, maker: Browser): Promise<DemoApps> {
  const { meta } = server.runtime.metaStore;
  await meta.db.updateTable('adminium_connections').set({ currency: 'EUR' }).where('id', '=', server.connection).execute();
  await settingsRepo(meta).set('system.publicOrigin', ORIGIN);
  const second = studio();
  // Beside the workshop, whose tables have some of the same names.
  (second['requiredSchema'] as Doc)['prefixed'] = true;
  for (const manifest of [workshopWithAnswers(mayGoWithout), withRenewalReminder(second, 720)] as Doc[]) {
    const tarball = packageTarball({ 'manifest.json': JSON.stringify(manifest), 'staff/index.html': '<!doctype html><html><body></body></html>' });
    const staged = await maker.raw('POST', `/api/v1/apps/upload?expectedSha512=${encodeURIComponent(sha512Integrity(tarball))}`, Buffer.from(tarball) as unknown as object, { 'content-type': 'application/octet-stream' });
    expect(staged.statusCode, staged.body).toBe(200);
    const installed = await maker.send('POST', '/api/v1/apps/install', { key: manifest['key'], version: manifest['version'], connectionId: server.connection });
    expect(installed.status, JSON.stringify(installed.body)).toBe(200);
  }
  // As the operator switches it on: both apps take payments.
  await meta.db.updateTable('adminium_payable_profiles').set({ enabled: 1 }).execute();
  const model = parseDatabaseModel((await snapshotsRepo(meta).latest(server.connection))!.schema);
  const t: DemoApps['t'] = (app, ref) => model.tables.find((table) => table.name === `${app}_${ref}`)!.id;
  const make = async (app: 'workshop' | 'studio', ref: string, values: Doc): Promise<string> => {
    const made = await maker.send('POST', `/api/v1/data/${server.connection}/${t(app, ref)}`, { values });
    expect(made.status, JSON.stringify(made.body)).toBe(201);
    return String((made.body['data'] as Doc)['id']);
  };
  await make('workshop', 'customers', { name: 'Ana', email: 'ana@example.com' });
  await make('workshop', 'jobs', { number: 'J-1', customer_id: 1, state: 'waiting', bike: 'Red tourer' });
  await make('studio', 'membership_plans', { name: 'Basic', price: '30.00' });
  const members: string[] = [];
  const { db } = await server.runtime.manager.data(server.connection);
  for (const id of [1, 2]) {
    await make('studio', 'customers', { name: `Member ${String(id)}`, email: `member${String(id)}@example.com` });
    // A member is made by memberships alone, never through the table.
    await db.insertInto('studio_memberships' as never).values({ id, customer_id: id, email: `member${String(id)}@example.com`, plan_id: 1, status: 'active', way: 'link' } as never).execute();
    const started = await membershipsRepo(meta).start({ connectionId: server.connection, appKey: 'studio', membersTable: t('studio', 'memberships'), memberKey: String(id), customerKey: String(id), way: 'link', provider: null, mode: 'live', planKey: '1', priceAmount: '30.00', currency: 'EUR', quantity: 1, status: 'active' });
    if (!started.ok) throw new Error('slot taken');
    await membershipsRepo(meta).move(started.membership.id, started.membership.version, { paidThrough: Date.now() + 20 * DAY });
    members.push(started.membership.id);
  }
  const books = await outsideSendsRepo(meta).openChannel({ kind: 'books', remoteKey: 'demo:company', remoteName: 'Company', manifestId: null, accountId: null, mark: channelMarkOf('x', 'books', 'demo:company'), instanceId: 'x', origin: ORIGIN, startDay: day(-30), createdBy: null }, Date.now());
  return { t, members: members as [string, string], books: books.id };
}

/** What one visitor does in them, each word of theirs with `mark`; answers the rows made, by table. */
export async function usedBy(server: DemoServer, browser: Browser, apps: DemoApps, mark: string): Promise<{ table: string; id: string }[]> {
  const made: { table: string; id: string }[] = [];
  const at = (app: 'workshop' | 'studio', ref: string) => `/api/v1/data/${server.connection}/${apps.t(app, ref)}`;
  const ok = async (...sent: Parameters<Browser['send']>): Promise<Doc> => {
    const answer = await browser.send(...sent);
    expect(answer.status, `${sent[0]} ${sent[1]} ${JSON.stringify(answer.body)}`).toBeLessThan(300);
    return (answer.body['data'] ?? answer.body) as Doc;
  };
  const make = async (app: 'workshop' | 'studio', ref: string, values: Doc): Promise<string> => {
    const id = String((await ok('POST', at(app, ref), { values }))['id']);
    made.push({ table: apps.t(app, ref), id });
    return id;
  };

  // The workshop: a bike brought in, its estimate sent with a picture, the bike ready, thanks, and an invoice paid at the counter.
  const customer = await make('workshop', 'customers', { name: `${mark} Rider`, email: `${mark}@example.com` });
  const job = await make('workshop', 'jobs', { number: `J-${mark}`, customer_id: customer, state: 'waiting', bike: `${mark} bike` });
  const estimate = await make('workshop', 'estimates', { job_id: job, valid_until: day(7) });
  const line = await make('workshop', 'estimate_lines', { estimate_id: estimate, title: `${mark} chain`, reason: `${mark} worn`, net: '40.00', tax: '7.60', gross: '47.60' });
  await ok('PATCH', `${at('workshop', 'estimate_lines')}/${line}`, { values: { reason: `${mark} worn through` } });
  await ok('PATCH', `${at('workshop', 'estimates')}/${estimate}`, { values: { state: 'sent' } });
  await ok('PATCH', `${at('workshop', 'jobs')}/${job}`, { values: { state: 'ready' } });
  await make('workshop', 'messages', { kind: 'thanks', customer_id: customer, job_id: job });
  await make('workshop', 'messages', { kind: 'job_ready', customer_id: customer, job_id: job });
  await make('workshop', 'messages', { kind: 'job_news', customer_id: customer, job_id: job });
  const invoice = await make('workshop', 'invoices', { number: `R-${mark}`, job_id: job, due: '47.60' });
  await ok('POST', '/api/v1/payments/record-payment', { connectionId: server.connection, table: apps.t('workshop', 'invoices'), recordId: invoice, amount: '20.00', paidOn: day(0), way: 'cash', note: mark, approvalCode: null, last4: null, key: 'the-first-press-1' });

  // The studio: somebody new, a note on a member, one who wrote that they leave, and one cancelled at the desk.
  await make('studio', 'customers', { name: `${mark} Member`, email: `m-${mark}@example.com` });
  await ok('PATCH', `${at('studio', 'memberships')}/1`, { values: { staff_note: `${mark} called` } });
  made.push({ table: apps.t('studio', 'memberships'), id: '1' });
  await ok('POST', '/api/v1/payments/memberships/action', { id: apps.members[0], action: 'record-cancel', receivedAt: new Date().toISOString(), kind: 'ordinary', reason: `${mark} moves away`, endsOn: null });
  await ok('POST', '/api/v1/payments/memberships/action', { id: apps.members[1], action: 'cancel' });
  return made;
}
