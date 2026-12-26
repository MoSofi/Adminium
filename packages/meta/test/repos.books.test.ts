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
      expect(await store.matches(id)).toEqual([{ line: 'cash', account: '1000', taxCode: null, rateBp: null }, { line: 'sales.1900', account: '4401', taxCode: 'USt7', rateBp: 700 }]);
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
      expect(await store.rules(id)).toEqual([{ rule: 'invoice', gear: 'off', sinceDay: '2026-03-01', setBy: 'usr2', setAt: T0 + 1 }]);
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
