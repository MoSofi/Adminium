// SPDX-License-Identifier: MIT
/**
 * CANCELS A PAYMENT SERVICE WAS NEVER TOLD OF, made good by the hourly run, on
 * every meta store. Each is found by what it left (the cancel page's mark, the
 * audit log, "End every membership", an erasure), cancelled for good, and
 * keeps what was paid. One somebody touched since is left; so is one at a
 * service that keeps a cancel itself, and one nobody cancelled. A charge taken
 * after the end asked for is told of, in counts, and refunded by nobody. Looked
 * for once; while the service is away, again.
 */
import { auditRepo, notificationsRepo, paymentSettingsRepo, rolesRepo, usersRepo, type Membership } from '@adminium/meta';
import { afterEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import { undoCancel } from '../src/memberships/actions.js';
import { cancelDeclared } from '../src/memberships/cancel-form.js';
import { healLostCancels } from '../src/memberships/lost-cancels.js';
import { settleMembership } from '../src/memberships/settle.js';
import { isCurrent } from '../src/memberships/states.js';
import { META_ENGINES } from './meta-dialects.js';
import { addInterval, makeWorld, type World } from './memberships-world.helpers.js';

const T0 = Date.UTC(2026, 9, 10, 9);
const HOUR = 3_600_000;
const month = (count: number) => addInterval(T0, 'month', count);

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`lost cancels [${engine.name}]`, () => {
    let w: World;
    let owner: string;
    const open = async (style: 'wallet' | 'card' = 'wallet') => {
      w = await makeWorld(engine, { at: T0, style });
      const person = await usersRepo(w.meta).create({ email: `mara-${w.connectionId.toLowerCase()}@adminium.test`, name: 'Mara', status: 'active' });
      await rolesRepo(w.meta).assignToUser(person.id, (await rolesRepo(w.meta).findBySlug('super-admin'))!.id);
      owner = person.id;
    };
    afterEach(async () => {
      await w.close();
    });
    const act = (action: string, id: string, at: number) =>
      auditRepo(w.meta).append({ actorKind: 'system', actorId: null, actorLabel: 'public:key', category: action.startsWith('payments.') ? 'payments' : 'data', action, connectionId: action.startsWith('payments.') ? null : w.connectionId, entity: null, changes: { after: { membership: id, claimed: true } } }, at);
    const join = (customerKey: string, over = {}) => w.joined({ customerKey, email: `m${customerKey}@example.com`, ...over });
    const mark = async (one: Membership, at: number) => (await w.repo().move(one.id, one.version, { cancelledBy: 'form', cancelReceivedAt: at }, at))!;
    const paid = async (id: string) => (await w.repo().periodsOf(id)).filter((period) => period.kind === 'period' && period.state === 'paid').length;
    const told = async () => (await notificationsRepo(w.meta).listForUser(owner, { limit: 20 })).filter((note) => JSON.stringify(note).includes('chargedAfter') || JSON.stringify(note).includes('went on charging'));
    const renew = async (months: number, ids: readonly string[]) => {
      w.clock.now = month(months) + HOUR;
      for (const id of ids) await settleMembership(w.deps(), id);
    };

    it('are cancelled for good, whatever they left behind, and keep what is paid', async () => {
      await open();
      const page = await mark(await join('1'), T0 + HOUR);
      const signedIn = await join('2');
      await act('membership.cancel', signedIn.id, T0 + HOUR);
      const byStaff = await join('3');
      await act('payments.membership.cancel', byStaff.id, T0 + HOUR);
      const erased = await join('4');
      await w.repo().move(erased.id, erased.version, { forgottenAt: T0 + HOUR }, T0 + HOUR);
      const every = await join('5');
      const docName = `membership-end-every:${w.connectionId}:studio:memberships`;
      await paymentSettingsRepo(w.meta).set(docName, z.any(), { at: T0 + HOUR, by: null, ended: [every.id], undone: false, undoUntil: null, undoneAt: null, atOnce: [] }, T0);
      const nobody = await join('6');
      expect(await w.run()).toMatchObject({ healed: 5, failed: 0 });
      for (const one of [page, signedIn, byStaff, erased, every]) {
        const after = await w.get(one.id);
        expect(after).toMatchObject({ status: 'cancelling', paidThrough: month(1), needsLook: false });
        expect(isCurrent(after, month(1) - HOUR)).toBe(true);
      }
      expect(await w.get(nobody.id)).toMatchObject({ status: 'active' });
      await renew(1, [page.id, signedIn.id, byStaff.id, erased.id, every.id, nobody.id]);
      expect(await w.run()).toMatchObject({ healed: 0, failed: 0 });
      for (const one of [page, signedIn, byStaff, erased, every]) {
        expect((await w.get(one.id)).status).toBe('ended');
        expect(await paid(one.id)).toBe(1);
      }
      expect(await paid(nobody.id)).toBe(2);
      expect(await told()).toEqual([]);
    });

    it('charged since are told of in counts, and refunded by nobody', async () => {
      await open();
      const one = await join('1');
      await act('membership.cancel', one.id, T0 + HOUR);
      const other = await mark(await join('2'), T0 + HOUR);
      const late = await join('3');
      await renew(1, [one.id, other.id, late.id]);
      // Cancelled in the second month: that month was owed.
      await act('membership.cancel', late.id, month(1) + 2 * HOUR);
      w.clock.now = month(1) + 24 * HOUR;
      expect(await healLostCancels(w.deps(), w.connectionId)).toEqual({ healed: 3, charged: 2, unsure: 0, away: 0 });
      expect(await w.get(one.id)).toMatchObject({ status: 'cancelling', paidThrough: month(2), needsLook: true, needsLookReason: 'chargedAfter' });
      // Told apart, not shut out: what they paid for is theirs.
      expect(isCurrent(await w.get(one.id), w.clock.now)).toBe(true);
      expect(await w.get(late.id)).toMatchObject({ status: 'cancelling', needsLook: false });
      const notes = await told();
      expect(notes).toHaveLength(1);
      expect(JSON.stringify(notes[0])).toContain('2');
      expect(JSON.stringify(notes[0])).not.toMatch(/example\.com/);
      expect((await w.repo().periodsOf(one.id)).map((period) => period.state)).toEqual(['paid', 'paid']);
      expect(await healLostCancels(w.deps(), w.connectionId), 'once').toBeNull();
    });

    it('with something done since, or taken back, are left as they are', async () => {
      await open();
      const undone = await join('1');
      await act('membership.cancel', undone.id, T0 + HOUR);
      await act('membership.undo-cancel', undone.id, T0 + 2 * HOUR);
      const changed = await mark(await join('2'), T0 + HOUR);
      await act('membership.change', changed.id, T0 + 2 * HOUR);
      const staffed = await join('3');
      await act('membership.cancel', staffed.id, T0 + HOUR);
      await act('payments.membership.move-price', staffed.id, T0 + 2 * HOUR);
      // Cancelled again after coming back: the last word counts.
      const again = await join('4');
      await act('membership.cancel', again.id, T0 + HOUR);
      await act('membership.undo-cancel', again.id, T0 + 2 * HOUR);
      await act('membership.cancel', again.id, T0 + 3 * HOUR);
      expect(await healLostCancels(w.deps(), w.connectionId)).toEqual({ healed: 1, charged: 0, unsure: 3, away: 0 });
      for (const one of [undone, changed, staffed]) expect(await w.get(one.id)).toMatchObject({ status: 'active', needsLook: false });
      expect(await w.get(again.id)).toMatchObject({ status: 'cancelling' });
    });

    it('taking a cancel back takes its mark off, so a member who stayed is no suspect', async () => {
      await open('card');
      const one = await join('1');
      expect(await cancelDeclared(w.deps(), w.mapping, one, { plan: w.plan(), earliest: one.paidThrough, wished: null, by: 'form', receivedAt: T0 })).toMatchObject({ outcome: 'cancelled' });
      expect(await w.get(one.id)).toMatchObject({ status: 'cancelling', cancelledBy: 'form' });
      expect(await undoCancel(w.deps(), w.mapping, await w.get(one.id))).toEqual({ ok: true });
      expect(await w.get(one.id)).toMatchObject({ status: 'active', cancelledBy: null, cancelReceivedAt: null });
      await w.close();
      // The same for one bound to a later end at a wallet, taken back before the wallet is told.
      await open();
      w.planRow({ minimum_periods: 3 });
      const bound = await join('1', { plan: w.plan({ minimumPeriods: 3 }) });
      await cancelDeclared(w.deps(), w.mapping, bound, { plan: w.plan({ minimumPeriods: 3 }), earliest: month(3), wished: null, by: 'form', receivedAt: T0 });
      expect(await w.get(bound.id)).toMatchObject({ endsOn: month(3), cancelledBy: 'form' });
      expect(await undoCancel(w.deps(), w.mapping, await w.get(bound.id))).toEqual({ ok: true });
      expect(await w.get(bound.id)).toMatchObject({ endsOn: null, cancelledBy: null, cancelReceivedAt: null });
    });

    it('at a service that keeps a cancel itself are not lost: one gone there was taken back there', async () => {
      await open('card');
      const one = await mark(await join('1'), T0 + HOUR);
      await act('membership.cancel', one.id, T0 + HOUR);
      expect(await healLostCancels(w.deps(), w.connectionId)).toEqual({ healed: 0, charged: 0, unsure: 0, away: 0 });
      expect(await w.get(one.id)).toMatchObject({ status: 'active', cancelAtPeriodEnd: false });
    });

    it('bound by a minimum term are charged to its end and no further; one in its trial, never', async () => {
      await open();
      w.planRow({ minimum_periods: 3 });
      const bound = await join('1', { plan: w.plan({ minimumPeriods: 3 }) });
      await act('membership.cancel', bound.id, T0 + HOUR);
      await w.set({ trialsOn: true, trialsNeedCard: true });
      const trial = await join('2', { plan: w.plan({ trialDays: 14 }) });
      expect(trial.status).toBe('trialing');
      await act('membership.cancel', trial.id, T0 + HOUR);
      expect(await w.run()).toMatchObject({ healed: 2 });
      expect(await w.get(bound.id)).toMatchObject({ status: 'active', endsOn: month(3) });
      for (const months of [1, 2, 3, 4]) {
        await renew(months, [bound.id, trial.id]);
        await w.run();
      }
      expect([await paid(bound.id), (await w.get(bound.id)).status]).toEqual([3, 'ended']);
      expect([await paid(trial.id), (await w.get(trial.id)).status]).toEqual([0, 'ended']);
    });

    it('wait for a service that is away, and are asked again after some hours', async () => {
      await open();
      const one = await join('1');
      await act('membership.cancel', one.id, T0 + HOUR);
      w.away.on = true;
      expect(await healLostCancels(w.deps(), w.connectionId)).toMatchObject({ healed: 0, away: 1 });
      w.away.on = false;
      expect(await healLostCancels(w.deps(), w.connectionId)).toBeNull();
      w.clock.now += 7 * HOUR;
      expect(await healLostCancels(w.deps(), w.connectionId)).toMatchObject({ healed: 1, away: 0 });
      w.clock.now += 7 * HOUR;
      expect(await healLostCancels(w.deps(), w.connectionId)).toBeNull();
    });
  });
}

describe('the audit entries of some actions', () => {
  it('are read whole and in order, a page at a time', async () => {
    for (const engine of META_ENGINES.filter((one) => one.available)) {
      const { meta, destroy } = await engine.make();
      const audit = auditRepo(meta);
      for (let n = 0; n < 7; n += 1) await audit.append({ actorKind: 'system', actorId: null, actorLabel: 's', category: 'data', action: n === 3 ? 'record.update' : 'membership.cancel', changes: { after: { membership: `m${String(n)}` } } }, 1000 + Math.floor(n / 3));
      const seen: unknown[] = [];
      for await (const one of audit.actsNamed(['membership.cancel'], ['data'], 2)) seen.push((one.changes as { after: { membership: string } }).after.membership);
      expect(seen, engine.name).toHaveLength(6);
      expect(new Set(seen).size).toBe(6);
      await destroy();
    }
  });
});
