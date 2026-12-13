// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Settings → Storage → File scanning, through the whole server: set up,
 * tested, removed and audited on an ordinary server; refused on a trial, where
 * one saved before is never dialled; under the hosted profile's strict network
 * a socket on its own machine is refused. A setting is saved only where clamd
 * answers; one not saved yet gets one answer whatever else is there.
 */
import { auditRepo, settingsRepo } from '@adminium/meta';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { FAKE_CLAMD_VERSION, startFakeClamd, type FakeClamd } from './clamd-fake.js';
import { HOSTED, makeFixture, offBy, ORDINARY, serveProfile, TRIAL, type Fixture } from './profile-server.helpers.js';

describe('the malware scanner in Settings', () => {
  let fixture: Fixture;
  let fake: FakeClamd;

  beforeAll(async () => {
    fixture = await makeFixture('file-scanner-');
  });
  afterAll(async () => {
    await fixture?.remove();
  });
  beforeEach(async () => {
    fake = await startFakeClamd();
  });
  const commandsOf = (clamd: FakeClamd): number => clamd.commands.length;
  afterEach(async () => {
    await fake.close();
  });

  it('on an ordinary server: a scanner is set up, tested and removed, and each is audited', async () => {
    const server = await serveProfile(ORDINARY, { fixture });
    try {
      const off = await server.api('GET', '/api/v1/storage/scanner');
      expect(off.status, JSON.stringify(off.body)).toBe(200);
      // Nothing asked yet: the view says so, and asks nothing itself.
      expect(off.body['data']).toMatchObject({ setting: null, timeoutSeconds: 30, allowed: true, health: null, toldAt: null, unscannable: { count: 0, files: [] } });
      expect((await server.api('GET', '/api/v1/storage/scanner/health')).body['data']).toMatchObject({ state: 'off' });

      // A draft tested before it is saved, and nothing saved by it.
      const draft = await server.api('POST', '/api/v1/storage/scanner/test', { setting: { via: 'socket', path: fake.path } });
      expect(draft.body['data']).toEqual({ ok: true, version: FAKE_CLAMD_VERSION, detects: true, reason: null });
      expect(await settingsRepo(server.meta).get('files.scanner')).toBeNull();

      expect((await server.api('PUT', '/api/v1/storage/scanner', { setting: { via: 'socket', path: 'clamd.sock' } })).status).toBe(422);
      const saved = await server.api('PUT', '/api/v1/storage/scanner', { setting: { via: 'socket', path: fake.path }, timeoutSeconds: 20 });
      expect(saved.status, JSON.stringify(saved.body)).toBe(200);
      // A new setting forgets the answer kept for the old one; the card asks again.
      expect(saved.body['data']).toMatchObject({ setting: { via: 'socket', path: fake.path }, timeoutSeconds: 20, health: null });
      const asked = await server.api('GET', '/api/v1/storage/scanner/health');
      expect(asked.status, JSON.stringify(asked.body)).toBe(200);
      expect(asked.body['data']).toMatchObject({ state: 'ok', version: FAKE_CLAMD_VERSION });
      expect((await server.api('GET', '/api/v1/storage/scanner')).body['data']).toMatchObject({ health: { state: 'ok', version: FAKE_CLAMD_VERSION } });

      fake.mode = 'down';
      const down = await server.api('POST', '/api/v1/storage/scanner/test', {});
      expect(down.status).toBe(200);
      expect(down.body['data']).toMatchObject({ ok: false, detects: null, reason: 'closed' });
      // The view still shows the answer kept, drawn at once; the live ask finds it down.
      const before = commandsOf(fake);
      expect((await server.api('GET', '/api/v1/storage/scanner')).body['data']).toMatchObject({ health: { state: 'ok' } });
      expect(commandsOf(fake)).toBe(before);
      expect((await server.api('GET', '/api/v1/storage/scanner/health')).body['data']).toMatchObject({ state: 'down', reason: 'closed' });
      expect((await server.api('GET', '/api/v1/storage/scanner')).body['data']).toMatchObject({ health: { state: 'down', reason: 'closed' } });

      const removed = await server.api('DELETE', '/api/v1/storage/scanner');
      expect(removed.body['data']).toMatchObject({ setting: null, health: null });

      const actions = (await auditRepo(server.meta).list({ limit: 50 })).map((one) => one.action).filter((action) => action.startsWith('storage.scanner'));
      expect(actions.sort()).toEqual(['storage.scanner.remove', 'storage.scanner.set', 'storage.scanner.test', 'storage.scanner.test'].sort());
    } finally {
      await server.close();
    }
  });

  it('saves only where clamd answers, and says one thing of a setting that does not, whatever is there', async () => {
    const server = await serveProfile(ORDINARY, { fixture });
    try {
      const missing = { via: 'socket', path: `${fake.path}.missing` };
      const started = performance.now();
      const refused = await server.api('PUT', '/api/v1/storage/scanner', { setting: missing });
      expect(refused.status).toBe(422);
      expect(refused.body).toMatchObject({ error: { code: 'VALIDATION_FAILED', details: { path: 'setting', reason: 'unreachable' } } });
      expect(await settingsRepo(server.meta).get('files.scanner')).toBeNull();
      // Something that is not clamd: refused alike.
      fake.mode = 'confused';
      const confused = await server.api('PUT', '/api/v1/storage/scanner', { setting: { via: 'socket', path: fake.path } });
      expect(confused.status).toBe(422);
      expect(confused.body).toMatchObject({ error: { details: { reason: 'unreachable' } } });
      const tested = await server.api('POST', '/api/v1/storage/scanner/test', { setting: missing });
      expect(tested.status).toBe(200);
      expect(tested.body['data']).toEqual({ ok: false, version: null, detects: null, reason: 'unreachable' });
      // Each as late as a call may wait: a socket that is not there answers no sooner than one that never does.
      expect(performance.now() - started).toBeGreaterThanOrEqual(3 * 5_000 - 100);
      expect(await settingsRepo(server.meta).get('files.scanner')).toBeNull();
    } finally {
      await server.close();
    }
  }, 60_000);

  it('on a trial: no scanner is set up or tested, and one saved before is never dialled', async () => {
    const server = await serveProfile(TRIAL, {
      fixture,
      before: async (store) => settingsRepo(store).set('files.scanner', { via: 'socket', path: fake.path }, { updatedBy: null }),
    });
    try {
      const shown = await server.api('GET', '/api/v1/storage/scanner');
      expect(shown.status, JSON.stringify(shown.body)).toBe(200);
      expect(shown.body['data']).toMatchObject({ allowed: false, health: null });
      expect((await server.api('GET', '/api/v1/storage/scanner/health')).body['data']).toMatchObject({ state: 'off' });
      const save = await server.api('PUT', '/api/v1/storage/scanner', { setting: { via: 'socket', path: fake.path } });
      expect(save.status).toBe(403);
      expect(save.body).toMatchObject(offBy('fileScanner'));
      const test = await server.api('POST', '/api/v1/storage/scanner/test', {});
      expect(test.status).toBe(403);
      expect(test.body).toMatchObject(offBy('fileScanner'));
      expect(fake.commands).toEqual([]);
    } finally {
      await server.close();
    }
  });

  it('hosted: a scanner is named by a host, never a socket on the machine', async () => {
    const server = await serveProfile(HOSTED, { fixture });
    try {
      const shown = await server.api('GET', '/api/v1/storage/scanner');
      expect(shown.body['data']).toMatchObject({ allowed: true, socketAllowed: false });
      const socket = await server.api('PUT', '/api/v1/storage/scanner', { setting: { via: 'socket', path: fake.path } });
      expect(socket.status).toBe(422);
      expect(fake.commands).toEqual([]);
    } finally {
      await server.close();
    }
  });
});
