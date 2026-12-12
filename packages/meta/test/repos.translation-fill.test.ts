// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What a fill of a language by a model keeps in the store, on every dialect:
 * its run row (made, read, listed, changed only by its head job and in the
 * statuses a step allows, its holds set and its spend counted), its undo
 * (which leaves an approved draft and a person's correction), and the
 * per-language switch that shows customers the drafts nobody approved.
 */
import { describe, expect, it } from 'vitest';

import { localesRepo, readI18nVersion, translationRunsRepo, translationsRepo } from '../src/index.js';
import { TEST_DIALECTS, migrateOnly, useMetaDb } from './helpers/db.js';

const T0 = 1_750_000_000_000;
const SHOP = 'app:shop';

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`a fill run in the store [${dialect.name}]`, () => {
    const meta = useMetaDb(dialect, migrateOnly);

    it('is made, read back whole and listed for its language, the newest first', async () => {
      const runs = translationRunsRepo(meta());
      const detail = { v: 1, queue: [{ part: 'customer', key: 'cart.total', tries: 0 }], terms: { keep: ['Marrow Lane'], map: [] } };
      const first = await runs.create({ scope: SHOP, install: '', locale: 'pl_PL', connectionId: 'database', model: 'claude-test', capTokens: 120_000, startedBy: null, detail }, T0);
      const second = await runs.create({ scope: SHOP, install: '', locale: 'pl_PL', connectionId: null, model: null, capTokens: 5_000_000_000, startedBy: null, detail: {} }, T0 + 1);
      await runs.create({ scope: SHOP, install: 'shop~quay', locale: 'pl_PL', connectionId: null, model: null, capTokens: 1, startedBy: null, detail: {} }, T0 + 2);
      expect(first).toMatchObject({ status: 'queued', capTokens: 120_000, reservedTokens: 0, spentIn: 0, spentOut: 0, jobId: null, finishedAt: null, detail });
      expect(first.id.startsWith('trr_')).toBe(true);
      expect((await runs.get(second.id))?.capTokens).toBe(5_000_000_000);
      expect((await runs.list({ scope: SHOP, install: '', locale: 'pl_PL' })).map((run) => run.id)).toEqual([second.id, first.id]);
      expect((await runs.listByStatus(['queued'])).length).toBe(3);
    });

    it('is changed by its head job only, and only in the statuses a step allows', async () => {
      const runs = translationRunsRepo(meta());
      const run = await runs.create({ scope: SHOP, install: '', locale: 'pl_PL', connectionId: null, model: null, capTokens: 1000, startedBy: null, detail: {} }, T0);
      expect(await runs.update(run.id, { status: 'running', jobId: 'job_a' }, { statuses: ['queued'] }, T0 + 1)).toBe(true);
      expect(await runs.update(run.id, { status: 'running' }, { statuses: ['queued'] })).toBe(false);
      expect(await runs.update(run.id, { detail: { step: 2 } }, { jobId: 'job_b' })).toBe(false);
      expect(await runs.update(run.id, { detail: { step: 2 }, failedKeys: [{ part: 'customer', key: 'x' }] }, { jobId: 'job_a' })).toBe(true);
      expect(await runs.get(run.id)).toMatchObject({ status: 'running', jobId: 'job_a', detail: { step: 2 }, failedKeys: [{ part: 'customer', key: 'x' }], updatedAt: expect.any(Number) as number });
    });

    it('holds tokens for the call in flight and counts what it spent', async () => {
      const runs = translationRunsRepo(meta());
      const run = await runs.create({ scope: SHOP, install: '', locale: 'pl_PL', connectionId: null, model: null, capTokens: 1000, startedBy: null, detail: {} }, T0);
      await runs.update(run.id, { status: 'running', jobId: 'job_a' });
      expect(await runs.reserve(run.id, 900.2, 'job_b')).toBe(false);
      expect(await runs.reserve(run.id, 900.2, 'job_a')).toBe(true);
      expect((await runs.get(run.id))?.reservedTokens).toBe(901);
      await runs.settle(run.id, { input: 300, output: 120.5 });
      await runs.settle(run.id, { input: 10, output: 5 });
      expect(await runs.get(run.id)).toMatchObject({ reservedTokens: 0, spentIn: 310, spentOut: 126 });
    });
  });

  describe.skipIf(!dialect.available)(`undoing a fill run [${dialect.name}]`, () => {
    const meta = useMetaDb(dialect, migrateOnly);

    it('removes its drafts, keeps an approved one and a person\'s correction, and says how many approved stayed', async () => {
      const repo = translationsRepo(meta());
      const word = (key: string, value: string, extra: Record<string, unknown> = {}) => ({ scope: SHOP, locale: 'pl_PL', namespace: 'customer', key, value, ...extra });
      await repo.insertMissing([word('a', 'A', { origin: 'ai', runId: 'trr_1' }), word('b', 'B', { origin: 'ai', runId: 'trr_1' }), word('c', 'C', { origin: 'ai', runId: 'trr_1' }), word('d', 'D', { origin: 'ai', runId: 'trr_2' })], { at: T0 });
      await repo.approve([word('b', '')], { approvedBy: null, at: T0 + 1 });
      await repo.upsert(word('c', 'C, corrected'), { at: T0 + 2 });
      expect(await repo.undoRun('trr_1', { at: T0 + 3 })).toEqual({ removed: 1, approvedKept: 1 });
      expect(await repo.get(word('a', ''))).toBeNull();
      expect((await repo.get(word('b', '')))?.value).toBe('B');
      expect((await repo.get(word('c', '')))?.value).toBe('C, corrected');
      expect((await repo.get(word('d', '')))?.value).toBe('D');
      expect(await repo.undoRun('trr_1')).toEqual({ removed: 0, approvedKept: 1 });
    });
  });

  describe.skipIf(!dialect.available)(`AI drafts shown to customers [${dialect.name}]`, () => {
    const meta = useMetaDb(dialect, migrateOnly);

    it('is off, is switched for a built-in language without a row, and moves the words version', async () => {
      const locales = localesRepo(meta());
      expect(await locales.get('de_DE')).toBeNull();
      const before = await readI18nVersion(meta().db);
      expect(await locales.setAiDrafts('de_DE', true, { builtin: true, at: T0 })).toBe(true);
      expect(await locales.get('de_DE')).toMatchObject({ aiDrafts: true, enabled: true, sortOrder: 0, isBuiltin: true });
      expect(await readI18nVersion(meta().db)).toBeGreaterThan(before);
      expect(await locales.setAiDrafts('de_DE', false, { builtin: true })).toBe(true);
      expect((await locales.get('de_DE'))?.aiDrafts).toBe(false);
    });

    it('needs a custom language to exist', async () => {
      const locales = localesRepo(meta());
      expect(await locales.setAiDrafts('pl_PL', true, { builtin: false })).toBe(false);
      await locales.upsertCustom('pl_PL', { english: 'Polish', native: 'Polski', dir: 'ltr', fontHint: 'latin', intlTag: 'pl-PL', pluralCategories: ['one', 'few', 'many', 'other'] });
      expect((await locales.get('pl_PL'))?.aiDrafts).toBe(false);
      expect(await locales.setAiDrafts('pl_PL', true, { builtin: false })).toBe(true);
      expect((await locales.get('pl_PL'))?.aiDrafts).toBe(true);
    });
  });
}
