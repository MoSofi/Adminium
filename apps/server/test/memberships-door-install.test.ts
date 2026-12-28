// SPDX-License-Identifier: MIT
/**
 * AN APP'S MEMBERSHIPS: ONE DOOR, AND AN INSTALL THAT STARTS SWITCHED OFF.
 *
 * The door: a member row and a period are made and removed by memberships
 * alone; a change of a column the word maps is refused unless the value is
 * the one the row holds; the app's other columns change as usual; an app's
 * own sample rows come in, a person's file and an undo do not.
 *
 * The install, on every meta store, with Bookings' mapping: a settings row
 * per member table holding the word with its tables made real, switched off
 * with no rule; an update keeps the choices and switches off a changed
 * mapping; a refused period payable sets nothing up; an uninstall is refused
 * while one membership lives, and lets the settings go once none does.
 */
import { appTablesRepo, connectionsRepo, membershipsRepo, type MetaDb } from '@adminium/meta';
import { membershipEngineColumns, validateManifest, type AppManifest, type Manifest } from '@adminium/manifest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { app, entry } from '../../../packages/manifest/test/memberships-fixture.js';
import { membershipRuleFor } from '../src/apps/manifest-rules.js';
import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import { ruleDecidedColumns } from '../src/crud/decided-columns.js';
import type { WriteContext, WriteOrigin } from '../src/crud/write-context.js';
import { installMemberships, liveMembershipsRefusal, liveProviderRefusal, removeMemberships } from '../src/memberships/install.js';
import { refuseMembershipWrite, type MembershipGateTarget } from '../src/memberships/gate.js';
import { TEST_SECRET } from './helpers.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';

const parsed = (doc: Record<string, unknown>): AppManifest => {
  const result = validateManifest(doc);
  if (!result.ok) throw new Error(JSON.stringify(result.issues));
  return result.manifest as AppManifest;
};
const studio = parsed(app());
const engine = membershipEngineColumns(studio.memberships![0]!);
const members: MembershipGateTarget = { table: { id: 'main.memberships', table: { membership: { role: 'members', columns: [...engine.members] } } } };
const periods: MembershipGateTarget = { table: { id: 'main.membership_periods', table: { membership: { role: 'periods', columns: [...engine.periods], paymentMoves: ['state'] } } } };
const plain: MembershipGateTarget = { table: { id: 'main.membership_plans', table: {} } };
const by = (origin: WriteOrigin, stamps?: 'left-out'): Pick<WriteContext, 'origin' | 'stamps'> => ({ origin, stamps });
const answer = (run: () => void): string => {
  try {
    run();
    return 'through';
  } catch (error) {
    return (error as { code?: string }).code ?? 'threw';
  }
};
const EVERY_OTHER = ['dashboard', 'bulk', 'undo', 'public', 'automation', 'hook', 'action', 'ledger', 'payment', 'leave', 'desk', 'shipping'] as const;

describe('the door', () => {
  it('leaves every other table alone, the plans included', () => {
    for (const origin of [...EVERY_OTHER, 'import', 'membership'] as const) {
      for (const action of ['create', 'delete'] as const) expect(answer(() => refuseMembershipWrite(plain, by(origin), { action }))).toBe('through');
    }
  });

  it("lets memberships and an app's own rows through, on a member row and a period", () => {
    for (const target of [members, periods]) {
      for (const action of ['create', 'delete'] as const) {
        expect(answer(() => refuseMembershipWrite(target, by('membership'), { action }))).toBe('through');
        expect(answer(() => refuseMembershipWrite(target, by('import'), { action }))).toBe('through');
      }
      expect(answer(() => refuseMembershipWrite(target, by('membership'), { action: 'update', values: [{ status: 'active', state: 'paid' }] }))).toBe('through');
    }
  });

  it("refuses a create or a delete by anyone else, a person's file and an undo included", () => {
    for (const target of [members, periods]) {
      for (const action of ['create', 'delete'] as const) {
        expect(answer(() => refuseMembershipWrite(target, by('import', 'left-out'), { action }))).toBe('MEMBERSHIP_DOOR_ONLY');
        for (const origin of EVERY_OTHER) expect(answer(() => refuseMembershipWrite(target, by(origin), { action })), origin).toBe('MEMBERSHIP_DOOR_ONLY');
      }
    }
  });

  it("refuses a change of a mapped column, and names it; the app's other columns change", () => {
    let details: unknown;
    try {
      refuseMembershipWrite(members, by('dashboard'), { action: 'update', values: [{ status: 'active', staff_note: 'Called' }] });
    } catch (error) {
      details = (error as { details?: unknown }).details;
    }
    expect(details).toEqual({ table: 'main.memberships', columns: ['status'] });
    expect(answer(() => refuseMembershipWrite(members, by('dashboard'), { action: 'update', values: [{ staff_note: 'Called' }] }))).toBe('through');
    expect(answer(() => refuseMembershipWrite(periods, by('bulk'), { action: 'update', values: [{ credits: 4 }] }))).toBe('through');
    expect(answer(() => refuseMembershipWrite(periods, by('bulk'), { action: 'update', values: [{ credits: 4 }, { state: 'paid' }] }))).toBe('MEMBERSHIP_DOOR_ONLY');
    expect(answer(() => refuseMembershipWrite(members, by('undo'), { action: 'update', values: [{ plan_id: 8 }] }))).toBe('MEMBERSHIP_DOOR_ONLY');
  });

  it("lets a payment's own writes move a period's state, and nothing else", () => {
    expect(answer(() => refuseMembershipWrite(periods, by('payment'), { action: 'update', values: [{ state: 'paid' }] }))).toBe('through');
    expect(answer(() => refuseMembershipWrite(periods, by('payment'), { action: 'update', values: [{ state: 'refunded', credits: 0 }] }))).toBe('through');
    expect(answer(() => refuseMembershipWrite(periods, by('payment'), { action: 'update', values: [{ state: 'paid', amount: '1.00' }] }))).toBe('MEMBERSHIP_DOOR_ONLY');
    expect(answer(() => refuseMembershipWrite(periods, by('payment'), { action: 'create' }))).toBe('MEMBERSHIP_DOOR_ONLY');
    expect(answer(() => refuseMembershipWrite(members, by('payment'), { action: 'update', values: [{ status: 'active' }] }))).toBe('MEMBERSHIP_DOOR_ONLY');
    // Only the payment's writes: a person moving the state is refused.
    expect(answer(() => refuseMembershipWrite(periods, by('dashboard'), { action: 'update', values: [{ state: 'paid' }] }))).toBe('MEMBERSHIP_DOOR_ONLY');
  });

  it('lets a form send a mapped column back as the row holds it', () => {
    const held = { status: 'active', plan_id: 7, early_start: 1, paid_through: '2026-12-31', renews_at: new Date('2027-01-01T00:00:00Z'), next_plan_id: null };
    const same = { status: 'active', plan_id: '7', early_start: true, paid_through: '2026-12-31', renews_at: '2027-01-01T00:00:00.000Z', next_plan_id: undefined, staff_note: 'Called' };
    expect(answer(() => refuseMembershipWrite(members, by('dashboard'), { action: 'update', values: [same], stored: [held] }))).toBe('through');
    expect(answer(() => refuseMembershipWrite(members, by('dashboard'), { action: 'update', values: [{ ...same, early_start: false }], stored: [held] }))).toBe('MEMBERSHIP_DOOR_ONLY');
    expect(answer(() => refuseMembershipWrite(members, by('dashboard'), { action: 'update', values: [{ ...same, next_plan_id: 8 }], stored: [held] }))).toBe('MEMBERSHIP_DOOR_ONLY');
    // A row the caller did not read: any mapped column sent is a change.
    expect(answer(() => refuseMembershipWrite(members, by('dashboard'), { action: 'update', values: [{ status: 'active' }], stored: [null] }))).toBe('MEMBERSHIP_DOOR_ONLY');
  });

  it("is the install's rule on the member and period tables, and their mapped columns are decided", () => {
    expect(membershipRuleFor(studio, 'memberships')).toEqual({ role: 'members', columns: engine.members });
    expect(membershipRuleFor(studio, 'membership_periods')).toEqual({ role: 'periods', columns: engine.periods, paymentMoves: ['state'] });
    expect(membershipRuleFor(studio, 'membership_plans')).toBeNull();
    expect(membershipRuleFor({}, 'memberships')).toBeNull();
    const decided = ruleDecidedColumns({ id: 'main.memberships', postings: [], adjust: undefined, membership: { role: 'members', columns: [...engine.members] } } as never, { tables: [], relations: [] });
    for (const column of engine.members) expect(decided.has(column), column).toBe(true);
    expect(decided.has('staff_note')).toBe(false);
  });
});

const REFS = ['customers', 'membership_plans', 'memberships', 'membership_periods', 'payments'] as const;
const real = (ref: string): string | null => ((REFS as readonly string[]).includes(ref) ? `main.zz_${ref}` : null);
const PAYABLE = { written: ['payable:membership_periods'], skipped: [] };

for (const meta_ of META_ENGINES) {
  describe.skipIf(!meta_.available)(`an app's memberships, installed [${meta_.name}]`, () => {
    let handle: MetaHandle;
    let meta: MetaDb;
    let connectionId: string;
    const install = async (manifest: Manifest = studio, payables: { written: readonly string[]; skipped: readonly { entry: string; reason: string }[] } = PAYABLE) =>
      await installMemberships({ meta, manifest, connectionId, realId: real, payables, at: 5_000 });
    const name = () => ({ connectionId, appKey: 'studio', membersTable: 'main.zz_memberships' });

    beforeEach(async () => {
      handle = await meta_.make();
      meta = handle.meta;
      connectionId = (await connectionsRepo(meta, dsnCryptoFromSecret(TEST_SECRET)).create({ name: 'Studio', engine: 'sqlite', introspectDsn: 'sqlite::memory:' })).id;
      for (const ref of REFS) await appTablesRepo(meta).record({ appKey: 'studio', manifestId: null, connectionId, ref, tableName: `zz_${ref}`, owned: true, state: 'created' });
    }, 60_000);
    afterEach(async () => {
      await handle.destroy();
    });

    it('sets each member table up switched off, with no rule, its tables made real', async () => {
      expect(await install()).toEqual({ written: ['memberships:memberships'], removed: [], skipped: [] });
      const settings = await membershipsRepo(meta).settingsFor(name());
      expect(settings).toMatchObject({ enabled: false, failedRule: null, ways: ['provider'], version: 1 });
      expect(settings!.mapping).toMatchObject({ members: 'main.zz_memberships', plans: { table: 'main.zz_membership_plans' }, periods: { table: 'main.zz_membership_periods' } });
      // Idempotent: the same install again changes nothing a person chose.
      await install();
      expect((await membershipsRepo(meta).settingsOfApp(connectionId, 'studio')).length).toBe(1);
    });

    it('keeps the choices through an update, and switches a changed mapping off', async () => {
      await install();
      const repo = membershipsRepo(meta);
      const made = (await repo.settingsFor(name()))!;
      await repo.changeSettings(made.id, made.version, { enabled: true, failedRule: 'grace', graceDays: 3 }, null);
      await install();
      expect(await repo.settingsFor(name())).toMatchObject({ enabled: true, failedRule: 'grace', graceDays: 3 });
      const moved = parsed(app([entry({ returnTo: '/members' })]));
      expect((await install(moved)).written).toEqual(['memberships:memberships']);
      expect(await repo.settingsFor(name())).toMatchObject({ enabled: false, failedRule: 'grace', graceDays: 3, mapping: { returnTo: '/members' } });
    });

    it('leaves them on where the app is only told more: when one ends, pauses or changes price, and of a request', async () => {
      const told = (over: Record<string, unknown>, member: Record<string, unknown> = {}) => {
        const one = entry(over);
        const doc = app([{ ...one, member: { ...(one['member'] as Record<string, unknown>), ...member } }], { compatibility: { minAdminiumVersion: '0.4.20' } });
        const { tables } = doc['requiredSchema'] as { tables: { ref: string; columns: Record<string, unknown>[] }[] };
        tables.find((table) => table.ref === 'memberships')!.columns.push(...['ends_at', 'pauses_at', 'price_moves_at'].map((ref) => ({ ref, type: 'timestamptz', nullable: true })));
        tables.push({ ref: 'cancel_requests', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'ref', type: 'text', maxLength: 64, unique: true }, { ref: 'membership_id', type: 'fk', references: 'memberships' }, { ref: 'state', type: 'enum', enum: ['open', 'decided'], default: 'open' }] });
        return parsed(doc);
      };
      const requests = { table: 'cancel_requests', ref: 'ref', membership: 'membership_id', state: { column: 'state', open: 'open', decided: 'decided' } };
      const install_ = (manifest: Manifest) => installMemberships({ meta, manifest, connectionId, realId: (ref) => (ref === 'cancel_requests' ? 'main.zz_cancel_requests' : real(ref)), payables: PAYABLE, at: 6_000 });
      await appTablesRepo(meta).record({ appKey: 'studio', manifestId: null, connectionId, ref: 'cancel_requests', tableName: 'zz_cancel_requests', owned: true, state: 'created' });
      await install_(told({}));
      const repo = membershipsRepo(meta);
      const made = (await repo.settingsFor(name()))!;
      await repo.changeSettings(made.id, made.version, { enabled: true, failedRule: 'grace', graceDays: 3 }, null);
      await install_(told({}, { endsAt: 'ends_at', pausesAt: 'pauses_at', priceMovesAt: 'price_moves_at' }));
      expect(await repo.settingsFor(name())).toMatchObject({ enabled: true, mapping: { member: { endsAt: 'ends_at', pausesAt: 'pauses_at', priceMovesAt: 'price_moves_at' } } });
      await install_(told({ requests }, { endsAt: 'ends_at' }));
      expect(await repo.settingsFor(name())).toMatchObject({ enabled: true, mapping: { requests: { table: 'main.zz_cancel_requests' } } });
      // With it, a change of what is sold: off.
      await install_(told({ requests }, { endsAt: 'ends_at', nextPlan: null }));
      expect(await repo.settingsFor(name())).toMatchObject({ enabled: false });
    });

    it('sets up nothing whose periods cannot be paid, and turns an earlier one off', async () => {
      const refused = { written: [], skipped: [{ entry: 'payable:membership_periods', reason: 'amount: NOT_A_MONEY_COLUMN' }] };
      const first = await install(studio, refused);
      expect(first.written).toEqual([]);
      expect(first.skipped).toEqual([{ entry: 'memberships:memberships', reason: 'its periods cannot be paid: the payable "membership_periods" was refused (amount: NOT_A_MONEY_COLUMN)' }]);
      expect(await membershipsRepo(meta).settingsFor(name())).toBeNull();
      await install();
      const repo = membershipsRepo(meta);
      const made = (await repo.settingsFor(name()))!;
      await repo.changeSettings(made.id, made.version, { enabled: true }, null);
      await install(studio, refused);
      expect(await repo.settingsFor(name())).toMatchObject({ enabled: false });
    });

    it("takes nothing into a table the app shares or did not make", async () => {
      const shared = (await appTablesRepo(meta).forInstall(connectionId, 'studio')).find((record) => record.ref === 'membership_periods')!;
      await appTablesRepo(meta).setState(shared.id, 'shared');
      expect((await install()).skipped).toEqual([{ entry: 'memberships:memberships', reason: '"membership_periods" is shared with another app: no memberships are sold from it' }]);
      expect(await membershipsRepo(meta).settingsFor(name())).toBeNull();
    });

    it('refuses an uninstall while a membership lives, and lets the settings go once none does', async () => {
      await install();
      const repo = membershipsRepo(meta);
      expect(await liveMembershipsRefusal(meta, connectionId, 'studio')).toBeNull();
      const started = await repo.start({ ...name(), customerKey: '1', way: 'provider', provider: 'demo', mode: 'test', planKey: '7', priceAmount: '30.00', currency: 'EUR', quantity: 1, status: 'active' });
      if (!started.ok) throw new Error('refused');
      const refusal = await liveMembershipsRefusal(meta, connectionId, 'studio');
      expect(refusal).toMatchObject({ statusCode: 409, code: 'MEMBERSHIPS_LIVE', details: { live: 1 } });
      // Nor is the service it is paid through removed; another one is.
      expect(await liveProviderRefusal(meta, 'demo')).toMatchObject({ statusCode: 409, code: 'MEMBERSHIPS_LIVE', details: { live: 1 } });
      expect(await liveProviderRefusal(meta, 'payments-paypal')).toBeNull();
      // A version that no longer names the table keeps it, off, while the membership lives.
      const without = parsed({ ...app(), memberships: undefined });
      expect((await install(without)).skipped).toEqual([{ entry: 'memberships:main.zz_memberships', reason: '1 memberships live in it: it stays, switched off, until they end' }]);
      expect(await repo.settingsFor(name())).not.toBeNull();
      await repo.move(started.membership.id, started.membership.version, { status: 'ended' });
      expect(await liveMembershipsRefusal(meta, connectionId, 'studio')).toBeNull();
      expect(await liveProviderRefusal(meta, 'demo')).toBeNull();
      expect(await removeMemberships(meta, connectionId, 'studio')).toEqual(['memberships:main.zz_memberships']);
      expect(await repo.settingsOfApp(connectionId, 'studio')).toEqual([]);
      // The ended membership keeps its row.
      expect(await repo.get(started.membership.id)).toMatchObject({ status: 'ended' });
    });
  });
}
