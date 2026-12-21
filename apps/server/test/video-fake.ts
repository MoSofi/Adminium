// SPDX-License-Identifier: MIT
/**
 * A pretend Adminium Video for tests: the tenant API this server calls
 * (`/v1/signing-keys`, `/v1/uploads`, `/v1/assets/:id`, `/v1/revocations`),
 * on a real loopback port, recording what it was asked. It keeps each
 * signing key's public half and checks playback tokens as the service does,
 * and signs webhooks with the installation's secret.
 */
import { createPublicKey, generateKeyPairSync, verify } from 'node:crypto';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';

import { signVideoWebhook } from '../src/video/provider.js';

export const FAKE_VIDEO_KEY = 'avk_test_installation_key';
export const FAKE_VIDEO_WEBHOOK_SECRET = 'whsec_test_installation_secret';

export interface FakeAsset {
  id: string;
  status: 'waiting' | 'preparing' | 'ready' | 'errored';
  playback_id: string;
  duration_s: number | null;
  passthrough: string | null;
  error: string | null;
}

export interface FakeVideo {
  url: string;
  env: Record<string, string>;
  calls: { method: string; path: string; body: unknown; auth: string | undefined }[];
  assets: Map<string, FakeAsset>;
  keys: Map<string, string>;
  revocations: string[];
  /** Refuse the next uploads with this status and code (a 402 `video_storage_full`). */
  refuseUploads: { status: number; code: string } | null;
  /** A webhook body and its signature header, as the service sends one. */
  webhook(type: string, data: unknown, opts?: { secret?: string; at?: number }): { body: string; headers: Record<string, string> };
  /** A playback token checked as the service checks it. */
  check(token: string, playbackId: string): { ok: true; claims: Record<string, unknown> } | { ok: false; reason: string };
  close(): Promise<void>;
}

const readBody = async (req: IncomingMessage): Promise<unknown> => {
  const chunks: Buffer[] = [];
  for await (const chunk of req) chunks.push(chunk as Buffer);
  if (chunks.length === 0) return null;
  try {
    return JSON.parse(Buffer.concat(chunks).toString('utf8')) as unknown;
  } catch {
    return null;
  }
};

export async function startFakeVideo(): Promise<FakeVideo> {
  let n = 0;
  const assets = new Map<string, FakeAsset>();
  const keys = new Map<string, string>();
  const calls: FakeVideo['calls'] = [];
  const revocations: string[] = [];
  const state = { refuseUploads: null as FakeVideo['refuseUploads'] };

  const server: Server = createServer((req, res) => {
    void (async () => {
      const url = new URL(req.url ?? '/', 'http://fake');
      const body = await readBody(req);
      calls.push({ method: req.method ?? 'GET', path: url.pathname, body, auth: req.headers.authorization });
      const send = (status: number, value: unknown) => {
        res.writeHead(status, { 'content-type': 'application/json' });
        res.end(JSON.stringify(value));
      };
      if (req.headers.authorization !== `Bearer ${FAKE_VIDEO_KEY}`) return send(401, { error: { code: 'bad_key' } });
      if (req.method === 'POST' && url.pathname === '/v1/signing-keys') {
        const pair = generateKeyPairSync('ed25519');
        const id = `key_${String(++n)}`;
        keys.set(id, pair.publicKey.export({ type: 'spki', format: 'pem' }).toString());
        return send(201, { id, private_key: pair.privateKey.export({ type: 'pkcs8', format: 'pem' }).toString() });
      }
      const keyDelete = /^\/v1\/signing-keys\/([^/]+)$/.exec(url.pathname);
      if (req.method === 'DELETE' && keyDelete !== null) {
        keys.delete(keyDelete[1]!);
        return send(200, { ok: true });
      }
      if (req.method === 'POST' && (url.pathname === '/v1/uploads' || url.pathname === '/v1/assets')) {
        if (state.refuseUploads !== null) return send(state.refuseUploads.status, { error: { code: state.refuseUploads.code, message: 'refused' } });
        const id = `ast_${String(++n)}`;
        const given = (body ?? {}) as { passthrough?: string };
        const asset: FakeAsset = { id, status: url.pathname === '/v1/assets' ? 'preparing' : 'waiting', playback_id: `pb${String(n).padStart(10, '0')}`, duration_s: null, passthrough: given.passthrough ?? null, error: null };
        assets.set(id, asset);
        if (url.pathname === '/v1/assets') return send(201, { asset });
        return send(201, { upload: { id: `upl_${String(n)}`, url: `http://fake/upload/${id}/secret`, method: 'PUT', max_bytes: 2_000_000_000, expires_at: new Date(Date.now() + 3_600_000).toISOString() }, asset });
      }
      const assetPath = /^\/v1\/assets\/([^/]+)$/.exec(url.pathname);
      if (assetPath !== null) {
        const asset = assets.get(assetPath[1]!);
        if (asset === undefined) return send(404, { error: { code: 'asset_not_found' } });
        if (req.method === 'DELETE') {
          assets.delete(asset.id);
          return send(200, { ok: true });
        }
        return send(200, { asset });
      }
      if (req.method === 'POST' && url.pathname === '/v1/revocations') {
        const viewer = (body as { viewer?: string } | null)?.viewer ?? '';
        revocations.push(viewer);
        return send(200, { viewer, tokens_issued_before: new Date().toISOString() });
      }
      return send(404, { error: { code: 'not_found' } });
    })();
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  const url = `http://127.0.0.1:${String((server.address() as AddressInfo).port)}`;

  return {
    url,
    env: { ADMINIUM_VIDEO_URL: url, ADMINIUM_VIDEO_API_KEY: FAKE_VIDEO_KEY, ADMINIUM_VIDEO_WEBHOOK_SECRET: FAKE_VIDEO_WEBHOOK_SECRET },
    calls,
    assets,
    keys,
    revocations,
    get refuseUploads() {
      return state.refuseUploads;
    },
    set refuseUploads(value) {
      state.refuseUploads = value;
    },
    webhook(type, data, opts = {}) {
      const body = JSON.stringify({ id: `evt_${String(++n)}`, type, created_at: new Date().toISOString(), data });
      return { body, headers: { 'content-type': 'application/json', 'adminium-video-signature': signVideoWebhook(opts.secret ?? FAKE_VIDEO_WEBHOOK_SECRET, body, opts.at) } };
    },
    check(token, playbackId) {
      const parts = token.split('.');
      if (parts.length !== 3) return { ok: false, reason: 'malformed' };
      const header = JSON.parse(Buffer.from(parts[0]!, 'base64url').toString('utf8')) as { kid?: string; alg?: string };
      const claims = JSON.parse(Buffer.from(parts[1]!, 'base64url').toString('utf8')) as Record<string, unknown>;
      const pem = header.kid === undefined ? undefined : keys.get(header.kid);
      if (pem === undefined || header.alg !== 'EdDSA') return { ok: false, reason: 'unknown_key' };
      if (!verify(null, Buffer.from(`${parts[0]!}.${parts[1]!}`), createPublicKey(pem), Buffer.from(parts[2]!, 'base64url'))) return { ok: false, reason: 'bad_signature' };
      if (claims['sub'] !== playbackId) return { ok: false, reason: 'wrong_video' };
      return { ok: true, claims };
    },
    close: () => new Promise<void>((done) => server.close(() => done())),
  };
}
