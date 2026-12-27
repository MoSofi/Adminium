// SPDX-License-Identifier: MIT
/** What an owner says about one company's books (wave 0281), on every available dialect. */
import { beforeEach, describe, expect, it } from 'vitest';

import { booksRepo, outsideSendsRepo } from '../src/index.js';
import { TEST_DIALECTS, migrateOnly, useMetaDb } from './helpers/db.js';

const T0 = 1_750_000_000_000;

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`booksRepo [${dialect.name}]`, () => {
    const meta = useMetaDb(dialect, migrateOnly);
    let id: string;
    let other: string;
    beforeEach(async () => {
      const open = async (remoteKey: string) =>
        (await outsideSendsRepo(meta()).openChannel({ kind: 'books', remoteKey, remoteName: remoteKey, manifestId: null, accountId: null, mark: 'ABCD', instanceId: 'one', origin: null, startDay: '2026-01-01', createdBy: null }, T0)).id;
      id = await open('A');
      other = await open('B');
    });

    it('keeps one match a line, for one company', async () => {
      const store = booksRepo(meta());
      await store.setMatch(id, { line: 'sales.1900', account: '4400', taxCode: 'USt19' }, 'usr', T0);
      await store.setMatch(id, { line: 'cash', account: '1000', taxCode: null }, 'usr', T0);
      await store.setMatch(id, { line: 'sales.1900', account: '4401', taxCode: 'USt7', rateBp: 700 }, 'usr', T0 + 1);
      expect(await store.matches(id)).toEqual([{ line: 'cash', account: '1000', taxCode: null, rateBp: null, setAt: T0 }, { line: 'sales.1900', account: '4401', taxCode: 'USt7', rateBp: 700, setAt: T0 + 1 }]);
      // Said again as it was, it is as old as before: what went in the meantime went there.
      await store.setMatch(id, { line: 'cash', account: '1000', taxCode: null }, 'usr', T0 + 5);
      expect((await store.matches(id))[0]!.setAt).toBe(T0);
      expect(await store.matches(other)).toEqual([]);
      await store.dropMatch(id, 'cash');
      expect(await store.matches(id)).toHaveLength(1);
    });

    it('notes an order for a day once, and gives a day its own', async () => {
      const store = booksRepo(meta());
      await store.note(id, 'till.1', '2026-03-02', [{ entry: 'tickets', rowKey: '7' }, { entry: 'tickets', rowKey: '8' }], T0);
      await store.note(id, 'till.1', '2026-03-02', [{ entry: 'tickets', rowKey: '7' }], T0 + 1);
      await store.note(id, 'till.1', '2026-03-03', [{ entry: 'tickets', rowKey: '7' }], T0);
      expect((await store.notesOn(id, 'till.1', '2026-03-02')).map((one) => one.rowKey).sort()).toEqual(['7', '8']);
      expect(await store.notesOn(other, 'till.1', '2026-03-02')).toEqual([]);
    });

    it('keeps a switch with who turned it, also when two turn it at once', async () => {
      const store = booksRepo(meta());
      expect(await store.rules(id)).toEqual([]);
      await Promise.all(['self', 'first'].map((gear) => store.setRule(id, { rule: 'invoice', gear: gear as 'self', sinceDay: '2026-02-01' }, 'usr', T0)));
      expect(await store.rules(id)).toHaveLength(1);
      await store.setRule(id, { rule: 'invoice', gear: 'off', sinceDay: '2026-03-01' }, 'usr2', T0 + 1);
      expect(await store.rules(id)).toEqual([{ rule: 'invoice', gear: 'off', sinceDay: '2026-03-01', setBy: 'usr2', setAt: T0 + 1, doneTo: null }]);
    });

    it('keeps to which day a switch is done, which only ever goes on, until it begins anew', async () => {
      const store = booksRepo(meta());
      const done = async (of = id) => (await store.rules(of)).map((one) => [one.rule, one.doneTo]);
      for (const rule of ['days:a', 'days:b']) await store.setRule(id, { rule, gear: 'self', sinceDay: '2026-02-01' }, 'usr', T0);
      await store.setRule(other, { rule: 'days:a', gear: 'self', sinceDay: '2026-02-01' }, 'usr', T0);
      await store.doneTo(id, 'days:a', '2026-02-09');
      await store.doneTo(id, 'days:a', '2026-02-03');
      await store.doneTo(id, 'days:b', '2026-02-04');
      await store.setRule(id, { rule: 'days:a', gear: 'first', sinceDay: '2026-02-01' }, 'usr', T0 + 1);
      expect([await done(), await done(other)]).toEqual([[['days:a', '2026-02-09'], ['days:b', '2026-02-04']], [['days:a', null]]]);
      await store.doneTo(id, 'days:a', null);
      expect(await done()).toEqual([['days:a', null], ['days:b', '2026-02-04']]);
      for (const place of ['a', 'b']) await store.note(id, place, '2026-02-03', [{ entry: 'tickets', rowKey: '7' }], T0);
      await store.forgetNotes(id, 'a');
      expect([(await store.notesOn(id, 'a', '2026-02-03')).length, (await store.notesOn(id, 'b', '2026-02-03')).length]).toEqual([0, 1]);
      await store.beginAnew(id);
      expect([await done(), await store.notesOn(id, 'b', '2026-02-03')]).toEqual([[['days:a', null], ['days:b', null]], []]);
    });

    it('keeps who called an order a real sale, and when: the first one', async () => {
      const store = booksRepo(meta());
      const order = { place: 'till.1', entry: 'tickets', rowKey: '7' };
      await store.sayReal(id, order, { id: 'usr', name: 'Anna Berg' }, T0);
      await store.sayReal(id, order, { id: 'usr2', name: 'Ben' }, T0 + 1);
      expect(await store.realSales(id, 'till.1')).toEqual([{ id: expect.any(String) as string, entry: 'tickets', rowKey: '7', setBy: 'usr', setName: 'Anna Berg', setAt: T0 }]);
      expect([await store.realSales(id, 'till.2'), await store.realSales(other, 'till.1')]).toEqual([[], []]);
    });

    it('keeps a line that was seen to once, however many say so, with who, when and a note, and takes it back', async () => {
      const store = booksRepo(meta());
      const line = { place: 'till.1', scope: 'month' as const, why: 'corrections-off', connectionId: 'con_1', tableName: 'tickets', rowKey: '7', owner: 'till.1~t~7', label: 'T-7', currency: 'EUR', figures: { 'sales.1900': [1000, 190] as [number, number], 'm.cash': 1190 }, parts: [{ row: 'order', key: '7', aspect: 'sale', figures: { 'sales.1900': [1000, 190] as [number, number] } }], seen: 'a'.repeat(64) };
      const other2 = { ...line, rowKey: '8', owner: null, parts: null, seen: 'b'.repeat(64) };
      const said = { by: { id: 'usr', name: 'Anna Berg' }, note: 'Entered by hand' };
      await Promise.all([1, 2].map((n) => store.see(id, [{ ...line, nth: 1 }, { ...other2, nth: 1 }], { ...said, note: n === 1 ? said.note : null }, T0)));
      expect(await store.seen(id)).toHaveLength(2);
      expect((await store.seen(id, 'till.1')).find((one) => one.rowKey === '7')).toMatchObject({ ...line, nth: 1, setBy: 'usr', setName: 'Anna Berg', setAt: T0 });
      expect([await store.see(id, [{ ...line, nth: 2 }], said, T0 + 1), await store.see(id, [{ ...line, nth: 2 }], said, T0 + 2)]).toEqual([1, 0]);
      expect([await store.seen(id, 'till.2'), await store.seen(other)]).toEqual([[], []]);

      await store.sayReal(id, { place: 'till.1', entry: 'tickets', rowKey: '9' }, said.by, T0);
      const ids = [...(await store.seen(id)).filter((one) => one.rowKey === '7'), ...(await store.realSales(id, 'till.1'))].map((one) => one.id);
      expect(await store.takeBack(other, ids)).toEqual([]);
      expect((await store.takeBack(id, ids)).map((one) => [one.rowKey, one.as])).toEqual([['7', 'seen'], ['7', 'seen'], ['9', 'real']]);
      expect([(await store.seen(id)).map((one) => one.rowKey), await store.realSales(id, 'till.1'), await store.takeBack(id, ids)]).toEqual([['8'], [], []]);
    });

    it('keeps an answer with the name and the moment, and what was asked without one', async () => {
      const store = booksRepo(meta());
      await store.markAsked(id, 'one-rate', '2000', T0);
      expect(await store.answers(id)).toEqual([{ question: 'one-rate', answer: null, about: null, setBy: null, setName: null, setAt: null, toldAbout: '2000', toldAt: T0 }]);
      await store.setAnswer(id, { question: 'one-rate', answer: 'yes', about: '2000' }, { id: 'usr', name: 'Anna Berg' }, T0 + 1);
      await store.markAsked(id, 'one-rate', '700,2000', T0 + 2);
      expect(await store.answers(id)).toEqual([{ question: 'one-rate', answer: 'yes', about: '2000', setBy: 'usr', setName: 'Anna Berg', setAt: T0 + 1, toldAbout: '700,2000', toldAt: T0 + 2 }]);
      await store.setAnswer(other, { question: 'one-rate', answer: 'no', about: null }, { id: 'usr', name: 'x'.repeat(300) }, T0);
      expect((await store.answers(other))[0]!.setName).toHaveLength(200);
    });
  });
}
