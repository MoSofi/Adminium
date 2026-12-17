// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A quiz's key and each attempt's copy (plan 92, LA4), on every engine: one
 * key per form, written over; one copy per attempt, never a second; a form
 * with a copy is a form with attempts; answers and grades saved over; names
 * at their full width, and none longer.
 */
import { describe, expect, it } from 'vitest';

import { connectionsRepo, QUIZ_ADD_ON_WIDTH, QUIZ_APP_WIDTH, QUIZ_ATTEMPT_KEY_WIDTH, QUIZ_ATTEMPT_TABLE_WIDTH, QUIZ_FORM_KEY_WIDTH, quizStoreRepo, usersRepo, type DsnCrypto } from '../src/index.js';
import { TEST_DIALECTS, migrateOnly, useMetaDb } from './helpers/db.js';

const crypto: DsnCrypto = { encrypt: (plain) => `enc:test:${plain}`, decrypt: (token) => token.slice('enc:test:'.length) };
const BIG_KEY = JSON.stringify({ v: 1, questions: Object.fromEntries(Array.from({ length: 60 }, (_, index) => [`q${index}`, { kind: 'short', points: 1, accepted: Array.from({ length: 20 }, () => 'w'.repeat(200)) }])) });

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`a quiz's keys and copies [${dialect.name}]`, () => {
    const meta = useMetaDb(dialect, migrateOnly);
    const connection = async () => (await connectionsRepo(meta(), crypto).create({ name: 'school', engine: 'postgres', introspectDsn: 'postgres://ro:s@db/school' })).id;

    it('keeps one key per form, written over, the largest a key can be', async () => {
      const connectionId = await connection();
      const user = await usersRepo(meta()).create({ email: 'teacher@example.com', name: 'Teacher', passwordHash: 'x' });
      const repo = quizStoreRepo(meta());
      const form = { connectionId, addOn: 'f'.repeat(QUIZ_ADD_ON_WIDTH), formKey: '9'.repeat(QUIZ_FORM_KEY_WIDTH) };
      expect(await repo.keyOf(form)).toBeNull();
      await repo.writeKey({ ...form, key: '{"v":1}', hash: 'a'.repeat(64), sample: true, updatedBy: null }, 1_000);
      expect(await repo.keyOf(form)).toEqual({ ...form, key: '{"v":1}', hash: 'a'.repeat(64), sample: true, updatedBy: null, updatedAt: 1_000 });
      await repo.writeKey({ ...form, key: BIG_KEY, hash: 'b'.repeat(64), sample: false, updatedBy: user.id }, 2_000);
      expect(await repo.keyOf(form)).toEqual({ ...form, key: BIG_KEY, hash: 'b'.repeat(64), sample: false, updatedBy: user.id, updatedAt: 2_000 });
      expect(await repo.keyOf({ ...form, formKey: '1' })).toBeNull();
    });

    it('keeps one copy per attempt, and knows the forms with attempts', async () => {
      const connectionId = await connection();
      const repo = quizStoreRepo(meta());
      const attempt = { connectionId, app: 'a'.repeat(QUIZ_APP_WIDTH), attemptTable: 't'.repeat(QUIZ_ATTEMPT_TABLE_WIDTH), attemptKey: 'k'.repeat(QUIZ_ATTEMPT_KEY_WIDTH) };
      expect(await repo.attempted(connectionId, 'forms', ['1', '2'])).toEqual([]);
      expect(await repo.keepDraw({ ...attempt, addOn: 'forms', formKey: '1', copy: BIG_KEY, copyHash: 'c'.repeat(64) }, 5_000)).toBe(true);
      expect(await repo.keepDraw({ ...attempt, addOn: 'forms', formKey: '1', copy: '{}', copyHash: 'd'.repeat(64) })).toBe(false);
      expect(await repo.keepDraw({ ...attempt, attemptKey: '2', addOn: 'forms', formKey: '1', copy: '{}', copyHash: 'd'.repeat(64) })).toBe(true);
      expect(await repo.attempted(connectionId, 'forms', ['1', '2', '1'])).toEqual(['1']);
      expect(await repo.attempted(connectionId, 'other', ['1'])).toEqual([]);
      expect(await repo.countDraws({ connectionId, addOn: 'forms', formKey: '1' })).toBe(2);
      expect(await repo.drawOf(attempt)).toEqual({ ...attempt, addOn: 'forms', formKey: '1', copy: BIG_KEY, copyHash: 'c'.repeat(64), answers: null, savedAt: null, graded: null, createdAt: 5_000 });
      await repo.saveAnswers(attempt, '{"q1":"went"}', 6_000);
      await repo.grade(attempt, '{"q2":3}');
      expect(await repo.drawOf(attempt)).toMatchObject({ answers: '{"q1":"went"}', savedAt: 6_000, graded: '{"q2":3}', copyHash: 'c'.repeat(64) });
      expect(await repo.drawOf({ ...attempt, attemptKey: '3' })).toBeNull();
    });

    it('refuses a name longer than its columns', async () => {
      const connectionId = await connection();
      const repo = quizStoreRepo(meta());
      await expect(repo.writeKey({ connectionId, addOn: 'forms', formKey: '9'.repeat(QUIZ_FORM_KEY_WIDTH + 1), key: '{}', hash: 'a'.repeat(64), sample: false, updatedBy: null })).rejects.toThrow('longer than its columns');
      await expect(repo.keepDraw({ connectionId, app: 'school', attemptTable: 'attempts', attemptKey: 'k'.repeat(QUIZ_ATTEMPT_KEY_WIDTH + 1), addOn: 'forms', formKey: '1', copy: '{}', copyHash: 'a'.repeat(64) })).rejects.toThrow('longer than its columns');
    });
  });
}
