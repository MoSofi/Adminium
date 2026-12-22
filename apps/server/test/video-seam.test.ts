// SPDX-License-Identifier: MIT
/**
 * The video seam's pieces (`video/provider.ts`, `video/service.ts`,
 * `video/config.ts`, the customer page's policy): a webhook's signature
 * holds over the exact bytes and five minutes only; the events are read
 * and anything odd is dropped; a token verifies with the service's half of
 * the key; two first plays at once make one key, and a second process's
 * spare key is given back; "sign out everywhere" names the person by a
 * keyed hash only; a half-set environment leaves the seam off and says so;
 * the service's origin goes into a customer page's policy, and into a staff
 * page's `connect-src` alone.
 */
import { generateKeyPairSync, verify } from 'node:crypto';

import BetterSqlite3 from 'better-sqlite3';
import { createSqliteMetaDb, firstRun, videoRepo, type MetaDb } from '@adminium/meta';
import { beforeEach, describe, expect, it } from 'vitest';

import { storageCryptoFromSecret } from '../src/files/crypto.js';
import { createMediaPolicy, withMediaSources } from '../src/public-api/media-players.js';
import { videoConfigOf, videoProviderFrom } from '../src/video/config.js';
import { adminiumVideoProvider, eventOf, hoursUsedUp, signPlaybackToken, signVideoWebhook, verifyVideoWebhook, VideoProviderError, type VideoProvider } from '../src/video/provider.js';
import { createVideoService } from '../src/video/service.js';
import { TEST_SECRET } from './helpers.js';

const SECRET = 'whsec_test';
const NOW = 1_766_300_000_000;

describe('a video webhook', () => {
  const body = JSON.stringify({ id: 'evt_1', type: 'asset.ready', data: { id: 'ast_1', status: 'ready', playback_id: 'pb_1', duration_s: 12.5, passthrough: 'vid_x' } });

  it('holds over the exact bytes, within five minutes, with the right secret only', () => {
    const header = signVideoWebhook(SECRET, body, NOW);
    expect(verifyVideoWebhook(SECRET, body, header, NOW)).toBe(true);
    expect(verifyVideoWebhook(SECRET, body, header, NOW + 299_000)).toBe(true);
    expect(verifyVideoWebhook(SECRET, body, header, NOW + 301_000)).toBe(false);
    expect(verifyVideoWebhook(SECRET, body, header, NOW - 301_000)).toBe(false);
    expect(verifyVideoWebhook('other', body, header, NOW)).toBe(false);
    expect(verifyVideoWebhook(SECRET, `${body} `, header, NOW)).toBe(false);
    for (const bad of [undefined, '', 't=x,v1=00', `t=${String(NOW / 1000)}`, `t=${String(NOW / 1000)},v1=zz`, 'v1='.padEnd(600, 'a')]) {
      expect(verifyVideoWebhook(SECRET, body, bad, NOW)).toBe(false);
    }
  });

  it('reads the events this server acts on, and drops anything odd', () => {
    expect(eventOf(body)).toEqual({ type: 'asset.ready', asset: { id: 'ast_1', status: 'ready', playbackId: 'pb_1', durationS: 12.5, passthrough: 'vid_x', error: null } });
    expect(eventOf(JSON.stringify({ type: 'asset.deleted', data: { id: 'ast_1', passthrough: null, restorable_until: '2027-01-01T00:00:00Z' } }))).toEqual({
      type: 'asset.deleted',
      assetId: 'ast_1',
      passthrough: null,
      restorableUntil: '2027-01-01T00:00:00Z',
    });
    expect(eventOf(JSON.stringify({ type: 'usage.threshold', data: { metric: 'watched_hours', threshold: 100, used: 101, included: 100, state: 'over_grace', advice: [] } }))).toEqual({
      type: 'usage.threshold',
      metric: 'watched_hours',
      threshold: 100,
      used: 101,
      included: 100,
      state: 'over_grace',
    });
    expect(eventOf('not json')).toBeNull();
    expect(eventOf(JSON.stringify({ type: 'asset.ready', data: { id: 'ast_1', status: 'gone' } }))).toBeNull();
    expect(eventOf(JSON.stringify({ type: 'asset.ready', data: { status: 'ready' } }))).toBeNull();
    expect(eventOf(JSON.stringify({ type: 'ops.digest', data: {} }))).toBeNull();
    expect(eventOf(JSON.stringify({ type: 'asset.ready', data: { id: 'ast_1', status: 'ready', duration_s: -4 } }))?.type).toBe('asset.ready');
  });
});

describe('a playback token', () => {
  it('is an EdDSA JWT the service checks with its public half', () => {
    const pair = generateKeyPairSync('ed25519');
    const key = { id: 'key_1', privateKeyPem: pair.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString() };
    const token = signPlaybackToken(key, { playbackId: 'pb_1', aud: 'v', expiresInS: 600, viewer: 'v1' }, NOW);
    const [head, claims, sig] = token.split('.') as [string, string, string];
    expect(JSON.parse(Buffer.from(head, 'base64url').toString())).toEqual({ alg: 'EdDSA', typ: 'JWT', kid: 'key_1' });
    expect(JSON.parse(Buffer.from(claims, 'base64url').toString())).toEqual({ sub: 'pb_1', aud: 'v', iat: NOW / 1000, exp: NOW / 1000 + 600, viewer: 'v1' });
    expect(verify(null, Buffer.from(`${head}.${claims}`), pair.publicKey, Buffer.from(sig, 'base64url'))).toBe(true);
  });
});

describe('the Adminium Video client', () => {
  it('says a 402 is hours used up, and an unreachable service a 503', async () => {
    const refusing = adminiumVideoProvider({ baseUrl: 'https://media.example', apiKey: 'k', webhookSecret: 's', fetchImpl: async () => new Response(JSON.stringify({ error: { code: 'spend_cap_reached' } }), { status: 402 }) });
    const error = await refusing.createUpload({ passthrough: 'vid_1' }).catch((e: unknown) => e);
    expect(error).toBeInstanceOf(VideoProviderError);
    expect(hoursUsedUp(error)).toBe(true);
    expect((error as VideoProviderError).code).toBe('spend_cap_reached');
    const away = adminiumVideoProvider({ baseUrl: 'https://media.example', apiKey: 'k', webhookSecret: 's', fetchImpl: async () => Promise.reject(new Error('ECONNREFUSED')) });
    const down = await away.getAsset('ast_1').catch((e: unknown) => e);
    expect((down as VideoProviderError).status).toBe(503);
    expect(hoursUsedUp(down)).toBe(false);
  });

  it('sends the key as a bearer, and plays at the service’s own origin', async () => {
    const seen: { url: string; auth: string | null; redirect: string | undefined }[] = [];
    const provider = adminiumVideoProvider({
      baseUrl: 'https://media.example/',
      apiKey: 'avk_1',
      webhookSecret: 's',
      fetchImpl: async (input, init) => {
        seen.push({ url: String(input), auth: new Headers(init?.headers).get('authorization'), redirect: init?.redirect });
        return new Response(JSON.stringify({ viewer: 'x' }), { status: 200 });
      },
    });
    await provider.revokeViewer('x');
    expect(seen).toEqual([{ url: 'https://media.example/v1/revocations', auth: 'Bearer avk_1', redirect: 'error' }]);
    expect(provider.origin).toBe('https://media.example');
  });
});

describe('the video service', () => {
  let meta: MetaDb;
  const crypto = storageCryptoFromSecret(TEST_SECRET);
  beforeEach(async () => {
    meta = createSqliteMetaDb({ database: new BetterSqlite3(':memory:') });
    await firstRun(meta);
  });

  /** A provider that makes keys a little slowly, so two first plays overlap. */
  const keyMaker = () => {
    const made: string[] = [];
    const given: string[] = [];
    const revoked: string[] = [];
    let n = 0;
    const provider: VideoProvider = {
      ...adminiumVideoProvider({ baseUrl: 'https://media.example', apiKey: 'k', webhookSecret: 's' }),
      async createSigningKey() {
        await new Promise((done) => setTimeout(done, 20));
        const pair = generateKeyPairSync('ed25519');
        const id = `key_${String(++n)}`;
        made.push(id);
        return { id, privateKeyPem: pair.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString() };
      },
      async deleteSigningKey(id) {
        given.push(id);
      },
      async revokeViewer(viewer) {
        revoked.push(viewer);
      },
    };
    return { provider, made, given, revoked };
  };

  const readyFilm = async () => {
    const repo = videoRepo(meta);
    const video = await repo.create({ provider: 'adminium-video', assetId: 'ast_1', connectionId: 'con_1', entityTable: 't', entityId: '1', column: 'film' });
    await repo.setState(video.id, { state: 'ready', playbackId: 'pb_1', durationMs: 10_000 });
    return (await repo.findById(video.id))!;
  };

  it('makes one signing key for two first plays at once, and keeps it sealed', async () => {
    const { provider, made } = keyMaker();
    const service = createVideoService({ meta, crypto, provider, secret: TEST_SECRET });
    const film = await readyFilm();
    const [a, b] = await Promise.all([service.playback(film, 'p', 60), service.playback(film, 'p', 60)]);
    expect(made).toEqual(['key_1']);
    expect(a.state).toBe('ready');
    expect(b.state).toBe('ready');
    const row = await videoRepo(meta).provider('adminium-video');
    expect(row?.signingKeyEncrypted).not.toContain('PRIVATE KEY');
    expect(crypto.decrypt(row!.signingKeyEncrypted!)).toContain('PRIVATE KEY');
    // A server started again reads the key it kept: no new one.
    const again = createVideoService({ meta, crypto, provider, secret: TEST_SECRET });
    expect((await again.playback(film, 'p', 60)).state).toBe('ready');
    expect(made).toEqual(['key_1']);
  });

  it('gives back the spare key a second process made', async () => {
    const one = keyMaker();
    const two = keyMaker();
    const film = await readyFilm();
    const first = createVideoService({ meta, crypto, provider: one.provider, secret: TEST_SECRET });
    const second = createVideoService({ meta, crypto, provider: { ...two.provider, createSigningKey: async () => ({ id: 'key_spare', privateKeyPem: generateKeyPairSync('ed25519').privateKey.export({ type: 'pkcs8', format: 'pem' }).toString() }) }, secret: TEST_SECRET });
    // Both read "none kept" first; one keeps its key, the other gives its own back.
    await Promise.all([first.playback(film, 'p', 60), second.playback(film, 'p', 60)]);
    const kept = (await videoRepo(meta).provider('adminium-video'))!.signingKeyId;
    expect(kept === 'key_1' || kept === 'key_spare').toBe(true);
    if (kept === 'key_1') expect(two.given).toEqual(['key_spare']);
    else expect(one.given).toEqual(['key_1']);
  });

  it('says a film’s state until it is ready, and nothing for a deleted one', async () => {
    const { provider } = keyMaker();
    const service = createVideoService({ meta, crypto, provider, secret: TEST_SECRET });
    const repo = videoRepo(meta);
    const video = await repo.create({ provider: 'adminium-video', assetId: 'ast_9', connectionId: 'con_1', entityTable: 't', entityId: '1', column: 'film' });
    expect(await service.playback(video, 'p', 60)).toEqual({ state: 'processing', durationMs: null });
    await service.handle({ type: 'asset.errored', asset: { id: 'ast_9', status: 'errored', playbackId: null, durationS: null, passthrough: video.id, error: 'no video stream' } });
    expect(await service.playback((await repo.findById(video.id))!, 'p', 60)).toEqual({ state: 'errored', durationMs: null });
    // An event found by its passthrough when the service id is another's is ignored.
    await service.handle({ type: 'asset.ready', asset: { id: 'ast_other', status: 'ready', playbackId: 'pb_x', durationS: 5, passthrough: video.id, error: null } });
    expect((await repo.findById(video.id))?.state).toBe('errored');
    await service.handle({ type: 'asset.deleted', assetId: 'ast_9', passthrough: null, restorableUntil: null });
    expect((await service.playback((await repo.findById(video.id))!, 'p', 60)).state).toBe('gone');
    // The usage state is kept for Studio.
    await service.handle({ type: 'usage.threshold', metric: 'watched_hours', threshold: 100, used: 120, included: 100, state: 'stopped' });
    expect((await repo.provider('adminium-video'))?.usageState).toBe('stopped');
  });

  it('names the person to the service by a keyed hash only', async () => {
    const { provider, revoked } = keyMaker();
    const service = createVideoService({ meta, crypto, provider, secret: TEST_SECRET });
    const other = createVideoService({ meta, crypto, provider, secret: 'another-installation-secret-of-32-chars!!' });
    await service.revoke('person-hash');
    expect(revoked).toEqual([service.viewerOf('person-hash')]);
    expect(revoked[0]).not.toContain('person');
    expect(other.viewerOf('person-hash')).not.toBe(service.viewerOf('person-hash'));
  });
});

describe('the video environment', () => {
  it('is on with all three, off with none, and off and said with a part', () => {
    expect(videoConfigOf({ ADMINIUM_VIDEO_URL: 'https://media.example', ADMINIUM_VIDEO_API_KEY: 'k', ADMINIUM_VIDEO_WEBHOOK_SECRET: 's' }).on).toBe(true);
    expect(videoConfigOf({})).toEqual({ on: false, missing: [] });
    const warned: string[] = [];
    expect(videoProviderFrom({ ADMINIUM_VIDEO_URL: 'https://media.example' }, { warn: (m) => warned.push(m) })).toBeNull();
    expect(warned).toEqual(['The video service is off: ADMINIUM_VIDEO_API_KEY, ADMINIUM_VIDEO_WEBHOOK_SECRET are not set.']);
    expect(videoProviderFrom({}, { warn: (m) => warned.push(m) })).toBeNull();
    expect(warned).toHaveLength(1);
  });
});

describe('a customer page’s policy with a video service', () => {
  it('names the service in media-src, connect-src and img-src', () => {
    const base = "default-src 'self'; img-src 'self' data:; connect-src 'self' blob:";
    expect(withMediaSources(base, { frames: [], media: [], video: ['https://media.example'] })).toBe(
      "default-src 'self'; img-src 'self' data: https://media.example; connect-src 'self' blob: https://media.example; media-src 'self' blob: https://media.example",
    );
  });

  it('on customer pages only, from the environment only', async () => {
    const policy = createMediaPolicy({ players: async () => [], storeOrigins: async () => [], videoOrigin: 'https://media.example' });
    const base = "default-src 'self'; connect-src 'self'";
    expect(await policy.apply('/apps/learning/customer/lessons/1', base)).toContain("connect-src 'self' https://media.example");
    expect(await policy.apply('/studio', base)).toBe(base);
    const none = createMediaPolicy({ players: async () => [], storeOrigins: async () => [], videoOrigin: null });
    expect(await none.apply('/apps/learning/customer', base)).not.toContain('media.example');
    expect(await none.apply('/apps/learning/staff/', base)).toBe(base);
  });

  it('on a staff page in connect-src alone: a lesson editor uploads its film to the service', async () => {
    const policy = createMediaPolicy({ players: async () => ['vimeo'], storeOrigins: async () => ['https://bucket.example'], videoOrigin: 'https://media.example' });
    const base = "default-src 'self'; img-src 'self' data:; connect-src 'self' blob:";
    for (const path of ['/apps/learning/staff', '/apps/learning/staff/lesson-editor/7', '/apps/learning/north/staff/']) {
      expect(await policy.apply(path, base), path).toBe("default-src 'self'; img-src 'self' data:; connect-src 'self' blob: https://media.example");
    }
    // No page of the engine's own policy (a sandboxed file) and no path that only looks like one.
    expect(await policy.apply('/apps/learning/staff/', "default-src 'none'")).toBe("default-src 'none'");
    for (const path of ['/apps/learning/staffing', '/apps/learning', '/studio/apps/learning/staff/']) expect(await policy.apply(path, base), path).toBe(base);
  });
});
