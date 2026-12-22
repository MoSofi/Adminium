// SPDX-License-Identifier: MIT
/**
 * Wave 0239 (`video_assets`, `video_providers`) and its repo, on every
 * available dialect: a film is kept with the record it was uploaded for and
 * moves with what the service says; a service's signing key is kept once,
 * and a second first use is told so; a dropped key makes room for a new one;
 * the last usage state is kept.
 */
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { ALL_MIGRATIONS, applyMigrations, isId, videoRepo } from '../src/index.js';
import { TEST_DIALECTS, type TestDb } from './helpers/db.js';

const T0 = 1_750_000_000_000;
const CONN = 'con_01JZ0000000000000000000000';

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`0239_video_assets [${dialect.name}]`, () => {
    let t: TestDb;
    beforeEach(async () => {
      t = await dialect.make();
      await applyMigrations(t.meta.db, { dialect: t.meta.dialect, migrations: ALL_MIGRATIONS });
    });
    afterEach(async () => {
      await t.destroy();
    });

    it('keeps a film with its record, and moves it as the service says', async () => {
      const videos = videoRepo(t.meta);
      const id = videos.newId();
      expect(isId(id, 'vid')).toBe(true);
      const made = await videos.create({ id, provider: 'adminium-video', assetId: 'ast_1', connectionId: CONN, entityTable: 'public.lessons', entityId: '7', column: 'film', title: 'Lesson 1', createdBy: null, at: T0 });
      expect(made).toMatchObject({ id, state: 'waiting', playbackId: null, durationMs: null, column: 'film', entityId: '7', createdAt: T0 });
      expect((await videos.findByAsset('adminium-video', 'ast_1'))?.id).toBe(id);
      expect(await videos.findByAsset('mux', 'ast_1')).toBeNull();

      await videos.setState(id, { state: 'ready', playbackId: 'pb_1', durationMs: 90_500.4 }, T0 + 1);
      expect(await videos.findById(id)).toMatchObject({ state: 'ready', playbackId: 'pb_1', durationMs: 90_500, updatedAt: T0 + 1 });
      await videos.setState(id, { state: 'errored', error: 'x'.repeat(400) }, T0 + 2);
      expect((await videos.findById(id))?.error).toHaveLength(320);

      // The same service id twice is refused: one row per film.
      await expect(videos.create({ provider: 'adminium-video', assetId: 'ast_1', connectionId: CONN, entityTable: 'public.lessons', entityId: '8', column: 'film' })).rejects.toThrow();
      await videos.create({ provider: 'adminium-video', assetId: 'ast_2', connectionId: CONN, entityTable: 'public.lessons', entityId: '7', column: 'film', at: T0 + 5 });
      expect((await videos.listByRecord(CONN, 'public.lessons', '7')).map((one) => one.assetId)).toEqual(['ast_2', 'ast_1']);
    });

    it('lists a service’s films in pages, and keeps since when one is in no row', async () => {
      const videos = videoRepo(t.meta);
      const make = (assetId: string, provider: string, at: number) => videos.create({ provider, assetId, connectionId: CONN, entityTable: 'lessons', entityId: '7', column: 'film', at });
      const [a, b, gone] = [await make('ast_a', 'adminium-video', T0), await make('ast_b', 'adminium-video', T0 + 1), await make('ast_c', 'adminium-video', T0)];
      await make('ast_d', 'mux', T0);
      await make('ast_e', 'adminium-video', T0 + 50);
      await videos.setState(gone.id, { state: 'deleted' });
      const first = await videos.listKept('adminium-video', T0 + 50, { limit: 1 });
      const rest = await videos.listKept('adminium-video', T0 + 50, { afterId: first[0]!.id, limit: 5 });
      expect([...first, ...rest].map((one) => one.id)).toEqual([a.id, b.id].sort());
      expect(a.unusedSince).toBeNull();
      await videos.setUnusedSince(a.id, T0 + 9);
      expect((await videos.findById(a.id))?.unusedSince).toBe(T0 + 9);
      await videos.setUnusedSince(a.id, null);
      expect((await videos.findById(a.id))?.unusedSince).toBeNull();
    });

    it('keeps one signing key, and makes room for a new one when it is dropped', async () => {
      const videos = videoRepo(t.meta);
      expect(await videos.provider('adminium-video')).toBeNull();
      expect(await videos.keepSigningKey('adminium-video', 'key_a', 'sealed-a', T0)).toBe(true);
      expect(await videos.keepSigningKey('adminium-video', 'key_b', 'sealed-b', T0 + 1)).toBe(false);
      expect(await videos.provider('adminium-video')).toMatchObject({ signingKeyId: 'key_a', signingKeyEncrypted: 'sealed-a' });
      await videos.dropSigningKey('adminium-video', 'key_other');
      expect((await videos.provider('adminium-video'))?.signingKeyId).toBe('key_a');
      await videos.dropSigningKey('adminium-video', 'key_a');
      expect(await videos.keepSigningKey('adminium-video', 'key_c', 'sealed-c', T0 + 2)).toBe(true);
      expect((await videos.provider('adminium-video'))?.signingKeyId).toBe('key_c');
    });

    it('keeps the last usage state, with or without a key', async () => {
      const videos = videoRepo(t.meta);
      await videos.setUsage('mux', { metric: 'watched_hours', state: 'stopped' }, T0);
      expect(await videos.provider('mux')).toMatchObject({ usageMetric: 'watched_hours', usageState: 'stopped', usageAt: T0, signingKeyId: null });
      await videos.setUsage('mux', { metric: 'watched_hours', state: 'within' }, T0 + 1);
      expect(await videos.provider('mux')).toMatchObject({ usageState: 'within', usageAt: T0 + 1 });
      expect(await videos.keepSigningKey('mux', 'key_m', 'sealed-m')).toBe(true);
    });
  });
}
