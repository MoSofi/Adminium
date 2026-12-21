// SPDX-License-Identifier: MIT
/**
 * The studio app with families: its people table takes children with no
 * address, guardians are linked to them, and the `memberships` word says who
 * pays and when one starts. Served through the real public door, with sign-in
 * by emailed link.
 */
import { validateManifest, type AppManifest } from '@adminium/manifest';
import { membershipsRepo, payableProfilesRepo, snapshotsRepo, type Membership, type MembershipSettingsChange, type MembershipStart } from '@adminium/meta';

import { app as studio, entry, type Doc } from '../../../packages/manifest/test/memberships-fixture.js';
import { installMemberships } from '../src/memberships/install.js';
import { CANCEL_FORM_JOB_KIND } from '../src/memberships/cancel-form.js';
import { installInvoicing, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';
import { guest, mailReady } from './person-fixture.js';
import { servePublic, type Served } from './public-lane.helpers.js';

const at = (ref: string): Doc => ({ ref, type: 'timestamptz', nullable: true });
const person = (ref: string, nullable = false): Doc => ({ ref, type: 'fk', references: 'customers', ...(nullable ? { nullable: true } : {}) });

export const FAMILY_REFS = ['customers', 'guardian_links', 'membership_plans', 'memberships', 'membership_periods', 'payments'] as const;

/** The studio's manifest, a family's words said; `edit` changes it before it is read. */
export function familyManifest(edit: (doc: Doc) => void = () => undefined): Doc {
  const base = entry()['member'] as Doc;
  const values = (base['status'] as { values: Doc }).values;
  const doc = studio([entry({ member: { ...base, payer: 'payer_id', startsAt: 'starts_at', status: { column: 'status', values: { ...values, scheduled: 'scheduled' } } } })], { compatibility: { minAdminiumVersion: '0.4.6' } });
  const tables = (doc['requiredSchema'] as { tables: { ref: string; columns: Doc[] }[] }).tables;
  const table = (ref: string) => tables.find((one) => one.ref === ref)!;
  table('customers').columns.find((one) => one['ref'] === 'email')!['nullable'] = true;
  table('customers').columns.push({ ref: 'minor', type: 'bool', default: false }, { ref: 'born_on', type: 'date', nullable: true });
  // Emptied when its payer is erased.
  table('memberships').columns.find((one) => one['ref'] === 'email')!['nullable'] = true;
  table('memberships').columns.push(person('payer_id', true), at('starts_at'));
  (table('memberships').columns.find((one) => one['ref'] === 'status')!['enum'] as string[]).push('scheduled');
  tables.push({
    ref: 'guardian_links',
    columns: [
      { ref: 'id', type: 'int', role: 'pk' },
      person('guardian_id'),
      person('child_id'),
      { ref: 'state', type: 'enum', enum: ['invited', 'active', 'ended'], default: 'invited' },
      at('guardian_proved_at'),
      at('child_accepted_at'),
      at('office_confirmed_at'),
      at('ended_at'),
    ],
  });
  doc['frontends'] = [
    { side: 'staff', kind: 'spa', entry: 'index.html' },
    { side: 'customer', kind: 'spa', entry: 'index.html' },
  ];
  doc['publicAccess'] = [
    {
      table: 'customers',
      methods: ['GET'],
      select: ['name', 'email'],
      claim: { verify: 'email-link', email: 'email' },
      humanCheck: true,
      guardians: { table: 'guardian_links', guardian: 'guardian_id', student: 'child_id', state: { column: 'state', active: 'active', ended: 'ended' }, proofs: { guardian: 'guardian_proved_at', student: 'child_accepted_at', office: 'office_confirmed_at' }, ended: 'ended_at', minor: 'minor' },
    },
    { table: 'membership_plans', methods: ['GET'], select: ['id', 'name', 'price', 'period', 'period_count', 'trial_days', 'active', 'joining_fee', 'max_periods', 'minimum_periods'] },
  ];
  edit(doc);
  return doc;
}

type Leg = (typeof LEGS)[number][0];

export interface Family {
  h: InvoicingHarness & { reply: Record<string, unknown> };
  shop: Served;
  g: ReturnType<typeof guest>;
  tableId(ref: string): string;
  repo(): ReturnType<typeof membershipsRepo>;
  name(): { connectionId: string; appKey: string; membersTable: string };
  set(change: MembershipSettingsChange): Promise<void>;
  /** A live pay-link membership paid 20 days ahead, with no payment service asked. */
  member(over: Partial<MembershipStart> & { customerKey: string }): Promise<Membership>;
  /** The cancel forms queued, run as the worker would. */
  drainForms(): Promise<number>;
  close(): Promise<void>;
}

/**
 * Installed with people: 1 Gus (a guardian), 2 Lea and 3 Tim (his children, no
 * address), 4 Ida (his teenager, with a sign-in), 5 Sam (nobody's guardian),
 * and plan 7, monthly with a free trial of 14 days. Gus's links to 2, 3 and 4
 * reach; Sam's to 2 is only invited.
 */
export async function openFamily(dialect: Leg, edit?: (doc: Doc) => void): Promise<Family> {
  const { memberships: _word, ...plain } = familyManifest(edit);
  const h = await installInvoicing(dialect, plain);
  const parsed = validateManifest(familyManifest(edit));
  if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
  const tables = (JSON.parse(JSON.stringify((await snapshotsRepo(h.meta).latest(h.connectionId))!.schema)) as { tables: { id: string; name: string }[] }).tables;
  const tableId = (ref: string) => tables.find((one) => one.name === ref)?.id ?? ref;
  await installMemberships({ meta: h.meta, manifest: parsed.manifest as AppManifest, connectionId: h.connectionId, realId: (ref) => (tables.some((one) => one.name === ref) ? tableId(ref) : null), payables: { written: ['payable:membership_periods'], skipped: [] }, at: Date.now() });
  await mailReady(h.meta);
  await h.meta.db.updateTable('adminium_connections').set({ currency: 'EUR' }).where('id', '=', h.connectionId).execute();
  const yes = dialect === 'postgres' ? 'true' : '1';
  const no = dialect === 'postgres' ? 'false' : '0';
  await h.rows(`insert into customers (id, name, email, minor) values (1, 'Gus Berg', 'gus@example.com', ${no}), (2, 'Lea Berg', null, ${yes}), (3, 'Tim Berg', null, ${yes}), (4, 'Ida Berg', 'ida@example.com', ${yes}), (5, 'Sam Holt', 'sam@example.com', ${no})`);
  const reaches = (id: number, child: number) => `(${String(id)}, 1, ${String(child)}, 'active', '2026-12-01 10:00:00', '2026-12-01 10:00:00')`;
  await h.rows(`insert into guardian_links (id, guardian_id, child_id, state, guardian_proved_at, office_confirmed_at) values ${reaches(1, 2)}, ${reaches(2, 3)}, ${reaches(3, 4)}, (4, 5, 2, 'invited', null, null)`);
  await h.rows(`insert into membership_plans (id, name, price, period, period_count, trial_days, active, joining_fee, max_periods, minimum_periods) values (7, 'Monthly', 30.00, 'month', 1, 14, ${yes}, null, null, null)`);
  const repo = () => membershipsRepo(h.meta);
  const name = () => ({ connectionId: h.connectionId, appKey: 'studio', membersTable: tableId('memberships') });
  const set = async (change: MembershipSettingsChange) => {
    const now = (await repo().settingsOfApp(h.connectionId, 'studio'))[0]!;
    await repo().changeSettings(now.id, now.version, change, null);
  };
  await set({ enabled: true, failedRule: 'lock', trialsOn: true, trialsNeedCard: false, ways: ['provider', 'link'] });
  const profiles = payableProfilesRepo(h.meta);
  await profiles.update((await profiles.byTable(h.connectionId, tableId('membership_periods')))!.id, { enabled: true });
  const keys = (h.reply['publicAccess'] as { keys: Record<string, string> }).keys;
  const shop = await servePublic(h, keys['customer']!);
  return {
    h,
    shop,
    g: guest(shop, h),
    tableId,
    repo,
    name,
    set,
    member: async (over) => {
      const started = await repo().start({ ...name(), way: 'link', provider: null, mode: 'live', planKey: '7', priceAmount: '30.00', currency: 'EUR', quantity: 1, status: 'active', slotPerPlan: true, ...over });
      if (!started.ok) throw new Error('slot taken');
      const until = Date.now() + 20 * 86_400_000;
      return (await repo().move(started.membership.id, started.membership.version, { paidThrough: until, renewsOn: until }))!;
    },
    drainForms: async () => {
      const queued = await h.meta.db.selectFrom('adminium_jobs').selectAll().where('kind', '=', CANCEL_FORM_JOB_KIND).where('status', '=', 'pending').orderBy('createdAt').execute();
      const handler = shop.composed.jobs.registry.get(CANCEL_FORM_JOB_KIND)!;
      for (const job of queued) {
        await handler.run(handler.schema.parse(typeof job.payload === 'string' ? JSON.parse(job.payload) : job.payload), {} as never);
        await h.meta.db.deleteFrom('adminium_jobs').where('id', '=', job.id).execute();
      }
      return queued.length;
    },
    close: async () => {
      await shop.close();
      await h.close();
    },
  };
}
