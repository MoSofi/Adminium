// SPDX-License-Identifier: MIT
/**
 * A name searched as it was typed: `_`, `%`, `!` and a backslash are letters
 * of the name on every engine the meta store runs on.
 */
import { describe, expect, it } from 'vitest';

import { emailTemplatesRepo, filesRepo, usersRepo } from '../src/index.js';
import { TEST_DIALECTS, migrateOnly, useMetaDb } from './helpers/db.js';

const NOW = 1_800_000_000_000;
/** What is typed, and the one name of these that holds it. */
const NAMES = ['in_house', 'inXhouse', '100% wool', '100 wool', 'back\\slash', 'wow! now', 'wow now'];
const TYPED: [string, string][] = [
  ['in_h', 'in_house'],
  ['0% w', '100% wool'],
  ['k\\s', 'back\\slash'],
  ['w! n', 'wow! now'],
];

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`a search takes its text as typed [${dialect.name}]`, () => {
    const db = useMetaDb(dialect, migrateOnly);

    it('people', async () => {
      const users = usersRepo(db());
      for (const [i, name] of NAMES.entries()) await users.create({ email: `p_${String(i)}@example.test`, name, passwordHash: 'hash', status: 'active' }, NOW + i);
      for (const [q, found] of TYPED) {
        expect((await users.list({ q })).map((row) => row.name), q).toEqual([found]);
        expect((await users.named({ statuses: ['active'], q, limit: 10 })).map((row) => row.name), q).toEqual([found]);
      }
      expect((await users.list({ q: 'p_3@' })).map((row) => row.name)).toEqual(['100 wool']);
    });

    it('files', async () => {
      const files = filesRepo(db());
      for (const filename of NAMES) await files.create({ filename, mime: 'image/png', sizeBytes: 1, sha256: 'a'.repeat(64), kind: 'upload' }, NOW);
      for (const [q, found] of TYPED) expect((await files.search({ q })).rows.map((row) => row.filename), q).toEqual([found]);
    });

    it('e-mail templates, and the keys a new one must keep clear of', async () => {
      const repo = emailTemplatesRepo(db());
      for (const [i, name] of NAMES.entries()) await repo.create({ kind: 'campaign', key: `news_${String(i)}`, locale: 'en_US', name, subject: 'Hello', blocks: [] }, NOW + i);
      for (const [q, found] of TYPED) expect((await repo.list({ q })).map((row) => row.name), q).toEqual([found]);
      await repo.create({ kind: 'campaign', key: 'news_1-2', locale: 'en_US', name: 'Second', subject: 'Hello', blocks: [] }, NOW);
      expect((await repo.keysLike('news_1')).sort()).toEqual(['news_1', 'news_1-2']);
    });
  });
}
