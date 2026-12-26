// SPDX-License-Identifier: MIT
/**
 * What somebody types in a search box is text, on every engine: `_` and `%`
 * find themselves, and so do `\` and `!`. SQLite's LIKE knows no escape
 * character unless the query names one, and MySQL reads `escape '\'` as a
 * string with no end, so a search escaped with a backslash found nothing on
 * the one and failed on the other.
 */
import { describe, expect, it } from 'vitest';

import { applyMigrations, emailTemplatesRepo, filesRepo, usersRepo } from '../src/index.js';
import { TEST_DIALECTS, useMetaDb } from './helpers/db.js';

const TYPED = ['order_1', '50%', 'a\\b', 'wow!'] as const;
/** For each: a text a pattern's wildcard, or a mark read as itself, would take for it. */
const LOOKS_ALIKE = ['orderx1', '50 and more', 'a\\\\bc ab', 'wow'] as const;

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`a typed search finds what was typed [${dialect.name}]`, () => {
    const db = useMetaDb(dialect, (meta) => applyMigrations(meta.db, { dialect: meta.dialect }));

    it('among files, by name', async () => {
      const files = filesRepo(db());
      for (const name of [...TYPED, ...LOOKS_ALIKE]) await files.create({ filename: `${name}.pdf`, mime: 'application/pdf', sizeBytes: 1, sha256: 'a'.repeat(64), kind: 'upload' });
      for (const typed of TYPED) expect((await files.search({ q: typed, limit: 50 })).rows.map((file) => file.filename), typed).toEqual([`${typed}.pdf`]);
    });

    it('among people, by name and address', async () => {
      const users = usersRepo(db());
      for (const [at, name] of [...TYPED, ...LOOKS_ALIKE].entries()) await users.create({ email: `p${String(at)}@adminium.test`, name });
      await users.create({ email: 'ann_lee@adminium.test', name: 'Ann' });
      await users.create({ email: 'annxlee@adminium.test', name: 'Anna' });
      for (const typed of TYPED) {
        expect((await users.list({ q: typed })).map((user) => user.name), typed).toEqual([typed]);
        expect((await users.named({ statuses: ['active', 'invited', 'suspended'], q: typed, limit: 50 })).map((user) => user.name), typed).toEqual([typed]);
      }
      expect((await users.list({ q: 'ann_' })).map((user) => user.name)).toEqual(['Ann']);
    });

    it('among e-mail templates, and among the keys a new one would collide with', async () => {
      const templates = emailTemplatesRepo(db());
      const make = (key: string, name: string) => templates.create({ kind: 'template', key, locale: 'en_US', name, subject: 'x', blocks: [] });
      for (const [at, name] of [...TYPED, ...LOOKS_ALIKE].entries()) await make(`t${String(at)}`, name);
      for (const typed of TYPED) expect((await templates.list({ q: typed })).map((row) => row.name), typed).toEqual([typed]);
      for (const key of ['order_ready', 'order_ready-2', 'orderxready-3']) await make(key, key);
      expect((await templates.keysLike('order_ready')).sort()).toEqual(['order_ready', 'order_ready-2']);
      expect((await templates.list({ q: 'order_ready' })).map((row) => row.key).sort()).toEqual(['order_ready', 'order_ready-2']);
    });
  });
}
