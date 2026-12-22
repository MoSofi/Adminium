// SPDX-License-Identifier: MIT
/**
 * PEOPLE WHO DELETED THEIR OWN DETAILS AND ARE STILL CHARGED, FOUND.
 *
 * Before 0.4.10 a signed-in person could delete their details while they paid
 * for a membership, their own or a child's. That emptied their row and signed
 * them out for good, and the subscription went on charging them with no page
 * left to cancel it on. The delete is refused now (`privacy.ts`); this looks
 * once, on each connection, for those it happened to before.
 *
 * ── ONLY WHERE IT IS CERTAIN ───────────────────────────────────────────────
 * All of it has to hold:
 *   - the audit log holds the person's own delete, which only the public door
 *     writes, and it names their row. A person emptied by staff has none;
 *   - that row is still there with no address in it: somebody whose address
 *     was put back can sign in and cancel themselves;
 *   - they are the one who pays, and the membership was there already when
 *     they deleted their details;
 *   - it is live, at a payment service, with nothing here saying it ends, and
 *     staff did not take a cancel of it back since;
 *   - its service, asked now, says it runs with no end set.
 *
 * ── MARKED, AND NOTHING ELSE ───────────────────────────────────────────────
 * Nothing is cancelled or given back by itself: the business decides. Each is
 * marked to look at, and the payment managers are told how many there are.
 *
 * Looked for until every one could be asked of its service, then never again.
 */
import { isProviderError } from '@adminium/add-on-contracts';
import { auditRepo, membershipsRepo, paymentSettingsRepo, publicEndpointsRepo, type Membership } from '@adminium/meta';
import { z } from 'zod';

import { tellPaymentManagers } from '../payments/notices.js';
import { parseDefinition, sourceTable } from '../public-api/endpoint.js';
import { CANCELLABLE_STATUSES } from './actions.js';
import { entryOf } from './plans.js';
import { customersOf } from './privacy.js';
import type { SettleDeps } from './settle.js';
import { BLOCKING_LOOKS, type LookReason } from './states.js';
import type { UkNoticeDeps } from './uk.js';
import { payerOf } from './who.js';

/** While a service is away: asked again this often, not every run. */
const TRY_AGAIN_MS = 6 * 60 * 60_000;

const docSchema = z.object({ triedAt: z.number().int(), doneAt: z.number().int().nullable(), marked: z.number().int(), unsure: z.number().int() }).strict();
const docName = (connectionId: string): string => `membership-deleted-payers:${connectionId}`;

/** What the audit log calls a person's own delete, and staff taking a cancel back. */
const DELETED_ACT = 'public.identity.forgotten';
const KEPT_ACT = 'payments.membership.undo-cancel';

export interface DeletedPayers {
  marked: number;
  /** Paid by somebody who deleted their details, and not certain enough to mark: left as it is. */
  unsure: number;
  /** Their service could not be asked now. */
  away: number;
}

/** A person's own delete: their row, the identity they were signed in by, and when. */
interface Deleted {
  table: string;
  key: string;
  identity: string;
  at: number;
}

/** Every own delete on a connection, the latest of each person; and when staff last took a cancel back, by membership. */
async function deletesOf(deps: SettleDeps, connectionId: string): Promise<{ deleted: Deleted[]; kept: Map<string, number> }> {
  const deleted = new Map<string, Deleted>();
  const kept = new Map<string, number>();
  for await (const act of auditRepo(deps.meta).actsNamed([DELETED_ACT, KEPT_ACT], ['data', 'payments'])) {
    const after = (act.changes as { after?: { membership?: unknown; ref?: unknown } } | null)?.after;
    if (act.action === KEPT_ACT) {
      if (typeof after?.membership === 'string') kept.set(after.membership, act.createdAt);
      continue;
    }
    const keys = Object.values(act.entity?.pk ?? {});
    if (act.entity === null || act.entity.connectionId !== connectionId || keys.length !== 1 || typeof after?.ref !== 'string') continue;
    const one = { table: act.entity.table, key: String(keys[0]), identity: after.ref, at: act.createdAt };
    deleted.set(`${one.table}\u0000${one.key}`, one);
  }
  return { deleted: [...deleted.values()], kept };
}

/** Whether a person's row is there with no address to sign in by. The address column is the one their identity names. */
async function stillEmpty(deps: SettleDeps, connectionId: string, person: Deleted): Promise<boolean> {
  const view = (await deps.sources.table(connectionId, person.table))?.target.view;
  const stored = await publicEndpointsRepo(deps.meta).findByRef(connectionId, person.identity);
  const parsed = stored === null ? null : parseDefinition(stored.definition);
  if (view === undefined || parsed === null || !parsed.ok) return false;
  const address = parsed.definition.identity?.email;
  if (address === undefined || sourceTable(view, parsed.definition.source)?.id !== person.table) return false;
  const row = await deps.sources.readRow(connectionId, person.table, person.key);
  if (row === null || !(address in row)) return false;
  return row[address] === null || String(row[address]).trim() === '';
}

/** Whether a membership's service goes on charging it with no end set. Null: it cannot be asked now. */
async function stillCharging(deps: SettleDeps, membership: Membership): Promise<boolean | null> {
  const lookup = await deps.subscriptionFor(membership.provider!, membership.mode);
  if (!lookup.ok) return null;
  const state = await lookup.provider.status(membership.subscriptionRef!);
  if (isProviderError(state)) return state.code === 'NOT_FOUND' ? false : null;
  return ['delayed', 'active', 'past_due', 'paused'].includes(state.status) && !state.cancelAtPeriodEnd && state.cancelAt === null;
}

const running = (one: Membership): boolean =>
  one.mode === 'live' && one.way === 'provider' && one.provider !== null && one.subscriptionRef !== null && CANCELLABLE_STATUSES.includes(one.status) && !one.cancelAtPeriodEnd && one.endsOn === null;

/** Marks one, unless it ended meanwhile or is held for a reason that takes the member's access. */
async function mark(deps: SettleDeps, id: string, at: number): Promise<boolean> {
  const repo = membershipsRepo(deps.meta);
  for (let tries = 0; tries < 5; tries += 1) {
    const current = await repo.get(id);
    if (current === null || !running(current)) return false;
    if (current.needsLook && BLOCKING_LOOKS.includes(current.needsLookReason as LookReason)) return false;
    if ((await repo.move(id, current.version, { needsLook: true, needsLookReason: 'selfDeleted' }, at)) !== null) return true;
  }
  return false;
}

/** Looks for them on a connection and marks the certain ones. Null when it was all done before, or tried lately. */
export async function markDeletedPayers(deps: SettleDeps & Pick<UkNoticeDeps, 'contact'>, connectionId: string): Promise<DeletedPayers | null> {
  const now = () => (deps.now ?? Date.now)();
  const docs = paymentSettingsRepo(deps.meta);
  const before = await docs.get(docName(connectionId), docSchema);
  if (before !== null && (before.doneAt !== null || now() - before.triedAt < TRY_AGAIN_MS)) return null;
  const repo = membershipsRepo(deps.meta);
  const tally: DeletedPayers = { marked: 0, unsure: 0, away: 0 };
  const byApp = new Map<string, number>();
  const { deleted, kept } = await deletesOf(deps, connectionId);
  for (const settings of deleted.length === 0 ? [] : await repo.settingsOfConnection(connectionId)) {
    const entry = await entryOf(settings);
    const people = entry === null ? null : await customersOf(deps, connectionId, entry);
    for (const person of deleted) {
      if (person.table !== people) continue;
      const held = new Map([...(await repo.forCustomer(settings, person.key)), ...(await repo.forPayer(settings, person.key))].map((one) => [one.id, one]));
      const paid = [...held.values()].filter((one) => payerOf(one) === person.key && running(one) && one.needsLookReason !== 'selfDeleted');
      if (paid.length === 0) continue;
      const empty = await stillEmpty(deps, connectionId, person);
      for (const one of paid) {
        if (!empty || one.createdAt > person.at || (kept.get(one.id) ?? 0) > person.at) {
          tally.unsure += 1;
          continue;
        }
        const charging = await stillCharging(deps, one);
        if (charging === null) tally.away += 1;
        if (charging !== true || !(await mark(deps, one.id, now()))) continue;
        tally.marked += 1;
        byApp.set(one.appKey, (byApp.get(one.appKey) ?? 0) + 1);
      }
    }
  }
  for (const [appKey, count] of byApp) {
    const app = (await deps.contact?.(connectionId, appKey).catch(() => null))?.name ?? appKey;
    await tellPaymentManagers(
      { meta: deps.meta, now },
      {
        kind: 'payments.needs-look',
        about: `memberships-self-deleted:${connectionId}:${appKey}:${String(Math.floor(now() / 60_000))}`,
        urgent: true,
        words: () => ({
          title: { key: 'memberships.title', fallback: 'Memberships need a look' },
          body: {
            key: 'memberships.selfDeleted',
            fallback: 'Memberships of {app} still being charged after the person who pays deleted their own details: {n}. They can no longer sign in to cancel. Nothing was cancelled or refunded. See Payments → Memberships, cancel each one, and give back what was charged since.',
          },
          values: { app, n: String(count) },
        }),
      },
    ).catch(() => 0);
  }
  const at = now();
  await docs.set(docName(connectionId), docSchema, { triedAt: at, doneAt: tally.away === 0 ? at : null, marked: (before?.marked ?? 0) + tally.marked, unsure: tally.unsure }, at);
  if (tally.marked + tally.unsure > 0) deps.app?.log.warn({ connectionId, ...tally }, 'memberships: still charged after the person who pays deleted their own details');
  return tally;
}
