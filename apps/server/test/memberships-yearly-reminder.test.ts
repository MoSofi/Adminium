// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A YEARLY RENEWAL, TOLD A MONTH AHEAD, on SQLite, Postgres and MySQL: an
 * app's own renewal reminder, led by the member table's days (a week until
 * the admin sets them), reaches a member on a yearly plan 30 days before the
 * renewal, and one on a monthly plan only at the admin's lead.
 */
import { validateManifest, type AppManifest } from '@adminium/manifest';
import { documentSequencesRepo, membershipsRepo, snapshotsRepo } from '@adminium/meta';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { app as studio, withRenewalReminder } from '../../../packages/manifest/test/memberships-fixture.js';
import { installMemberships } from '../src/memberships/install.js';
import { NO_RECORD_HOOKS, createWriteService } from '../src/crud/write-service.js';
import { withOutboxMoves } from '../src/outbox/moves.js';
import { createOutboxProducers, type OutboxProducers } from '../src/outbox/producers.js';
import { createPublicViews } from '../src/public-api/runtime.js';
import { installInvoicing, LEGS, type InvoicingHarness } from './invoicing-install.helpers.js';

vi.mock('../src/version.js', () => ({ APP_VERSION: '0.4.0-rc.13' }));

const REFS = ['customers', 'membership_plans', 'memberships', 'membership_periods', 'payments', 'messages'] as const;
const DAY = 86_400_000;

const manifest = (): Record<string, unknown> => withRenewalReminder(studio(), 24 * 31);

describe.each(LEGS)('a yearly renewal told a month ahead — %s', (dialect, available) => {
  let h: InvoicingHarness;
  let producers: OutboxProducers;
  let tableId: (ref: string) => string;
  const now = Date.now();

  beforeAll(async () => {
    if (!available) return;
    // The app goes in without the word, which this server does not install yet: its reminder led by a column for now, then by the member table's days as the install will keep it.
    const { memberships: _word, ...plain } = manifest();
    const customers = (plain['requiredSchema'] as { tables: { ref: string; columns: Record<string, unknown>[] }[] }).tables.find((one) => one.ref === 'customers')!;
    customers.columns.push({ ref: 'remind_hours', type: 'int', nullable: true });
    const outbox = plain['outbox'] as { producers: { before: { lead: unknown } }[] };
    outbox.producers[0]!.before.lead = { via: 'customer_id', table: 'customers', column: 'remind_hours', max: 24 * 31 };
    h = await installInvoicing(dialect, plain);
    const stored = (await h.meta.db.selectFrom('adminium_app_outboxes').selectAll().where('appKey', '=', 'studio').where('connectionId', '=', h.connectionId).executeTakeFirst())!;
    const definition = JSON.parse(stored.definition) as { producers: { before: { lead: unknown } }[] };
    definition.producers[0]!.before.lead = { memberships: 'renewal', max: 24 * 31 };
    await h.meta.db.updateTable('adminium_app_outboxes').set({ definition: JSON.stringify(definition) }).where('id', '=', stored.id).execute();
    const parsed = validateManifest(manifest());
    if (!parsed.ok) throw new Error(JSON.stringify(parsed.issues));
    const tables = (JSON.parse(JSON.stringify((await snapshotsRepo(h.meta).latest(h.connectionId))!.schema)) as { tables: { id: string; name: string }[] }).tables;
    tableId = (ref) => tables.find((one) => one.name === ref)?.id ?? ref;
    await installMemberships({ meta: h.meta, manifest: parsed.manifest as AppManifest, connectionId: h.connectionId, realId: (ref) => ((REFS as readonly string[]).includes(ref) ? tableId(ref) : null), payables: { written: ['payable:membership_periods'], skipped: [] }, at: now });
    const views = createPublicViews(h.meta);
    const writes = createWriteService({
      sequences: documentSequencesRepo(h.meta),
      watched: (connectionId, table) => producers.watches(connectionId, table),
      hooks: () => withOutboxMoves(NO_RECORD_HOOKS, { meta: h.meta, outboxes: () => producers.all() }),
    });
    producers = createOutboxProducers({ meta: h.meta, manager: h.manager, viewFor: views.viewFor, writes });
    const on = dialect === 'postgres' ? 'true' : '1';
    await h.rows(`insert into customers (id, name, email) values (1, 'Mia', 'mia@example.com'), (2, 'Noor', 'noor@example.com')`);
    await h.rows(`insert into membership_plans (id, name, price, period, period_count, trial_days, active) values (7, 'Monthly', 30.00, 'month', 1, null, ${on}), (8, 'Yearly', 300.00, 'year', 1, null, ${on})`);
    const at = (days: number) => `'${new Date(now + days * DAY).toISOString().slice(0, 19).replace('T', ' ')}'`;
    await h.rows(`insert into memberships (id, customer_id, email, plan_id, status, renews_at, way) values (1, 1, 'mia@example.com', 8, 'active', ${at(25)}, 'link'), (2, 2, 'noor@example.com', 7, 'active', ${at(25)}, 'link')`);
  }, 240_000);
  afterAll(async () => {
    if (!available) return;
    await h.close();
  });

  it.skipIf(!available)('reaches the yearly member 25 days out, the monthly one not yet', async () => {
    const [settings] = await membershipsRepo(h.meta).settingsOfApp(h.connectionId, 'studio');
    expect(settings?.renewDaysBefore ?? null).toBeNull();
    await producers.scan(now);
    const sent = await h.rows(`select kind, membership_id from messages order by id`);
    expect(sent.map((row) => [row['kind'], String(row['membership_id'])])).toEqual([['renewal', '1']]);
  });
});
