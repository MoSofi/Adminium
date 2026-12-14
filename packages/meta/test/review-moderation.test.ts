// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What Adminium keeps beside a reviews add-on's reviews: why each waits
 * (codes only, one line per review, written again by a later take), and a
 * record of each deleted one that refuses a second, at the full width of a
 * review's name, on every engine.
 */
import { describe, expect, it } from 'vitest';

import { connectionsRepo, REVIEW_APP_WIDTH, REVIEW_SUBJECT_KEY_WIDTH, REVIEW_SUBJECT_TABLE_WIDTH, reviewModerationRepo, usersRepo, type DsnCrypto } from '../src/index.js';
import { TEST_DIALECTS, migrateOnly, useMetaDb } from './helpers/db.js';

const crypto: DsnCrypto = { encrypt: (plain) => `enc:test:${plain}`, decrypt: (token) => token.slice('enc:test:'.length) };

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`what is kept beside reviews [${dialect.name}]`, () => {
    const meta = useMetaDb(dialect, migrateOnly);
    const named = async () => {
      const connectionId = (await connectionsRepo(meta(), crypto).create({ name: 'shop', engine: 'postgres', introspectDsn: 'postgres://ro:s@db/shop' })).id;
      return { connectionId, app: 'a'.repeat(REVIEW_APP_WIDTH), subjectTable: 't'.repeat(REVIEW_SUBJECT_TABLE_WIDTH), subjectKey: 'k'.repeat(REVIEW_SUBJECT_KEY_WIDTH) };
    };

    it('keeps one hold per review, the codes in their order, written again by a later take', async () => {
      const name = await named();
      const repo = reviewModerationRepo(meta());
      expect(await repo.holdOf(name)).toBeNull();
      await repo.keepHold({ ...name, reasons: ['phone', 'shouting'], private: null, mode: 'hold', held: true }, 1_000);
      expect(await repo.holdOf(name)).toEqual({ ...name, reasons: ['phone', 'shouting'], private: null, mode: 'hold', held: true, createdAt: 1_000 });
      await repo.keepHold({ ...name, reasons: [], private: 'site-off', mode: 'open', held: false }, 2_000);
      expect(await repo.holdOf(name)).toEqual({ ...name, reasons: [], private: 'site-off', mode: 'open', held: false, createdAt: 2_000 });
      expect(await repo.holdsOf(name.connectionId, name.app, [{ subjectTable: name.subjectTable, subjectKey: name.subjectKey }, { subjectTable: 'x', subjectKey: '1' }])).toHaveLength(1);
      await repo.dropHold(name);
      expect(await repo.holdOf(name)).toBeNull();
    });

    it('keeps a deleted review once, and says so for good', async () => {
      const name = await named();
      const user = await usersRepo(meta()).create({ email: 'admin@example.com', name: 'Admin', passwordHash: 'x' });
      const repo = reviewModerationRepo(meta());
      expect(await repo.wasDeleted(name)).toBe(false);
      expect(await repo.keepDeletion({ ...name, reason: 'looks-fake', stars: 1, deletedBy: user.id })).toBe(true);
      expect(await repo.keepDeletion({ ...name, reason: 'abusive', stars: 1, deletedBy: null })).toBe(false);
      expect(await repo.wasDeleted(name)).toBe(true);
      expect(await repo.countDeletions(name.connectionId)).toBe(1);
      expect(await repo.forgetConnection(name.connectionId)).toBeGreaterThanOrEqual(1);
      expect(await repo.wasDeleted(name)).toBe(false);
    });

    it('refuses a name longer than its columns', async () => {
      const name = await named();
      await expect(reviewModerationRepo(meta()).keepHold({ ...name, subjectKey: 'k'.repeat(REVIEW_SUBJECT_KEY_WIDTH + 1), reasons: [], private: null, mode: 'check', held: false })).rejects.toThrow('longer than its columns');
    });
  });
}
