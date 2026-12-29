// SPDX-License-Identifier: MIT
/**
 * The store of what is sent outside exactly once (wave 0280), on every
 * available dialect. What it must hold whatever the sender believes: one send
 * a source, one send a row, no create without a claim, none for a send that
 * has its document, and no move by a sender whose claim ran out.
 */
import { beforeEach, describe, expect, it } from 'vitest';

import { booksRepo, outsideSendsRepo, type OutsideChannel, type OutsideFigures, type OutsideRewrite, type PrepareInput } from '../src/index.js';
import { TEST_DIALECTS, migrateOnly, useMetaDb } from './helpers/db.js';

const T0 = 1_750_000_000_000;
const MIN = 60_000;
const figures: OutsideFigures = { number: 'INV-7', day: '2026-03-14', currency: 'EUR', total: 11_900, tax: 1_900, bodyHash: 'a'.repeat(64) };
const PLACE = { kind: 'books', remoteKey: 'Company-A', remoteName: 'Company A', manifestId: null, accountId: null, mark: '7K3F', instanceId: 'one', origin: 'https://a.example', startDay: '2026-03-01', createdBy: null };

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`outsideSendsRepo [${dialect.name}]`, () => {
    const meta = useMetaDb(dialect, migrateOnly);
    let repo: ReturnType<typeof outsideSendsRepo>;
    let channel: OutsideChannel;

    beforeEach(async () => {
      repo = outsideSendsRepo(meta());
      channel = await repo.openChannel(PLACE, T0);
    });

    const part = (rowKey: string, aspect?: string) => ({ connectionId: 'con_1', tableName: 'invoices', rowKey, ...(aspect === undefined ? {} : { aspect }) });
    const item = (source: string, change: Partial<PrepareInput> = {}): PrepareInput => ({ channelId: channel.id, kind: 'invoice', source, mark: 'MARKMARK', ...figures, parts: [part(source)], as: 'approved', ...change });
    /** Says yes to what the store has, or to new figures. */
    const yes = async (id: string, by: string | null = 'usr', change: Partial<OutsideRewrite> = {}, asDay?: string) => {
      const now = (await repo.send(id))!;
      return repo.approve(id, channel.id, { was: now.bodyHash, figures: { number: now.number, day: now.day, currency: now.currency, total: now.total, tax: now.tax, bodyHash: now.bodyHash }, parts: await repo.partsOf(id), needsId: now.needsId, ...change }, by, T0, asDay);
    };
    const made = async (source: string, change: Partial<PrepareInput> = {}): Promise<string> => {
      const done = await repo.prepare(item(source, change), T0);
      if (!done.made) throw new Error(`not made: ${done.why}`);
      return done.id;
    };
    const claimed = async (token = 'me', at = T0) => (await repo.claimNext(channel.id, token, at, at + 3 * MIN))!;
    const state = async (id: string) => (await repo.send(id))!.state;

    describe('a file', () => {
      const file = { service: 'practice', name: 'march.csv', fromDay: '2026-03-01', toDay: '2026-03-31', kinds: 'invoice,credit', part: 1, bytes: new Uint8Array([0, 255, 10, 195]), lineCount: 2, notes: [{ code: 'cents', ref: '0.01' }], madeBy: 'usr' };
      const claim = async (id: string, token = 'me') => repo.claimForFile(id, token, T0, T0 + 3 * MIN);

      it('and what stands in it are kept together, with its bytes as they were', async () => {
        await repo.takeLease(channel.id, 'me', T0, T0 + MIN);
        const [a, b] = [await made('1'), await made('2', { day: '2026-03-15' })];
        await made('3', { day: '2026-04-01' });
        expect((await repo.forFile(channel.id, ['invoice'], '2026-03-01', '2026-03-31')).map((one) => one.id)).toEqual([a, b]);
        await claim(a);
        // The second was never claimed: neither the file nor the first one stands.
        const all = [{ id: a, line: 3 }, { id: b, line: 4 }];
        expect(await repo.intoFile({ ...file, channelId: channel.id }, all, 'me', T0)).toBeNull();
        expect([await state(a), await booksRepo(meta()).files(channel.id)]).toEqual(['looking', []]);
        await claim(b);
        expect(await repo.intoFile({ ...file, channelId: channel.id }, all, 'other', T0)).toBeNull();
        const id = (await repo.intoFile({ ...file, channelId: channel.id }, all, 'me', T0))!;
        expect((await booksRepo(meta()).file(id))!.notes).toEqual(file.notes);
        expect(await repo.send(b)).toMatchObject({ state: 'sent', how: 'file', remoteId: `${id}:4`, claim: null });
        const kept = (await booksRepo(meta()).file(id))!;
        expect([[...kept.bytes], kept.part, kept.lineCount, kept.handedAt]).toEqual([[0, 255, 10, 195], 1, 2, null]);
      });

      it('is taken back only until somebody has it', async () => {
        await repo.takeLease(channel.id, 'me', T0, T0 + MIN);
        const [a, other] = [await made('1'), await made('2')];
        await yes(other);
        await claim(a);
        const id = (await repo.intoFile({ ...file, channelId: channel.id }, [{ id: a, line: 3 }], 'me', T0))!;
        expect(await repo.unfile(id, T0 + 1)).toMatchObject({ file: { id }, stood: [{ id: a }] });
        expect(await repo.send(a)).toMatchObject({ state: 'approved', how: null, remoteId: null, sentAt: null });
        await claim(a);
        const again = (await repo.intoFile({ ...file, channelId: channel.id }, [{ id: a, line: 3 }], 'me', T0))!;
        const store = booksRepo(meta());
        expect(await store.handFile(again, 'usr', T0 + 2)).toBe(true);
        expect(await store.handFile(again, 'usr2', T0 + 3)).toBe(false);
        expect(await repo.unfile(again, T0 + 4)).toBeNull();
        expect([await state(a), (await store.files(channel.id)).map((one) => [one.id, one.handedBy])]).toEqual(['sent', [[again, 'usr']]]);
      });

      it('stands again as it was where no other took its place, and only then', async () => {
        await repo.takeLease(channel.id, 'me', T0, T0 + MIN);
        const [a, b] = [await made('1'), await made('2')];
        for (const one of [a, b]) await claim(one);
        const id = (await repo.intoFile({ ...file, channelId: channel.id }, [{ id: a, line: 3 }, { id: b, line: 4 }], 'me', T0))!;
        const before = [await repo.send(a), await repo.send(b), await booksRepo(meta()).file(id)];
        const same = (all: readonly unknown[]) => all.map((one) => ({ ...(one as object), updatedAt: 0, nextAt: 0 }));
        const back = (await repo.unfile(id, T0 + 1))!;
        expect(await repo.refile(back, T0 + 2)).toBe(true);
        expect(same([await repo.send(a), await repo.send(b), await booksRepo(meta()).file(id)])).toEqual(same(before));
        // One of the two goes another way meanwhile: neither the file nor the other one stands again.
        const again = (await repo.unfile(id, T0 + 3))!;
        await claim(b);
        expect(await repo.refile(again, T0 + 4)).toBe(false);
        expect([await state(a), await state(b), await booksRepo(meta()).files(channel.id)]).toEqual(['approved', 'looking', []]);
      });

      it('is not made on a line that a person holds, nor of one whose base has not gone', async () => {
        await repo.takeLease(channel.id, 'me', T0, T0 + MIN);
        const base = await made('1');
        const paid = await made('2', { needsId: base });
        expect(await claim(paid)).toBeNull();
        expect(await repo.claimForFile(paid, 'me', T0, T0 + 3 * MIN, true)).not.toBeNull();
        await claim(base);
        await repo.hold(channel.id, 'paused', T0);
        expect(await repo.intoFile({ ...file, channelId: channel.id }, [{ id: base, line: 3 }], 'me', T0)).toBeNull();
      });

      it('counts what still needs a person in its days', async () => {
        await made('1', { as: 'prepared' });
        await made('2', { as: { code: 'no-match' } });
        await made('3');
        await made('4', { as: 'prepared', day: '2026-04-01' });
        expect(await repo.openIn(channel.id, '2026-03-01', '2026-03-31')).toEqual({ count: 2, numbers: [expect.any(String), expect.any(String)] });
      });
    });

    it('a place has one channel for ever, whose mark and start day stay', async () => {
      await made('1');
      await repo.hold(channel.id, 'copied', T0);
      await repo.closeChannel(channel.id, T0 + 1);
      expect(await repo.openChannels()).toEqual([]);
      const again = await repo.openChannel({ ...PLACE, mark: 'ZZZZ', startDay: '2026-06-01', remoteName: 'Renamed', instanceId: 'two' }, T0 + 2);
      expect(again).toMatchObject({ id: channel.id, mark: '7K3F', startDay: '2026-03-01', remoteName: 'Renamed', instanceId: 'one', state: 'open', hold: 'copied' });
      expect(await repo.release(channel.id, 'copied', { instanceId: 'two', origin: null }, T0 + 3)).toBe(true);
      await repo.hold(channel.id, 'sign-in', T0 + 4);
      expect(await repo.openChannel(PLACE, T0 + 5)).toMatchObject({ instanceId: 'two', hold: null });
      expect((await repo.openChannel({ ...PLACE, remoteKey: 'company-a' }, T0)).id).not.toBe(channel.id);
      const both = await Promise.all([1, 2].map(() => repo.openChannel({ ...PLACE, remoteKey: 'C' }, T0)));
      expect(both[0]!.id).toBe(both[1]!.id);
    });

    it('signing in goes on with an open line only, and ends no hold a person must end', async () => {
      const by = { manifestId: 'mft_2', accountId: 'acc_2' };
      await repo.hold(channel.id, 'sign-in', T0);
      await repo.trouble(channel.id, 'down', T0);
      expect(await repo.signedIn(channel.id, by, T0 + 1)).toBe(true);
      expect(await repo.channel(channel.id)).toMatchObject({ ...by, hold: null, trouble: null });
      await repo.hold(channel.id, 'paused', T0 + 2);
      expect(await repo.signedIn(channel.id, by, T0 + 3)).toBe(true);
      expect(await repo.channel(channel.id)).toMatchObject({ hold: 'paused' });
      await repo.closeChannel(channel.id, T0 + 4);
      expect(await repo.signedIn(channel.id, { manifestId: 'mft_3', accountId: 'acc_3' }, T0 + 5)).toBe(false);
      expect(await repo.channel(channel.id)).toMatchObject({ ...by, state: 'closed' });
    });

    it('knows the clock its servers share, and how many creates have no known end', async () => {
      const shared = await repo.clock();
      if (dialect.name === 'sqlite') expect(shared).toBeNull();
      else expect(Math.abs(shared! - Date.now())).toBeLessThan(MIN);
      const id = await made('1');
      expect(await repo.unanswered(channel.id)).toBe(0);
      const one = await claimed();
      const { number, day, currency, total, tax, bodyHash } = one;
      await repo.startPut(id, 'me', { number, day, currency, total, tax, bodyHash }, T0, T0 + MIN, T0 + 60 * MIN);
      expect(await repo.unanswered(channel.id)).toBe(1);
      // Found dead long before the service's own time is over: it is not looked for until then.
      await repo.freeDead(channel.id, T0 + 5 * MIN);
      expect(await repo.send(id)).toMatchObject({ state: 'unsure', nextAt: T0 + 60 * MIN });
    });

    it('one source gives one send, and a row is in one send for each aspect', async () => {
      const first = await made('1');
      expect(await repo.prepare(item('1'), T0)).toEqual({ made: false, why: 'known' });
      // The day holds a row that is an invoice already: it waits for a person, with none of its rows.
      const day = await repo.prepare(item('2026-03-14', { kind: 'takings', parts: [part('8'), part('1')] }), T0);
      expect(day).toMatchObject({ made: false, why: 'row-taken' });
      const stuck = (await repo.bySource(channel.id, 'takings', '2026-03-14'))!;
      expect(stuck).toMatchObject({ state: 'needs-you', code: 'row-taken' });
      expect(await repo.partsOf(stuck.id)).toEqual([]);
      expect(await yes(stuck.id, 'usr', { parts: [part('8'), part('1')] })).toBe('row-taken');
      expect((await repo.send(stuck.id))!.state).toBe('needs-you');
      expect(await repo.forget(stuck.id)).toBe(true);
      expect(await repo.prepare(item('2026-03-14', { kind: 'takings', parts: [part('8')] }), T0)).toMatchObject({ made: true });
      expect(await repo.prepare(item('fee-1', { kind: 'fee', parts: [part('1', 'fee')] }), T0)).toMatchObject({ made: true });
      expect(await repo.partsOf(first)).toEqual([{ connectionId: 'con_1', tableName: 'invoices', rowKey: '1', aspect: 'whole', figures: null, owner: null }]);
      // Case is a difference on every engine.
      expect(await repo.prepare(item('a'), T0)).toMatchObject({ made: true });
      expect(await repo.prepare(item('A'), T0)).toMatchObject({ made: true });
      await expect(repo.prepare(item('9', { channelId: 'och_none' }), T0)).rejects.toThrow();
    });

    it('the same source prepared by two at once is one send', async () => {
      const done = await Promise.all([repo.prepare(item('1'), T0), repo.prepare(item('1'), T0)]);
      expect(done.filter((one) => one.made)).toHaveLength(1);
      expect(done.find((one) => !one.made)).toEqual({ made: false, why: 'known' });
    });

    it('a figure too wide for a small column is kept whole', async () => {
      const id = await made('1', { total: 9_007_199_254_740_991, tax: -9_000_000_000 });
      expect(await repo.send(id)).toMatchObject({ total: 9_007_199_254_740_991, tax: -9_000_000_000 });
    });

    it('one waiting for a yes follows its rows; the yes is for what was seen', async () => {
      const id = await made('1', { as: 'prepared' });
      expect(await state(id)).toBe('prepared');
      expect(await claimed()).toBeNull();
      const now = { ...figures, total: 5_000, bodyHash: 'b'.repeat(64) };
      expect(await repo.refresh(id, channel.id, { was: figures.bodyHash, figures: now, parts: [part('1'), part('2')] }, T0)).toBe('done');
      expect(await repo.partsOf(id)).toHaveLength(2);
      expect(await yes(id, 'usr', { was: figures.bodyHash })).toBe('moved-on');
      expect(await yes(id)).toBe('done');
      expect(await repo.send(id)).toMatchObject({ state: 'approved', approvedBy: 'usr', total: 5_000 });
      expect(await repo.refresh(id, channel.id, { was: now.bodyHash, figures, parts: [] }, T0)).toBe('moved-on');
      // A row that is taken leaves it as it was.
      const other = await made('3', { as: 'prepared' });
      expect(await repo.refresh(other, channel.id, { was: figures.bodyHash, figures: now, parts: [part('1')] }, T0)).toBe('row-taken');
      expect((await repo.send(other))!.bodyHash).toBe(figures.bodyHash);
      expect(await repo.partsOf(other)).toHaveLength(1);
    });

    it('keeps what was booked of a row, by line and by matter', async () => {
      const sale = await made('d1', { parts: [{ ...part('1', 'sale'), figures: { sales: [80_000, 15_200], cards: 5_000 } }, { ...part('1', 'money'), figures: { cash: 100_200 } }] });
      const later = await made('d2', { parts: [{ ...part('1', 'money.999'), figures: { cash: -200 } }], as: 'prepared' });
      const booked = await repo.booked(channel.id, 'con_1', 'invoices', ['1', '2']);
      expect(booked.map(({ sendId, state: at, aspect, figures: is }) => ({ sendId, at, aspect, is }))).toEqual(
        expect.arrayContaining([
          { sendId: sale, at: 'approved', aspect: 'sale', is: { sales: [80_000, 15_200], cards: 5_000 } },
          { sendId: sale, at: 'approved', aspect: 'money', is: { cash: 100_200 } },
          { sendId: later, at: 'prepared', aspect: 'money.999', is: { cash: -200 } },
        ]),
      );
      expect(booked).toHaveLength(3);
      expect(await repo.booked(channel.id, 'con_2', 'invoices', ['1'])).toEqual([]);
      for (const wrong of [{ 'Anna Berg': 1 }, { sales: 1.5 }, { sales: 'x' }]) await expect(repo.prepare(item('d3', { parts: [{ ...part('3'), figures: wrong as never }] }), T0)).rejects.toThrow();
      expect(await repo.fresh(channel.id, 'invoice', ['d1', 'd3', 'd3', 'd2'])).toEqual(['d3']);
      expect(await repo.fresh(channel.id, 'takings', ['d1'])).toEqual(['d1']);
    });

    it('one a person left out comes back, with what hung on it; one only written down does not', async () => {
      const base = await made('1', { as: 'prepared', day: '2026-02-01' });
      const paid = await made('p1', { kind: 'payment', as: 'prepared', needsId: base });
      expect(await repo.leaveOut(base, 'Booked by hand', 'usr', T0, 'before-start')).toBe(true);
      expect(await repo.send(base)).toMatchObject({ state: 'left-out', code: 'before-start', reason: 'Booked by hand', settledBy: 'usr' });
      // What hung on it goes the same way, and nobody is asked.
      await repo.stopOrphans(channel.id, T0);
      expect(await repo.send(paid)).toMatchObject({ state: 'left-out', code: 'before-start', reason: null });
      expect(await repo.untold(channel.id, T0, 10)).toEqual([]);
      expect(await repo.putBack(base, 'usr2', T0 + 1)).toBe(true);
      expect(await repo.send(base)).toMatchObject({ state: 'prepared', code: null, reason: null, settledBy: 'usr2' });
      expect(await repo.send(paid)).toMatchObject({ state: 'prepared', code: null });
      expect(await repo.putBack(base, 'usr', T0)).toBe(false);
      const written = await made('w', { as: 'left-out', code: 'opening' });
      expect(await repo.putBack(written, 'usr', T0)).toBe(false);
      expect(await state(written)).toBe('left-out');
    });

    it('knows which sources a person left out while they were stuck with a code', async () => {
      const day = (source: string, change: Partial<PrepareInput> = {}) => made(source, { kind: 'takings', as: 'prepared', ...change });
      await repo.leaveOut(await day('till~1'), 'Counted by hand', 'usr', T0, 'wrong-sum');
      await repo.leaveOut(await day('till~2'), 'Counted by hand', 'usr', T0, 'opening');
      await repo.leaveOut(await day('shop~1'), 'Counted by hand', 'usr', T0, 'wrong-sum');
      await repo.leaveOut(await day('till~3', { kind: 'invoice' }), 'Counted by hand', 'usr', T0, 'wrong-sum');
      await day('till~4', { as: 'left-out', code: 'wrong-sum' });
      await day('till~5');
      expect(await repo.leftOutWith(channel.id, 'takings', 'till~', 'wrong-sum')).toEqual(['till~1']);
    });

    it('one left out with a document outside comes back as what is still to be settled', async () => {
      const id = await made('1');
      const held = await claimed();
      await repo.settle(held.id, 'me', 'looking', { to: 'needs-you', code: 'differs', remoteId: 'doc-1' }, T0);
      expect(await repo.leaveOut(id, 'Seen to', 'usr', T0)).toBe(true);
      expect(await repo.putBack(id, 'usr', T0)).toBe(true);
      expect(await repo.send(id)).toMatchObject({ state: 'needs-you', code: 'differs', remoteId: 'doc-1' });
      expect(await yes(id)).toBe('moved-on');
    });

    it('a row taken out waits in a send of its own, or nothing is taken out', async () => {
      const id = await made('d', { kind: 'takings', as: 'prepared', parts: [part('1', 'sale'), part('1', 'money'), part('2', 'sale')] });
      const alone = (row: string, source = `d~${row}`): PrepareInput => item(source, { kind: 'takings', mark: `MARK${row}000`, parts: [part(row, 'sale'), part(row, 'money')], bodyHash: 'c'.repeat(64) });
      expect(await repo.setApart(id, 'z'.repeat(64), [alone('1')], 'Wrong', 'usr', T0)).toBe('moved-on');
      expect(await repo.setApart(id, figures.bodyHash, [alone('1')], 'Wrong', 'usr', T0)).toBe('done');
      expect((await repo.partsOf(id)).map((one) => one.rowKey)).toEqual(['2']);
      const apart = (await repo.bySource(channel.id, 'takings', 'd~1'))!;
      expect(apart).toMatchObject({ state: 'left-out', code: 'apart', reason: 'Wrong', settledBy: 'usr' });
      expect((await repo.partsOf(apart.id)).map((one) => [one.rowKey, one.aspect]).sort()).toEqual([['1', 'money'], ['1', 'sale']]);
      // The second cannot be written, so the first is not either.
      expect(await repo.setApart(id, figures.bodyHash, [alone('2'), alone('1', 'again')], 'Wrong', 'usr', T0)).toBe('row-taken');
      expect((await repo.partsOf(id)).map((one) => one.rowKey)).toEqual(['2']);
      expect(await repo.bySource(channel.id, 'takings', 'd~2')).toBeNull();
      expect(await repo.putBack(apart.id, 'usr', T0)).toBe(true);
    });

    it('forgets what was only written down, and nothing a person said', async () => {
      const written = await made('1', { as: 'left-out', code: 'own-books' });
      const other = await made('2', { as: 'left-out', code: 'opening' });
      const byHand = await made('3', { as: 'prepared' });
      await repo.leaveOut(byHand, 'No', 'usr', T0, 'own-books');
      expect(await repo.forgetWritten(channel.id, 'own-books', ['2', '3'])).toBe(0);
      expect(await repo.forgetWritten(channel.id, 'own-books')).toBe(1);
      expect(await repo.send(written)).toBeNull();
      expect(await state(other)).toBe('left-out');
      expect(await state(byHand)).toBe('left-out');
      expect(await repo.fresh(channel.id, 'invoice', ['1', '2', '3'])).toEqual(['1']);
      expect(await repo.prepare(item('1'), T0)).toMatchObject({ made: true });
    });

    it('knows whose rows went, by order, by day and by line', async () => {
      const row = (rowKey: string, aspect: string, owner: string | null, figures: Record<string, number | [number, number]>) => ({ connectionId: 'con_1', tableName: 'tickets', rowKey, aspect, owner, figures });
      const day = await made('till~2026-03-14~EUR', { kind: 'takings', parts: [row('1', 'sale', 'till~t~1', { 'sales.1900': [1000, 190] }), row('9', 'money', 'till~t~1', { 'm.cash': 1190 }), row('5', 'drawer', null, { 'm.cash': -50 })] });
      await made('till~2026-03-20~EUR', { kind: 'takings', number: 'INV-8', day: '2026-03-20', as: 'prepared', parts: [row('2', 'sale', 'till~t~2', { cards: [5000, 0] })] });
      expect((await repo.bookedOf(channel.id, ['till~t~1', 'till~t~3'])).map((one) => [one.rowKey, one.owner, one.state, one.sendId])).toEqual([['1', 'till~t~1', 'approved', day], ['9', 'till~t~1', 'approved', day]]);
      const { owners, rows } = await repo.inDays(channel.id, 'takings', 'till~', '2026-03-01', '2026-03-31');
      expect([owners.sort(), rows]).toEqual([['till~t~1', 'till~t~2'], [{ tableName: 'tickets', rowKey: '5' }]]);
      expect(await repo.inDays(channel.id, 'takings', 'shop~', '2026-03-01', '2026-03-31')).toEqual({ owners: [], rows: [] });
      expect((await repo.entriesIn(channel.id, ['takings'], 'till~', '2026-03-15', '2026-03-31')).map((one) => one.number)).toEqual(['INV-8']);

      // A line counts once its entry is on its way: one that only waits can still be put together anew.
      expect([await repo.hasLine(channel.id, 'till~', 'sales.1900'), await repo.hasLine(channel.id, 'till~', 'cards')]).toEqual([false, false]);
      expect((await claimed()).id).toBe(day);
      expect([await repo.hasLine(channel.id, 'till~', 'sales.1900'), await repo.hasLine(channel.id, 'till~', 'sales.19'), await repo.hasLine(channel.id, 'shop~', 'sales.1900')]).toEqual([true, false, false]);
      expect((await repo.notThere(channel.id, '2026-03-01', '2026-03-31')).length).toBe(2);
    });

    it('forgets the sources of one rule only while none of them went and nobody decided', async () => {
      const day = (n: number, change: Partial<PrepareInput> = {}) => made(`till~${String(n)}`, { kind: 'takings', number: `T-${String(n)}`, as: 'prepared', parts: [part(`t${String(n)}`)], ...change });
      const all = async () => (await repo.entriesIn(channel.id, ['takings', 'invoice'], '', '2026-01-01', '2026-12-31')).map((one) => one.number).sort();
      await day(1);
      await day(2, { as: 'left-out', code: 'test-payment' });
      await made('till~3', { number: 'I-3' });
      expect(await repo.forgetUnsent(channel.id, { kinds: ['takings'], prefix: 'till~' })).toBe(true);
      expect(await all()).toEqual(['I-3']);
      await day(4);
      const said = await day(5);
      await yes(said);
      expect(await repo.forgetUnsent(channel.id, { kinds: ['takings'], prefix: 'till~' })).toBe(false);
      expect(await all()).toEqual(['I-3', 'T-4', 'T-5']);
    });

    it('takes another first day only while nothing went and nobody decided', async () => {
      await made('1', { as: 'prepared' });
      await made('2', { as: 'left-out', code: 'opening' });
      await repo.takeLease(channel.id, 'me', T0, T0 + MIN);
      expect(await repo.restart(channel.id, '2026-04-01', T0)).toBe('busy');
      expect(await repo.restart(channel.id, '2026-04-01', T0 + 2 * MIN)).toBe('done');
      expect(await repo.channel(channel.id)).toMatchObject({ startDay: '2026-04-01' });
      expect(await repo.counts(channel.id)).toEqual({});
      const id = await made('1', { as: 'prepared' });
      await made('3', { as: 'prepared' });
      await repo.leaveOut(id, 'No', 'usr', T0);
      expect(await repo.restart(channel.id, '2026-05-01', T0 + 2 * MIN)).toBe('too-late');
      // Too late changes nothing at all.
      expect(await repo.channel(channel.id)).toMatchObject({ startDay: '2026-04-01' });
      expect(await repo.counts(channel.id)).toEqual({ prepared: 1, 'left-out': 1 });
    });

    it('lists by day, the newest first, a page at a time', async () => {
      for (const [source, day] of [['1', '2026-03-01'], ['2', '2026-03-03'], ['3', '2026-03-02'], ['4', '2026-03-02']] as const) await made(source, { day, as: source === '1' ? 'approved' : 'prepared' });
      const first = await repo.list(channel.id, { limit: 2 });
      const rest = await repo.list(channel.id, { after: first.at(-1)!, limit: 5 });
      expect([...first, ...rest].map((one) => one.day)).toEqual(['2026-03-03', '2026-03-02', '2026-03-02', '2026-03-01']);
      expect(new Set([...first, ...rest].map((one) => one.id)).size).toBe(4);
      expect(await repo.list(channel.id, { states: ['approved'], kinds: ['invoice'], limit: 5 })).toHaveLength(1);
      expect(await repo.list(channel.id, { kinds: ['payment'], limit: 5 })).toEqual([]);
      const held = await claimed();
      expect(await repo.lastSent(channel.id)).toBeNull();
      await repo.settle(held.id, 'me', 'looking', { to: 'sent', how: 'found', remoteId: 'doc-1', remoteVersion: null }, T0);
      expect(await repo.lastSent(channel.id)).toMatchObject({ id: held.id });
      expect(await repo.list(channel.id, { drifted: true, limit: 5 })).toEqual([]);
      await repo.looked(held.id, 'void', T0);
      expect(await repo.list(channel.id, { drifted: true, limit: 5 })).toHaveLength(1);
      expect(await repo.drifted(channel.id)).toBe(1);
      expect((await repo.channelsOf('books')).map((one) => one.id)).toEqual([channel.id]);
    });

    it('one that is written down and never sent stays so', async () => {
      const id = await made('open', { kind: 'opening', as: 'left-out', code: 'opening' });
      expect(await repo.send(id)).toMatchObject({ state: 'left-out', code: 'opening' });
      expect(await yes(id)).toBe('moved-on');
      expect(await claimed()).toBeNull();
    });

    it('a stuck one is told once a reason, and is looked at again until it is right', async () => {
      const id = await made('1', { as: { code: 'no-match', part: 'tax', ref: '19' } });
      expect(await repo.send(id)).toMatchObject({ state: 'needs-you', code: 'no-match', part: 'tax', ref: '19' });
      await repo.markTold([id], T0);
      await repo.stick(id, { code: 'no-match', part: 'tax', ref: '19' }, T0 + 1);
      expect((await repo.send(id))!.toldAt).toBe(T0);
      expect(await repo.waiting(channel.id, ['no-match'], T0 + 1, 9)).toEqual([]);
      expect(await repo.waiting(channel.id, ['other'], T0 + 9, 9)).toEqual([]);
      expect(await repo.waiting(channel.id, ['no-match'], T0 + 9, 9)).toHaveLength(1);
      await repo.touch(id, T0 + 20);
      expect(await repo.waiting(channel.id, ['no-match'], T0 + 9, 9)).toEqual([]);
      await repo.stick(id, { code: 'no-match', part: 'tax', ref: '7' }, T0 + 1);
      expect((await repo.send(id))!.toldAt).toBeNull();
      expect(await repo.refresh(id, channel.id, { was: figures.bodyHash, figures, parts: [part('1')] }, T0)).toBe('done');
      expect(await repo.send(id)).toMatchObject({ state: 'prepared', code: null, ref: null });
      expect(await yes(id, null)).toBe('done');
      expect(await repo.send(id)).toMatchObject({ state: 'approved', approvedBy: null });
      // Approved: neither stuck nor gone any more by these doors.
      await repo.stick(id, { code: 'no-match' }, T0);
      await repo.stick('ous_none', { code: 'no-match' }, T0);
      await repo.drop(id, 'gone', T0);
      expect(await state(id)).toBe('approved');
      const gone = await made('2', { as: 'prepared' });
      await repo.drop(gone, 'gone', T0);
      expect(await repo.send(gone)).toMatchObject({ state: 'left-out', code: 'gone' });
    });

    it('finds those that waited for what was seen to since they were looked at, and no other', async () => {
      const [cash, card, sum] = [await made('1', { as: { code: 'no-match', ref: 'cash' } }), await made('2', { as: { code: 'no-match', ref: 'card' } }), await made('3', { as: { code: 'does-not-add-up', ref: 'cash' } })];
      await made('4', { as: 'prepared' });
      const found = async (...what: Parameters<typeof repo.seenTo>[1]) => {
        const all = (await repo.seenTo(channel.id, what, 9)).map((one) => one.id).sort();
        expect(await repo.countSeenTo(channel.id, what)).toBe(all.length);
        return all;
      };
      expect(await found()).toEqual([]);
      expect(await found({ code: 'no-match', ref: 'cash', since: T0 })).toEqual([]);
      expect(await found({ code: 'no-match', ref: 'cash', since: T0 + 1 })).toEqual([cash]);
      expect(await found({ code: 'no-match', ref: 'cash', since: T0 + 1 }, { code: 'no-match', ref: 'card', since: T0 }, { code: 'does-not-add-up', since: T0 + 1 })).toEqual([cash, sum].sort());
      await repo.touch(cash, T0 + 5);
      expect(await found({ code: 'no-match', since: T0 + 5 })).toEqual([card]);
      expect(await repo.seenTo(channel.id, [{ code: 'no-match', since: T0 + 9 }], 1)).toHaveLength(1);
    });

    it('a document a person typed is this one only when a person says so', async () => {
      const id = await made('1');
      await claimed();
      await repo.settle(id, 'me', 'looking', { to: 'needs-you', code: 'number-used', ref: 'typed-1' }, T0);
      expect(await repo.sameAsThere(id, 'usr', T0)).toBe(true);
      expect(await repo.send(id)).toMatchObject({ state: 'sent', how: 'hand', remoteId: 'typed-1', ref: null });
      const other = await made('2');
      await claimed();
      await repo.settle(other, 'me', 'looking', { to: 'needs-you', code: 'not-matched', ref: 'acc-1' }, T0);
      expect(await repo.sameAsThere(other, 'usr', T0)).toBe(false);
    });

    it('two senders at once: one gets the send', async () => {
      await made('1');
      const got = await Promise.all(['a', 'b'].map((token) => repo.claimNext(channel.id, token, T0, T0 + MIN)));
      expect(got.filter((one) => one !== null)).toHaveLength(1);
      const leases = await Promise.all(['a', 'b'].map((token) => repo.takeLease(channel.id, token, T0, T0 + MIN)));
      expect(leases.filter(Boolean)).toHaveLength(1);
    });

    it('a lease is one sender\'s until it ends', async () => {
      expect(await repo.takeLease(channel.id, 'a', T0, T0 + MIN)).toBe(true);
      expect(await repo.renewLease(channel.id, 'b', T0, T0 + 2 * MIN)).toBe(false);
      expect(await repo.renewLease(channel.id, 'a', T0, T0 + 2 * MIN)).toBe(true);
      await repo.releaseLease(channel.id, 'b');
      expect(await repo.takeLease(channel.id, 'b', T0 + MIN, T0 + 3 * MIN)).toBe(false);
      expect(await repo.takeLease(channel.id, 'b', T0 + 2 * MIN, T0 + 3 * MIN)).toBe(true);
      expect(await repo.renewLease(channel.id, 'a', T0 + 2 * MIN, T0 + 9 * MIN)).toBe(false);
      await repo.releaseLease(channel.id, 'b');
      await repo.closeChannel(channel.id, T0);
      expect(await repo.takeLease(channel.id, 'c', T0 + 9 * MIN, T0 + 10 * MIN)).toBe(false);
    });

    it('goes in the order of the days, and a payment after its invoice', async () => {
      const invoice = await made('1', { day: '2026-03-20' });
      const payment = await made('2', { kind: 'payment', day: '2026-03-10', needsId: invoice });
      const early = await made('3', { day: '2026-03-12' });
      expect((await claimed('a')).id).toBe(early);
      expect((await claimed('b')).id).toBe(invoice);
      expect(await claimed('c')).toBeNull();
      expect(await repo.hasDue(channel.id, T0)).toBe(false);
      await repo.settle(invoice, 'b', 'looking', { to: 'sent', how: 'found', remoteId: 'r', remoteVersion: null }, T0);
      expect(await repo.hasDue(channel.id, T0)).toBe(true);
      expect((await claimed('c')).id).toBe(payment);
    });

    it('one whose base will never go waits for a person', async () => {
      const invoice = await made('1', { as: 'prepared' });
      const payment = await made('2', { kind: 'payment', needsId: invoice });
      expect(await repo.stopOrphans(channel.id, T0)).toBe(0);
      expect(await repo.leaveOut(invoice, 'By hand', 'usr', T0)).toBe(true);
      expect(await repo.stopOrphans(channel.id, T0)).toBe(1);
      expect(await repo.send(payment)).toMatchObject({ state: 'needs-you', code: 'base-left-out' });
    });

    it('a create is written down first, once, and only under a living claim', async () => {
      const id = await made('1');
      expect(await repo.startPut(id, 'me', figures, T0, T0 + MIN, T0 + 10 * MIN)).toBe(false);
      await claimed('me');
      expect(await repo.startPut(id, 'other', figures, T0, T0 + MIN, T0 + 10 * MIN)).toBe(false);
      expect(await repo.startPut(id, 'me', figures, T0 + 3 * MIN, T0 + 4 * MIN, T0 + 3 * MIN + 10 * MIN)).toBe(false);
      expect(await repo.startPut(id, 'me', { ...figures, total: 1 }, T0 + 1, T0 + MIN, T0 + 1 + 10 * MIN)).toBe(true);
      expect(await repo.send(id)).toMatchObject({ state: 'putting', putAt: T0 + 1, puts: 1, total: 1 });
      expect(await repo.startPut(id, 'me', figures, T0 + 1, T0 + MIN, T0 + 1 + 10 * MIN)).toBe(false);
      expect(await repo.leaveOut(id, 'x', 'usr', T0)).toBe(false);
      expect(await repo.settle(id, 'other', 'putting', { to: 'closed-month' }, T0)).toBe(false);
      expect(await repo.settle(id, 'me', 'looking', { to: 'closed-month' }, T0)).toBe(false);
      expect(await repo.settle(id, 'me', 'putting', { to: 'sent', how: 'put', remoteId: 'doc-1', remoteVersion: 'v1' }, T0 + 2)).toBe(true);
      expect(await repo.send(id)).toMatchObject({ state: 'sent', remoteId: 'doc-1', putAt: null, claim: null, sentAt: T0 + 2 });
      // Sent is the end: nothing brings it back.
      expect(await yes(id)).toBe('moved-on');
      expect(await repo.leaveOut(id, 'x', 'usr', T0)).toBe(false);
      expect(await repo.forget(id)).toBe(false);
      expect(await claimed()).toBeNull();
    });

    it('a document outside with other figures is never created again', async () => {
      const id = await made('1');
      await claimed();
      await repo.startPut(id, 'me', figures, T0, T0 + MIN, T0 + 10 * MIN);
      await repo.settle(id, 'me', 'putting', { to: 'needs-you', code: 'differs', part: 'tax', remoteId: 'doc-1' }, T0);
      expect(await repo.send(id)).toMatchObject({ state: 'needs-you', remoteId: 'doc-1', putAt: null });
      expect(await yes(id)).toBe('moved-on');
      expect(await repo.forget(id)).toBe(false);
      expect(await repo.lookAgain(id, 'usr', T0)).toBe(false);
      expect(await repo.sameAsThere(id, 'usr', T0 + 5)).toBe(true);
      expect(await repo.send(id)).toMatchObject({ state: 'sent', how: 'hand', settledBy: 'usr', code: null });
    });

    it('what a dead sender left is taken up: looked only goes back, asked for is unsure', async () => {
      const looked = await made('1');
      const asked = await made('2', { day: '2026-03-15' });
      await claimed('a');
      await claimed('b');
      await repo.startPut(asked, 'b', figures, T0 + MIN, T0 + 4 * MIN, T0 + 11 * MIN);
      expect(await repo.freeDead(channel.id, T0 + 2 * MIN)).toBe(0);
      expect(await repo.freeDead(channel.id, T0 + 4 * MIN)).toBe(2);
      expect(await repo.send(looked)).toMatchObject({ state: 'approved', claim: null });
      expect(await repo.send(asked)).toMatchObject({ state: 'unsure', code: 'no-answer', nextAt: T0 + 11 * MIN, putAt: T0 + MIN });
      // The sender that was thought dead wakes up: nothing it says counts.
      expect(await repo.settle(asked, 'b', 'putting', { to: 'approved', nextAt: 0, tried: false, code: null }, T0)).toBe(false);
      expect(await repo.startPut(looked, 'a', figures, T0 + MIN, T0 + 9 * MIN, T0 + 11 * MIN)).toBe(false);
      // Unknown means unknown: it cannot be left out or approved anew.
      expect(await repo.leaveOut(asked, 'x', 'usr', T0)).toBe(false);
      expect(await yes(asked)).toBe('moved-on');
      // Taken up to look, and that sender dies too: still unsure.
      expect((await repo.claimNext(channel.id, 'c', T0 + 4 * MIN, T0 + 5 * MIN))!.id).toBe(looked);
      expect((await repo.claimNext(channel.id, 'c', T0 + 11 * MIN, T0 + 12 * MIN))!.id).toBe(asked);
      await repo.freeDead(channel.id, T0 + 20 * MIN);
      expect(await state(asked)).toBe('unsure');
    });

    it('counts tries, and asks for a person when no create was ever answered', async () => {
      const id = await made('1');
      await claimed();
      await repo.settle(id, 'me', 'looking', { to: 'approved', nextAt: T0 + 5, tried: true, code: 'down' }, T0);
      expect(await repo.send(id)).toMatchObject({ state: 'approved', tries: 1, nextAt: T0 + 5, code: 'down' });
      expect(await claimed('me', T0 + 4)).toBeNull();
      await claimed('me', T0 + 5);
      await repo.startPut(id, 'me', figures, T0 + 5, T0 + MIN, T0 + 5 + 10 * MIN);
      await repo.settle(id, 'me', 'putting', { to: 'unsure', nextAt: T0 + 6, code: 'no-answer' }, T0 + 5);
      expect(await repo.send(id)).toMatchObject({ state: 'unsure', tries: 2, puts: 1, putAt: T0 + 5 });
      await claimed('me', T0 + 6);
      await repo.settle(id, 'me', 'looking', { to: 'needs-you', code: 'no-answer', unknown: true }, T0 + 6);
      expect(await repo.send(id)).toMatchObject({ state: 'needs-you', putAt: T0 + 5 });
      expect(await repo.leaveOut(id, 'x', 'usr', T0)).toBe(false);
      expect(await repo.lookAgain(id, 'usr', T0 + 7)).toBe(true);
      expect(await repo.send(id)).toMatchObject({ state: 'unsure', puts: 0, putAt: T0 + 5, nextAt: T0 + 7 });
    });

    it('a closed month and a change after the yes go back to a person', async () => {
      const id = await made('1');
      await claimed();
      await repo.settle(id, 'me', 'looking', { to: 'closed-month' }, T0);
      expect(await yes(id, null)).toBe('moved-on');
      expect(await yes(id, 'usr', { figures: { ...figures, day: '2026-04-02' } }, '2026-04-02')).toBe('done');
      expect(await repo.send(id)).toMatchObject({ state: 'approved', day: '2026-04-02', asDay: '2026-04-02' });
      await claimed();
      await repo.settle(id, 'me', 'looking', { to: 'prepared' }, T0, { ...figures, total: 6 });
      expect(await repo.send(id)).toMatchObject({ state: 'prepared', total: 6, approvedBy: null });
      const gone = await made('2');
      await claimed();
      await repo.settle(gone, 'me', 'looking', { to: 'left-out', code: 'gone' }, T0);
      expect(await repo.counts(channel.id)).toEqual({ prepared: 1, 'left-out': 1 });
    });

    it('a hold that asks for a person is not replaced, and ends only by one', async () => {
      const hold = async () => (await repo.channel(channel.id))!.hold;
      expect(await repo.hold(channel.id, 'sign-in', T0)).toBe(true);
      expect(await repo.hold(channel.id, 'sign-in', T0 + 1)).toBe(false);
      expect((await repo.channel(channel.id))!.holdSince).toBe(T0);
      expect(await repo.hold(channel.id, 'company', T0 + 1)).toBe(true);
      await repo.endPassingHold(channel.id, T0);
      expect(await hold()).toBeNull();
      await repo.hold(channel.id, 'restored', T0);
      expect(await repo.hold(channel.id, 'sign-in', T0)).toBe(false);
      expect(await repo.hold(channel.id, 'copied', T0)).toBe(false);
      await repo.endPassingHold(channel.id, T0);
      expect(await hold()).toBe('restored');
      expect(await repo.release(channel.id, 'copied', { instanceId: 'two', origin: null }, T0)).toBe(false);
      expect(await repo.release(channel.id, 'restored', { instanceId: 'two', origin: null }, T0 + 9)).toBe(true);
      expect(await repo.channel(channel.id)).toMatchObject({ hold: null, instanceId: 'two', origin: null, tickedAt: T0 + 9 });
    });

    it('keeps since when a place is in trouble, and tells once', async () => {
      await repo.trouble(channel.id, 'down', T0);
      await repo.trouble(channel.id, 'busy', T0 + 5);
      expect(await repo.channel(channel.id)).toMatchObject({ trouble: 'busy', troubleSince: T0, troubleToldAt: null });
      await repo.markChannelTold(channel.id, 'trouble', T0 + 6);
      await repo.markChannelTold(channel.id, 'hold', T0 + 6);
      expect(await repo.channel(channel.id)).toMatchObject({ troubleToldAt: T0 + 6, holdToldAt: T0 + 6 });
      // Another cause: still the same trouble since then, and told again only after a day.
      await repo.trouble(channel.id, 'down', T0 + 7);
      expect(await repo.channel(channel.id)).toMatchObject({ trouble: 'down', troubleSince: T0, troubleToldAt: T0 + 6 });
      await repo.trouble(channel.id, 'busy', T0 + 7 + 86_400_000);
      expect(await repo.channel(channel.id)).toMatchObject({ trouble: 'busy', troubleSince: T0, troubleToldAt: null });
      await repo.trouble(channel.id, null, T0 + 7);
      expect(await repo.channel(channel.id)).toMatchObject({ trouble: null, troubleSince: null });
      await repo.stampChannel(channel.id, { tickedAt: 1, sentAt: 2, lookedAt: 3, notBefore: 4 });
      expect(await repo.channel(channel.id)).toMatchObject({ tickedAt: 1, sentAt: 2, lookedAt: 3, notBefore: 4 });
    });

    it('keeps which document a hold is about, and lets go of it with the hold', async () => {
      await repo.stampChannel(channel.id, { awaySince: T0 });
      expect(await repo.hold(channel.id, 'sign-in', T0)).toBe(true);
      expect(await repo.channel(channel.id)).toMatchObject({ hold: 'sign-in', holdAbout: null, awaySince: null });
      expect(await repo.hold(channel.id, 'away', T0 + 1, 'INV-7')).toBe(true);
      expect(await repo.hold(channel.id, 'stopped', T0 + 2)).toBe(false);
      expect(await repo.channel(channel.id)).toMatchObject({ hold: 'away', holdAbout: 'INV-7' });
      await repo.release(channel.id, 'away', { instanceId: 'one', origin: null }, T0 + 3);
      expect(await repo.channel(channel.id)).toMatchObject({ hold: null, holdAbout: null, tickedAt: T0 + 3 });
    });

    it('a pause that ends says nothing of which server this is, nor of how long it stood still', async () => {
      const elsewhere = { instanceId: 'two', origin: null };
      const withAccount = await repo.openChannel({ ...PLACE, remoteKey: 'Company-B', accountId: 'acc' }, T0);
      for (const [id, ticked] of [[withAccount.id, T0 + 1], [channel.id, T0 + 9]] as const) {
        await repo.stampChannel(id, { tickedAt: T0 + 1 });
        await repo.hold(id, 'paused', T0 + 2);
        expect(await repo.release(id, 'paused', elsewhere, T0 + 9)).toBe(true);
        expect(await repo.channel(id)).toMatchObject({ hold: null, instanceId: 'one', origin: 'https://a.example', tickedAt: ticked });
        await repo.closeChannel(id, T0 + 10);
      }
      expect(await repo.openChannel({ ...PLACE, remoteKey: 'Company-B', accountId: 'acc' }, T0 + 11)).toMatchObject({ state: 'open', tickedAt: T0 + 1 });
      expect(await repo.openChannel(PLACE, T0 + 11)).toMatchObject({ state: 'open', tickedAt: null });
    });

    it('lets no create begin on a line that was held for a person or closed a moment ago', async () => {
      const id = await made('1');
      const start = () => repo.startPut(id, 'me', figures, T0, T0 + MIN, T0 + MIN);
      await claimed();
      await repo.hold(channel.id, 'paused', T0);
      expect(await start()).toBe(false);
      await repo.release(channel.id, 'paused', { instanceId: 'one', origin: null }, T0);
      await repo.closeChannel(channel.id, T0);
      expect(await start()).toBe(false);
      await repo.openChannel(PLACE, T0);
      await repo.hold(channel.id, 'sign-in', T0);
      expect(await start()).toBe(true);
    });

    it('marks every line of a store that was copied from another server', async () => {
      await repo.copiedHere(T0 + 1);
      expect(await repo.channel(channel.id)).toMatchObject({ instanceId: 'copied', hold: null, mark: channel.mark });
    });

    it('says which marks it has a document for, or has asked for without an answer', async () => {
      const marks = ['MARK0001', 'MARK0002', 'MARK0003', 'MARK0004'];
      const ids: string[] = [];
      for (const [at, mark] of marks.entries()) {
        ids.push(await made(String(at), { mark, ...(at === 3 ? { as: 'prepared' } : {}) }));
        if (at < 3) await claimed();
      }
      await repo.settle(ids[0]!, 'me', 'looking', { to: 'sent', how: 'found', remoteId: 'r', remoteVersion: null }, T0);
      expect(await repo.startPut(ids[1]!, 'me', figures, T0, T0 + MIN, T0 + MIN)).toBe(true);
      await repo.settle(ids[2]!, 'me', 'looking', { to: 'approved', nextAt: T0, tried: true, code: 'busy' }, T0);
      expect([...(await repo.askedFor(channel.id, [...marks, 'MARK9999']))].sort()).toEqual(['MARK0001', 'MARK0002']);
      expect(await repo.askedFor(channel.id, [])).toEqual(new Set());
      const elsewhere = await repo.openChannel({ ...PLACE, remoteKey: 'Company-B' }, T0);
      expect(await repo.askedFor(elsewhere.id, marks)).toEqual(new Set());
    });

    it('looks back at what was sent, and tells a new drift once', async () => {
      const ids: string[] = [];
      for (const source of ['1', '2', '3']) {
        ids.push(await made(source));
        await claimed();
        await repo.settle(ids.at(-1)!, 'me', 'looking', { to: 'sent', how: 'found', remoteId: `r${source}`, remoteVersion: null }, T0 + Number(source));
      }
      expect((await repo.neverLooked(channel.id, T0 + 2, T0 + 9, 9)).map((one) => one.id)).toEqual(ids.slice(1));
      expect(await repo.neverLooked(channel.id, T0, T0 + 1, 9)).toEqual([]);
      await repo.looked(ids[0]!, null, T0 + 10);
      await repo.looked(ids[1]!, 'changed', T0 + 20);
      expect((await repo.lookedBefore(channel.id, T0, T0 + 20, 9)).map((one) => one.id)).toEqual([ids[0]]);
      expect((await repo.untold(channel.id, T0, 9)).map((one) => one.id)).toEqual([ids[1]]);
      await repo.markTold([ids[1]!], T0 + 21);
      await repo.markTold([], T0);
      await repo.looked(ids[1]!, 'changed', T0 + 30);
      expect(await repo.untold(channel.id, T0, 9)).toEqual([]);
      expect(await repo.send(ids[1]!)).toMatchObject({ drift: 'changed', driftAt: T0 + 20, lookedAt: T0 + 30 });
      await repo.looked(ids[1]!, 'void', T0 + 40);
      expect(await repo.untold(channel.id, T0, 9)).toHaveLength(1);
      await repo.looked(ids[1]!, null, T0 + 50);
      expect(await repo.send(ids[1]!)).toMatchObject({ drift: null, driftAt: null, state: 'sent' });
    });

    it('what changed of a day that was left out is told once, and a day that only waits is not', async () => {
      await made('pos~2026-03-03~EUR', { kind: 'takings', as: 'prepared' });
      const id = await made('pos~2026-03-02~EUR#2?', { kind: 'takings', as: 'prepared' });
      expect((await repo.untold(channel.id, T0, 9)).map((one) => one.id)).toEqual([id]);
      await repo.markTold([id], T0);
      expect(await repo.untold(channel.id, T0, 9)).toEqual([]);
    });

    it('a create without an answer is told after its time', async () => {
      const id = await made('1');
      await claimed();
      await repo.startPut(id, 'me', figures, T0, T0 + MIN, T0 + 10 * MIN);
      await repo.settle(id, 'me', 'putting', { to: 'unsure', nextAt: T0, code: 'no-answer' }, T0);
      expect(await repo.untold(channel.id, T0, 9)).toEqual([]);
      expect(await repo.untold(channel.id, T0 + 1, 9)).toHaveLength(1);
      expect(await repo.send('ous_none')).toBeNull();
      expect(await repo.bySource(channel.id, 'invoice', 'none')).toBeNull();
      expect(await repo.channel('och_none')).toBeNull();
    });
  });
}
