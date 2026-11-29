// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The stored half of a person's account, on the engines the meta store runs
 * on: a link that stands for one row and one account, a date that ends access
 * at every read, and a stopped account taken up again.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import { passwordResetsRepo, personLinksRepo, sessionsRepo, usersRepo, type MetaDb, type User } from '../src/index.js';
import { TEST_DIALECTS, migrateOnly, useMetaDb } from './helpers/db.js';

const NOW = 1_800_000_000_000;
const place = { installId: 'man_01HZZZZZZZZZZZZZZZZZZZZZZZ', tableRef: 'hr_employees' };

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`people and accounts [${dialect.name}]`, () => {
    const db = useMetaDb(dialect, migrateOnly);
    let made = 0;
    const user = (over: Partial<Parameters<ReturnType<typeof usersRepo>['create']>[0]> = {}): Promise<User> => {
      made += 1;
      return usersRepo(db()).create({ email: `p${String(made)}@example.test`, name: `P ${String(made)}`, passwordHash: 'hash', ...over }, NOW);
    };
    const links = (): ReturnType<typeof personLinksRepo> => personLinksRepo(db() as MetaDb);
    afterEach(() => vi.restoreAllMocks());

    describe('person links', () => {
      it('opens, settles and ends', async () => {
        const one = await user();
        const opened = await links().open({ ...place, rowKey: '1', userId: one.id, createdBy: null }, NOW);
        expect(opened.ok).toBe(true);
        expect((await links().unsettledForUser(one.id)).map((link) => link.rowKey)).toEqual(['1']);
        const id = (await links().findForRow({ ...place, rowKey: '1' }))!.id;
        expect(await links().markLinked(id, NOW)).toBe(true);
        expect(await links().unsettledForUser(one.id)).toEqual([]);
        expect((await links().liveForUser(one.id)).map((link) => link.rowKey)).toEqual(['1']);
        expect(await links().end(id, NOW + 1)).toBe(true);
        expect(await links().liveForUser(one.id)).toEqual([]);
        expect(await links().findForRow({ ...place, rowKey: '1' })).toMatchObject({ liveUserId: null, userId: one.id, endedAt: NOW + 1 });
      });

      it('gives a row one account, and an account one row of a table', async () => {
        const [a, b] = [await user(), await user()];
        expect((await links().open({ ...place, rowKey: '1', userId: a.id }, NOW)).ok).toBe(true);
        expect(await links().open({ ...place, rowKey: '1', userId: b.id }, NOW)).toEqual({ ok: false, reason: 'ROW_HAS_ANOTHER' });
        expect(await links().open({ ...place, rowKey: '2', userId: a.id }, NOW)).toEqual({ ok: false, reason: 'ACCOUNT_HAS_ANOTHER' });
      });

      it('holds any number of ended links, and an ended row can be somebody else', async () => {
        const [a, b, c] = [await user(), await user(), await user()];
        for (const [rowKey, who] of [['1', a], ['2', b]] as const) {
          await links().open({ ...place, rowKey, userId: who.id }, NOW);
          await links().end((await links().findForRow({ ...place, rowKey }))!.id, NOW);
        }
        const taken = await links().open({ ...place, rowKey: '1', userId: c.id }, NOW + 1);
        expect(taken.ok).toBe(true);
        expect(await links().findForRow({ ...place, rowKey: '1' })).toMatchObject({ userId: c.id, liveUserId: c.id, linkedAt: null, endedAt: null });
      });

      it('an account only asked is replaced by a corrected address, and its token dies', async () => {
        const [wrong, right] = [await user(), await user()];
        await links().open({ ...place, rowKey: '1', userId: wrong.id, confirmHash: 'a'.repeat(64), confirmExpiresAt: NOW + 1000 }, NOW);
        expect((await links().unsettledForUser(wrong.id))).toEqual([]);
        expect((await links().open({ ...place, rowKey: '1', userId: right.id, confirmHash: 'b'.repeat(64), confirmExpiresAt: NOW + 1000 }, NOW)).ok).toBe(true);
        expect(await links().findByConfirmHash('a'.repeat(64), NOW)).toBeNull();
        expect((await links().findByConfirmHash('b'.repeat(64), NOW))?.userId).toBe(right.id);
      });

      it('a confirm token expires, and is spent once', async () => {
        const one = await user();
        await links().open({ ...place, rowKey: '1', userId: one.id, confirmHash: 'c'.repeat(64), confirmExpiresAt: NOW + 1000 }, NOW);
        expect(await links().findByConfirmHash('c'.repeat(64), NOW + 1000)).toBeNull();
        const found = (await links().findByConfirmHash('c'.repeat(64), NOW))!;
        expect(await links().spendConfirm(found.id, 'c'.repeat(64))).toBe(true);
        expect(await links().spendConfirm(found.id, 'c'.repeat(64))).toBe(false);
        expect((await links().unsettledForUser(one.id)).map((link) => link.id)).toEqual([found.id]);
      });

      it('goes with the account', async () => {
        const one = await user();
        await links().open({ ...place, rowKey: '1', userId: one.id }, NOW);
        await db().db.deleteFrom('adminium_users').where('id', '=', one.id).execute();
        expect(await links().findForRow({ ...place, rowKey: '1' })).toBeNull();
      });
    });

    describe('the end date', () => {
      it('reads as suspended from the moment, and only an active account', async () => {
        const one = await user();
        const at = Date.now() + 60_000;
        await usersRepo(db()).setAccessEnd(one.id, at);
        vi.spyOn(Date, 'now').mockReturnValue(at - 1);
        expect((await usersRepo(db()).findById(one.id))!.status).toBe('active');
        vi.spyOn(Date, 'now').mockReturnValue(at);
        expect((await usersRepo(db()).findByEmail(one.email))!.status).toBe('suspended');
        vi.restoreAllMocks();
        const invited = await user({ status: 'invited', passwordHash: null });
        await usersRepo(db()).setAccessEnd(invited.id, 1);
        expect((await usersRepo(db()).findById(invited.id))!.status).toBe('invited');
      });

      it('lists and pickers agree with the row', async () => {
        const [ended, kept] = [await user({ name: 'Zed Ended' }), await user({ name: 'Zed Kept' })];
        await usersRepo(db()).setAccessEnd(ended.id, Date.now() - 1);
        await usersRepo(db()).setAccessEnd(kept.id, Date.now() + 60_000);
        const ids = async (status: User['status']) => (await usersRepo(db()).list({ status, limit: 100 })).map((row) => row.id);
        expect(await ids('active')).toContain(kept.id);
        expect(await ids('active')).not.toContain(ended.id);
        expect(await ids('suspended')).toContain(ended.id);
        expect((await usersRepo(db()).named({ statuses: ['active'], q: 'zed', limit: 10 })).map((row) => row.id)).toEqual([kept.id]);
        expect((await usersRepo(db()).named({ statuses: ['active', 'suspended'], q: 'zed', limit: 10 })).map((row) => row.id).sort()).toEqual([ended.id, kept.id].sort());
      });

      it('setting active empties it, so reinstating works', async () => {
        const one = await user();
        await usersRepo(db()).setAccessEnd(one.id, Date.now() - 1);
        await usersRepo(db()).updateStatus(one.id, 'active');
        expect(await usersRepo(db()).findById(one.id)).toMatchObject({ status: 'active', accessEndsAt: null });
      });

      it('pages through who has ended, past those a run could not finish', async () => {
        const ended = [await user(), await user(), await user()].map((one) => one.id).sort();
        for (const id of ended) await usersRepo(db()).setAccessEnd(id, NOW);
        const first = await usersRepo(db()).endedAccounts(NOW, 2);
        expect(first.map((one) => one.id)).toEqual(ended.slice(0, 2));
        expect((await usersRepo(db()).endedAccounts(NOW, 2, first[1]!.id)).map((one) => one.id)).toEqual(ended.slice(2));
        expect(await usersRepo(db()).endedAccounts(NOW - 1, 10)).toEqual([]);
      });

      it('passes over sample people', async () => {
        const sample = await user({ status: 'sample' });
        await usersRepo(db()).setAccessEnd(sample.id, NOW);
        expect(await usersRepo(db()).endedAccounts(NOW, 10)).toEqual([]);
      });
    });

    describe('a stopped account taken up again', () => {
      it('keeps nothing it signed in with', async () => {
        const one = await user();
        await usersRepo(db()).setRecoveryCodes(one.id, ['x']);
        await usersRepo(db()).stampCredentialIssued(one.id, 'usr_hr', NOW);
        await usersRepo(db()).updateStatus(one.id, 'suspended');
        expect(await usersRepo(db()).resetForRehire(one.id, Date.now())).toBe(true);
        expect(await usersRepo(db()).findById(one.id)).toMatchObject({ status: 'invited', passwordHash: null, totpSecretEncrypted: null, totpEnabled: false, recoveryCodes: null, accessEndsAt: null, credentialIssuedBy: null, credentialIssuedAt: null });
      });

      it('takes an account the date ended, and never an active one', async () => {
        const [ended, active] = [await user(), await user()];
        await usersRepo(db()).setAccessEnd(ended.id, Date.now() - 1);
        expect(await usersRepo(db()).resetForRehire(ended.id, Date.now())).toBe(true);
        expect(await usersRepo(db()).resetForRehire(active.id, Date.now())).toBe(false);
        expect((await usersRepo(db()).findById(active.id))!.passwordHash).toBe('hash');
      });
    });

    describe('sign-in links and names', () => {
      it('a reset does not retire an issued link, and an issued link retires everything', async () => {
        const one = await user();
        const resets = passwordResetsRepo(db());
        await resets.create({ userId: one.id, kind: 'issued', tokenHash: 'd'.repeat(64), expiresAt: NOW + 1000 }, NOW);
        await resets.create({ userId: one.id, kind: 'reset', tokenHash: 'e'.repeat(64), expiresAt: NOW + 1000 }, NOW);
        expect(await resets.findValidByTokenHash('d'.repeat(64), NOW)).not.toBeNull();
        expect((await resets.heldFor([one.id], NOW)).map((row) => row.kind)).toEqual(['issued']);
        await resets.create({ userId: one.id, kind: 'issued', tokenHash: 'f'.repeat(64), expiresAt: NOW + 1000 }, NOW);
        expect(await resets.findValidByTokenHash('d'.repeat(64), NOW)).toBeNull();
        expect(await resets.findValidByTokenHash('e'.repeat(64), NOW)).toBeNull();
      });

      it('knows whether anybody signs in with a name', async () => {
        await user();
        expect(await usersRepo(db()).hasSignInNames()).toBe(false);
        await user({ email: 'noa@no-mailbox.invalid' });
        expect(await usersRepo(db()).hasSignInNames()).toBe(true);
      });

      it('a session keeps its own idle limit, and has none by default', async () => {
        const one = await user();
        const plain = await sessionsRepo(db()).create({ userId: one.id, tokenHash: '1'.repeat(64), expiresAt: NOW + 1000 }, NOW);
        const shared = await sessionsRepo(db()).create({ userId: one.id, tokenHash: '2'.repeat(64), expiresAt: NOW + 1000, idleMs: 120_000 }, NOW);
        expect((await sessionsRepo(db()).findById(plain.id))!.idleMs ?? null).toBeNull();
        expect(Number((await sessionsRepo(db()).findById(shared.id))!.idleMs)).toBe(120_000);
      });
    });
  });
}
