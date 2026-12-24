// SPDX-License-Identifier: MIT
/** The tablets, PINs and noted presses of a PIN door (wave 0286), on every available dialect. */
import { describe, expect, it } from 'vitest';

import { manifestsRepo, pinDoorsRepo, type PinLimits, type PinNoted } from '../src/index.js';
import { TEST_DIALECTS, migrateOnly, useMetaDb } from './helpers/db.js';

const T0 = 1_750_000_000_000;
const MIN = 60_000;
const DAY = 86_400_000;
const LIMITS: PinLimits = { misses: 5, lockMs: 15 * MIN, dayMisses: 15, dayMs: DAY };
const door = { installId: 'inst_one', door: 'clock' };
const pin = (hash: string) => ({ hash, digits: 4 });
const who = (whoKey: string) => ({ ...door, whoKey });
const tablet = (pairHash: string, over: Record<string, unknown> = {}) => ({ ...door, label: 'Oven shelf', placeKey: '1', language: 'de-DE', pairHash, pairUntil: T0 + 10 * MIN, createdBy: 'usr_lena', ...over });

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`a PIN door's own tables [${dialect.name}]`, () => {
    const meta = useMetaDb(dialect, migrateOnly);
    const note = (deviceId: string, press: string, over: Partial<PinNoted> = {}) =>
      pinDoorsRepo(meta()).note({ ...door, deviceId, press, whoKey: '7', rowKey: '1', act: null, saidAt: T0, receivedAt: T0, why: 'wrong', sealedPin: null, doubt: null, late: false, ...over });

    it('pairs one tablet with one code, once and in time', async () => {
      const pins = pinDoorsRepo(meta());
      const made = (await pins.offer(tablet('code-a'), T0))!;
      expect(made).toMatchObject({ tokenHash: null, pairedAt: null, placeKey: '1', language: 'de-DE' });
      expect(await pins.offer(tablet('code-a'), T0)).toBeNull();
      const both = await Promise.all([pins.pair('code-a', 'token-1', T0 + 1), pins.pair('code-a', 'token-2', T0 + 1)]);
      expect(both.filter((one) => one !== null)).toHaveLength(1);
      expect(await pins.pair('code-a', 'token-3', T0 + 2)).toBeNull();
      const late = (await pins.offer(tablet('code-b'), T0))!;
      expect(await pins.pair('code-b', 'token-4', T0 + 10 * MIN)).toBeNull();
      expect([await pins.pairingRanOut('code-b', T0 + 10 * MIN), await pins.pairingRanOut('code-z', T0 + 10 * MIN)]).toEqual([true, false]);
      const token = both.find((one) => one !== null)!.tokenHash!;
      expect(await pins.endDevice(made.id, T0 + 3)).toBe(true);
      expect([await pins.deviceByToken(token), await pins.endDevice(made.id, T0 + 4)]).toEqual([null, false]);
      expect((await pins.devicesOf(door)).map((one) => one.id)).toEqual([late.id]);
    });

    it('counts a try before it is looked at, however many come at once', async () => {
      const pins = pinDoorsRepo(meta());
      await pins.begin(who('7'), T0);
      await pins.begin(who('7'), T0);
      const tries = await Promise.all(Array.from({ length: 12 }, () => pins.reserve(who('7'), LIMITS, T0 + 1)));
      expect(tries.filter(Boolean)).toHaveLength(5);
      for (let i = 0; i < 5; i += 1) await pins.wrong(who('7'), LIMITS, T0 + 2);
      expect(await pins.code(who('7'))).toMatchObject({ misses: 0, dayMisses: 5, lockedUntil: T0 + 2 + 15 * MIN, stoppedAt: null });
      expect([await pins.reserve(who('7'), LIMITS, T0 + 14 * MIN), await pins.reserve(who('7'), LIMITS, T0 + 16 * MIN)]).toEqual([false, true]);
      await pins.right(who('7'));
      expect(await pins.code(who('7'))).toMatchObject({ misses: 0, dayMisses: 5 });
      // Nobody else pays for it.
      await pins.begin(who('8'), T0);
      expect(await pins.reserve(who('8'), LIMITS, T0 + 3)).toBe(true);
    });

    it('stops after a day’s tries until there is a new start code, also the day after', async () => {
      const pins = pinDoorsRepo(meta());
      await pins.begin(who('9'), T0);
      for (let i = 0; i < 15; i += 1) {
        const at = T0 + Math.floor(i / 5) * 16 * MIN;
        expect(await pins.reserve(who('9'), LIMITS, at)).toBe(true);
        await pins.wrong(who('9'), LIMITS, at);
      }
      expect((await pins.code(who('9')))?.stoppedAt).toBe(T0 + 32 * MIN);
      expect(await pins.reserve(who('9'), LIMITS, T0 + 3 * DAY)).toBe(false);
      await pins.reset(who('9'), { hash: 'setup-1', until: T0 + 4 * DAY, by: 'usr_lena' }, T0 + 3 * DAY);
      expect(await pins.code(who('9'))).toMatchObject({ hash: null, round: 1, stoppedAt: null, dayMisses: 0, resetBy: 'usr_lena', toldAt: null });
      expect(await pins.reserve(who('9'), LIMITS, T0 + 3 * DAY)).toBe(true);
    });

    it('begins a new day’s count, and takes a start code once', async () => {
      const pins = pinDoorsRepo(meta());
      await pins.begin(who('10'), T0);
      expect(await pins.reserve(who('10'), LIMITS, T0)).toBe(true);
      await pins.reserve(who('10'), LIMITS, T0 + DAY);
      expect((await pins.code(who('10')))?.dayMisses).toBe(1);
      await pins.reset(who('10'), { hash: 'setup-2', until: T0 + DAY, by: null }, T0);
      expect(await pins.setWithCode(who('10'), 'setup-other', pin('hash'), T0 + 1)).toBe(false);
      const used = await Promise.all([pins.setWithCode(who('10'), 'setup-2', pin('hash-a'), T0 + 1), pins.setWithCode(who('10'), 'setup-2', pin('hash-b'), T0 + 1)]);
      expect(used.filter(Boolean)).toHaveLength(1);
      expect([await pins.told(who('10'), 1, T0 + 2), await pins.told(who('10'), 1, T0 + 3)]).toEqual([true, false]);
      await pins.reset(who('10'), { hash: 'setup-3', until: T0 + DAY, by: null }, T0 + 4);
      expect(await pins.setWithCode(who('10'), 'setup-3', pin('hash-c'), T0 + DAY)).toBe(false);
      await pins.setOwn(who('10'), pin('hash-d'), T0 + 5);
      expect(await pins.code(who('10'))).toMatchObject({ hash: 'hash-d', digits: 4, round: 2, setupHash: null });
      expect(await pins.whoAfter(door, '', 10)).toContain('10');
    });

    it('notes a press once, settles it once, and tells when a tablet begins to answer alike', async () => {
      const pins = pinDoorsRepo(meta());
      const made = (await pins.offer(tablet('code-n'), T0))!;
      const first = await note(made.id, 'press-1', { late: true });
      expect((await note(made.id, 'press-1', { act: 'in' })).id).toBe(first.id);
      expect(first).toMatchObject({ late: true, verdict: null, act: null });
      expect(await pins.notesSince({ ...door, whoKey: '7' }, ['wrong', 'locked'], T0 - 1)).toBe(1);
      const settled = await Promise.all([pins.settle(first.id, 'written', 'usr_a', T0 + 1), pins.settle(first.id, 'done', 'usr_b', T0 + 1)]);
      expect(settled.filter(Boolean)).toHaveLength(1);
      await note(made.id, 'press-2', { receivedAt: T0 + MIN });
      await note(made.id, 'press-3', { receivedAt: T0 + MIN, act: 'out' });
      expect(await pins.settleRepeated(who('7'), made.id, T0, T0 + 2 * MIN)).toBe(1);
      expect((await pins.open({ ...door, deviceIds: [made.id] })).map((one) => one.press)).toEqual(['press-3']);
      expect([await pins.beginAlike(made.id, T0), await pins.beginAlike(made.id, T0 + 1)]).toEqual([true, false]);
      const held = await note(made.id, 'press-4', { why: 'held', act: 'in', sealedPin: 'enc:v1:x' });
      // A wish for a PIN is held as well, and is no press.
      await note(made.id, 'press-5', { why: 'held' });
      const early = await note(made.id, 'press-6', { why: 'held', act: 'in', receivedAt: T0 - MIN, saidAt: T0 + DAY });
      const late = await note(made.id, 'press-7', { why: 'held', late: true, receivedAt: T0 + 2 * MIN });
      const waits = async () => (await pins.waiting({ ...door, whoKey: '7', deviceIds: [made.id] })).map((one) => one.id);
      // In the order they were received, whatever time they say.
      expect(await waits()).toEqual([early.id, held.id, late.id]);
      expect([await pins.judged(held.id), await pins.judged(held.id)]).toEqual([true, false]);
      expect(await pins.noteById(held.id)).toMatchObject({ why: 'held', verdict: 'right', sealedPin: null });
      await pins.becomes(early.id, 'wrong');
      await pins.becomes(early.id, 'locked');
      expect(await pins.noteById(early.id)).toMatchObject({ why: 'wrong', settledAt: null });
      expect(await waits()).toEqual([held.id, late.id]);
      await pins.becomes(late.id, 'wrong', T0 + 3 * MIN);
      expect(await pins.noteById(late.id)).toMatchObject({ outcome: 'over', settledAt: T0 + 3 * MIN });
      // Its row counts more than a lead who closed it in the same moment, and is written once.
      expect([await pins.settle(held.id, 'closed', 'usr_b', T0 + 4 * MIN), await pins.written(held.id, 'usr_a', T0 + 4 * MIN), await pins.written(held.id, 'usr_b', T0 + 5 * MIN)]).toEqual([true, true, false]);
      expect(await pins.noteById(held.id)).toMatchObject({ outcome: 'written', settledBy: 'usr_a' });
      // Pressed or sent later is handed in; a PIN typed and a wish for one are not. Whoever settled one at 4 made room.
      const mine = { deviceId: made.id, whoKey: '7' };
      expect([await pins.handedIn(mine, T0 - DAY), await pins.handedIn({ ...mine, whoKey: '8' }, T0 - DAY)]).toEqual([0, 0]);
      await note(made.id, 'press-9', { why: 'held', act: 'in', receivedAt: T0 + 5 * MIN });
      await note(made.id, 'press-10', { receivedAt: T0 + 5 * MIN });
      const nobody = await note(made.id, 'press-11', { act: 'in', whoKey: null, rowKey: null, receivedAt: T0 + 6 * MIN });
      expect([await pins.handedIn(mine, T0 - DAY), await pins.handedIn(mine, T0 + 5 * MIN), await pins.ofNobody(made.id, T0)]).toEqual([1, 0, 1]);
      const span = async (from: number, to: number) => (await pins.openBetween(made.id, from, to, '', 50)).map((one) => one.press).sort();
      expect([await span(T0 + 5 * MIN, T0 + 5 * MIN), await span(T0 + 6 * MIN, T0 + DAY)]).toEqual([['press-10', 'press-9'], ['press-11']]);
      expect([await pins.closeAll([nobody.id, held.id], 'usr_a', T0 + 7 * MIN), await pins.closeAll([nobody.id], 'usr_b', T0 + 8 * MIN), await pins.closeAll([], 'usr_a', T0)]).toEqual([1, 0, 0]);
      expect(await pins.noteById(nobody.id)).toMatchObject({ outcome: 'closed', settledBy: 'usr_a', settledAt: T0 + 7 * MIN });
      const other = await note(made.id, 'press-8', { why: 'held', act: 'in', sealedPin: 'enc:v1:y' });
      await pins.leaveHeld({ ...door, deviceIds: [made.id] });
      expect(await pins.noteById(other.id)).toMatchObject({ why: 'unchecked', sealedPin: null, settledAt: null });
      expect([await pins.endAlike(made.id, T0 + 9), await pins.endAlike(made.id, T0 + 10), (await pins.device(made.id))?.fineAt]).toEqual([true, false, T0 + 9]);
    });

    it('forgets old presses but those still waiting for a lead, and what belonged to an install that is gone', async () => {
      const pins = pinDoorsRepo(meta());
      const gone = 'inst_gone';
      const row = (await manifestsRepo(meta(), { encrypt: (v: string) => v, decrypt: (v: string) => v } as never).install({ manifestKey: 'rota', version: '1.0.0', kind: 'add-on', source: 'file', document: {}, connectionId: null } as never)).row;
      await meta().db.updateTable('adminium_manifests').set({ id: 'inst_one' }).where('id', '=', row.id).execute();
      const calm = (await pins.offer(tablet('code-t1'), T0))!;
      const alike = (await pins.offer(tablet('code-t2'), T0))!;
      const other = (await pins.offer(tablet('code-t3', { installId: gone }), T0))!;
      for (const [index, one] of [calm, alike, other].entries()) await pins.pair(`code-t${String(index + 1)}`, `tok-${String(index)}`, T0 + 1);
      await pins.beginAlike(alike.id, T0);
      await note(calm.id, 'old-held', { why: 'held', sealedPin: 'x' });
      await note(alike.id, 'old-held', { why: 'held', sealedPin: 'x' });
      await note(alike.id, 'old-wrong');
      await note(calm.id, 'new', { receivedAt: T0 + 20 * DAY });
      await pins.tidy(T0 + 14 * DAY, T0 + 20 * DAY);
      const left = [...(await pins.open({ ...door, deviceIds: [calm.id, alike.id] }))].map((one) => [one.deviceId, one.press, one.sealedPin]);
      expect(left).toEqual(expect.arrayContaining([[calm.id, 'new', null], [alike.id, 'old-held', null]]));
      expect(left).toHaveLength(2);
      expect([await pins.device(other.id), (await pins.device(calm.id))?.id]).toEqual([null, calm.id]);
      await pins.begin(who('7'), T0);
      await pins.forget(who('7'));
      expect([await pins.code(who('7')), await pins.open({ ...door, whoKey: '7' })]).toEqual([null, []]);
    });
  });
}
