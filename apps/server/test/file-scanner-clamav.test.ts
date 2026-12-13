// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The owner's ClamAV, against a stand-in daemon on a socket of its own.
 *
 *   1. The client: PING, VERSION and INSTREAM as clamd speaks them, a file
 *      sent in chunks, and every way it can fail to answer named, never thrown.
 *   2. The scanner, on every engine: nothing set up is no answer; clean and
 *      found; down, slow, confused or too big is "unavailable", never clean;
 *      a host the network guard refuses is never dialled; a stream from a kept
 *      file; the people who manage storage told once per trouble; the test
 *      file found by "Test"; a setting not saved yet answers as clamd or gets
 *      one answer, never sooner than a call may wait, whatever answered.
 */
import { createServer, type Server, type Socket } from 'node:net';

import { rolesRepo, settingsRepo, usersRepo } from '@adminium/meta';
import { sql } from 'kysely';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { clamdPing, clamdScan, clamdVersion, readInstreamReply } from '../src/files/clamd.js';
import { createClamavScanner, SCANNER_NOTICE, type ClamavScanner } from '../src/files/clamav.js';
import { scanState } from '../src/files/scanner.js';
import { PERMISSIONS } from '../src/rbac/permissions.js';
import { FAKE_CLAMD_VERSION, FAKE_MALWARE, startFakeClamd, type FakeClamd } from './clamd-fake.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';

const T0 = 1_800_000_000_000;
const QUICK = 1_000;

describe('the clamd client', () => {
  let fake: FakeClamd;
  beforeEach(async () => {
    fake = await startFakeClamd();
  });
  afterEach(async () => fake.close());

  it('pings, reads the version, and scans a file sent in chunks', async () => {
    expect(await clamdPing({ path: fake.path }, QUICK)).toEqual({ ok: true, line: 'PONG' });
    expect(await clamdVersion({ path: fake.path }, QUICK)).toEqual({ ok: true, line: FAKE_CLAMD_VERSION });
    const big = new Uint8Array(200_000).fill(65);
    expect(await clamdScan({ path: fake.path }, big, QUICK)).toEqual({ verdict: 'clean' });
    expect(fake.streams.at(-1)?.length).toBe(200_000);
    async function* pieces(): AsyncIterable<Uint8Array> {
      yield new TextEncoder().encode('an invoice, and inside it ');
      yield new TextEncoder().encode(FAKE_MALWARE);
    }
    expect(await clamdScan({ path: fake.path }, pieces(), QUICK)).toEqual({ verdict: 'found', name: 'Pretend.Malware-1' });
    expect(fake.commands).toEqual(['PING', 'VERSION', 'INSTREAM', 'INSTREAM']);
  });

  it('names every way it fails to answer, and throws for none', async () => {
    expect(await clamdPing({ path: `${fake.path}.missing` }, QUICK)).toMatchObject({ ok: false, failure: 'no-socket' });
    fake.mode = 'down';
    expect(await clamdPing({ path: fake.path }, QUICK)).toMatchObject({ ok: false, failure: 'closed' });
    expect(await clamdScan({ path: fake.path }, new Uint8Array(10), QUICK)).toMatchObject({ verdict: 'unavailable' });
    fake.mode = 'slow';
    expect(await clamdScan({ path: fake.path }, new Uint8Array(10), 150)).toEqual({ verdict: 'unavailable', reason: 'timeout' });
    fake.mode = 'confused';
    expect(await clamdPing({ path: fake.path }, QUICK)).toEqual({ ok: false, failure: 'not-clamd' });
    expect(await clamdVersion({ path: fake.path }, QUICK)).toEqual({ ok: false, failure: 'not-clamd' });
    expect(await clamdScan({ path: fake.path }, new Uint8Array(10), QUICK)).toEqual({ verdict: 'unavailable', reason: 'not-clamd' });
    fake.mode = 'ok';
    fake.maxBytes = 100_000;
    expect(await clamdScan({ path: fake.path }, new Uint8Array(300_000), QUICK)).toEqual({ verdict: 'unavailable', reason: 'too-big' });
    expect(await clamdPing({ host: '127.0.0.1', port: 1 }, QUICK)).toMatchObject({ ok: false, failure: 'refused' });
  });

  it('reads an answer as clamd words it, and nothing else as clean', () => {
    expect(readInstreamReply('stream: OK')).toEqual({ verdict: 'clean' });
    expect(readInstreamReply('stream: Win.Test.EICAR_HDB-1 FOUND')).toEqual({ verdict: 'found', name: 'Win.Test.EICAR_HDB-1' });
    expect(readInstreamReply('INSTREAM size limit exceeded. ERROR')).toEqual({ verdict: 'unavailable', reason: 'too-big' });
    expect(readInstreamReply('stream: Can\'t allocate memory ERROR')).toEqual({ verdict: 'unavailable', reason: 'error' });
    expect(readInstreamReply('OKAY')).toEqual({ verdict: 'unavailable', reason: 'not-clamd' });
    expect(readInstreamReply('')).toEqual({ verdict: 'unavailable', reason: 'not-clamd' });
  });
});

describe.each(META_ENGINES)('the ClamAV scanner — $name', (engine) => {
  const only = engine.available ? it : it.skip;
  let handle: MetaHandle;
  let fake: FakeClamd;
  let scanner: ClamavScanner;
  let hosts: string[];
  let refuse: boolean;
  let clock: number;
  let admin: string;

  beforeAll(async () => {
    if (!engine.available) return;
    handle = await engine.make();
    const user = await usersRepo(handle.meta).create({ email: 'rae.storage@example.com', name: 'Rae Storage' });
    await rolesRepo(handle.meta).assignToUser(user.id, (await rolesRepo(handle.meta).findBySlug('super-admin'))!.id);
    admin = user.id;
  }, 120_000);
  afterAll(async () => {
    if (engine.available) await handle.destroy();
  });
  beforeEach(async () => {
    if (!engine.available) return;
    fake = await startFakeClamd();
    hosts = [];
    refuse = false;
    clock = T0;
    await sql`delete from adminium_notifications`.execute(handle.meta.db);
    const settings = settingsRepo(handle.meta);
    await settings.set('files.scanner', { via: 'socket', path: fake.path }, { updatedBy: null });
    await settings.set('files.scannerToldAt', null, { updatedBy: null });
    await settings.set('files.scannerTimeoutSeconds', 5, { updatedBy: null });
    scanner = createClamavScanner({
      meta: handle.meta,
      manageGrant: PERMISSIONS.storageManage,
      now: () => clock,
      checkHost: async (host) => {
        hosts.push(host);
        if (refuse) throw new Error('refused by the network policy');
        return '127.0.0.1';
      },
    });
  });
  afterEach(async () => {
    if (engine.available) await fake.close();
  });

  const notices = async () => handle.meta.db.selectFrom('adminium_notifications').select(['userId', 'actionUrl', 'title']).where('kind', '=', SCANNER_NOTICE).execute();

  only('says nothing when none is set up, so a file reads "no scanner"', async () => {
    await settingsRepo(handle.meta).set('files.scanner', null, { updatedBy: null });
    expect(await scanner.configured()).toBe(false);
    expect((await scanState(scanner, { bytes: new Uint8Array(4), name: 'a.pdf' })).state).toBe('none');
    expect(await scanner.health()).toEqual({ state: 'off', version: null, reason: null, checkedAt: null });
    expect(fake.commands).toEqual([]);
  });

  only('keeps clean as clean, refuses what it finds, and keeps a file it could not answer for as not scanned', async () => {
    expect((await scanState(scanner, { bytes: new TextEncoder().encode('Invoice 2041, net 30'), name: 'invoice.pdf' })).state).toBe('clean');
    expect(await scanner.scan({ bytes: new TextEncoder().encode(FAKE_MALWARE), name: 'invoice.pdf.exe' })).toEqual({ verdict: 'found', name: 'Pretend.Malware-1' });
    fake.mode = 'down';
    expect((await scanState(scanner, { bytes: new Uint8Array(4), name: 'a.pdf' })).state).toBe('not-scanned');
    fake.mode = 'confused';
    expect((await scanState(scanner, { bytes: new Uint8Array(4), name: 'a.pdf' })).state).toBe('not-scanned');
    fake.mode = 'ok';
    fake.maxBytes = 1_000;
    expect((await scanState(scanner, { bytes: new Uint8Array(5_000), name: 'a.pdf' })).state).toBe('not-scanned');
  });

  only('lets a kept file go when the scanner gives no answer, and dials no socket under a strict network', async () => {
    const { Readable } = await import('node:stream');
    fake.mode = 'down';
    const kept = Readable.from([Buffer.from('a stored file')]);
    expect((await scanState(scanner, { open: async () => kept, name: 'kept.txt' })).state).toBe('not-scanned');
    expect(kept.destroyed).toBe(true);
    fake.mode = 'ok';
    const strict = createClamavScanner({ meta: handle.meta, manageGrant: PERMISSIONS.storageManage, checkHost: async () => null, strictNetwork: true, now: () => clock });
    expect(await strict.scan({ bytes: new Uint8Array(4), name: 'a.pdf' })).toEqual({ verdict: 'unavailable', reason: 'network-policy' });
    expect(await strict.health()).toMatchObject({ state: 'down', reason: 'network-policy' });
    expect(fake.commands).toEqual([]);
  });

  only('reads a kept file as it scans, and a file it cannot read is not scanned', async () => {
    async function* stored(): AsyncIterable<Uint8Array> {
      yield new TextEncoder().encode('part one, ');
      yield new TextEncoder().encode('part two');
    }
    expect((await scanState(scanner, { open: async () => stored(), name: 'kept.txt' })).state).toBe('clean');
    expect(fake.streams.at(-1)?.toString('utf8')).toBe('part one, part two');
    expect((await scanState(scanner, { open: async () => Promise.reject(new Error('gone')), name: 'gone.txt' })).state).toBe('not-scanned');
  });

  only('dials a host only past the network guard, and the address the guard gave', async () => {
    await settingsRepo(handle.meta).set('files.scanner', { via: 'host', host: 'clamd.internal.example', port: 1 }, { updatedBy: null });
    refuse = true;
    expect(await scanner.scan({ bytes: new Uint8Array(4), name: 'a.pdf' })).toEqual({ verdict: 'unavailable', reason: 'network-policy' });
    expect(await scanner.health()).toMatchObject({ state: 'down', reason: 'network-policy' });
    expect(await scanner.check()).toMatchObject({ ok: false, reason: 'network-policy' });
    expect(hosts).toEqual(['clamd.internal.example', 'clamd.internal.example', 'clamd.internal.example']);
    refuse = false;
    expect(await scanner.health()).toMatchObject({ state: 'down', reason: 'refused' });
  });

  only('tells the people who manage storage once per trouble, and again after it answered', async () => {
    fake.mode = 'down';
    await scanner.scan({ bytes: new Uint8Array(4), name: 'a.pdf' });
    await scanner.scan({ bytes: new Uint8Array(4), name: 'b.pdf' });
    expect(await notices()).toEqual([{ userId: admin, actionUrl: '/studio/storage', title: 'Files are being kept without a malware scan' }]);
    expect(await settingsRepo(handle.meta).get('files.scannerToldAt')).toBe(T0);
    fake.mode = 'ok';
    expect((await scanner.scan({ bytes: new Uint8Array(4), name: 'c.pdf' })).verdict).toBe('clean');
    expect(await settingsRepo(handle.meta).get('files.scannerToldAt')).toBeNull();
    fake.mode = 'down';
    clock = T0 + 60_000;
    await scanner.scan({ bytes: new Uint8Array(4), name: 'd.pdf' });
    expect(await notices()).toHaveLength(2);
  });

  only('a file past its size limit is not scanned, and is no trouble to tell anyone of', async () => {
    fake.maxBytes = 1_000;
    expect((await scanState(scanner, { bytes: new Uint8Array(5_000), name: 'big.zip' })).state).toBe('not-scanned');
    expect(await notices()).toEqual([]);
  });

  only('"Test" finds the standard test file, and tells a daemon that finds nothing from one that works', async () => {
    expect(await scanner.check()).toEqual({ ok: true, version: FAKE_CLAMD_VERSION, detects: true, reason: null });
    expect(await scanner.health()).toEqual({ state: 'ok', version: FAKE_CLAMD_VERSION, reason: null, checkedAt: T0 });
    fake.mode = 'confused';
    expect(await scanner.check()).toEqual({ ok: false, version: null, detects: null, reason: 'not-clamd' });
  });

  only('saves only where clamd answers PING, and tells a setting not saved yet nothing of what else is there', async () => {
    const QUICK_PAD = 400;
    const quick = createClamavScanner({ meta: handle.meta, manageGrant: PERMISSIONS.storageManage, checkHost: async () => '127.0.0.1', quickMs: QUICK_PAD, now: () => clock });
    // Another service on this machine, answering whatever it is sent: a web server, a cache.
    const open = new Set<Socket>();
    const other: Server = createServer((socket) => {
      open.add(socket);
      socket.on('error', () => undefined);
      socket.end('HTTP/1.1 400 Bad Request\r\n\r\n');
    });
    await new Promise<void>((resolve) => other.listen(0, '127.0.0.1', () => resolve()));
    const port = (other.address() as { port: number }).port;
    // A port nothing listens on: taken and let go.
    const closed: Server = createServer();
    await new Promise<void>((resolve) => closed.listen(0, '127.0.0.1', () => resolve()));
    const free = (closed.address() as { port: number }).port;
    await new Promise<void>((resolve) => closed.close(() => resolve()));
    try {
      expect(await quick.answers({ via: 'socket', path: fake.path })).toBe(true);
      const timed = async (run: () => Promise<unknown>) => {
        const started = performance.now();
        const answer = await run();
        return { answer, ms: performance.now() - started };
      };
      for (const setting of [
        { via: 'host' as const, host: '127.0.0.1', port },
        { via: 'host' as const, host: '127.0.0.1', port: free },
        { via: 'socket' as const, path: `${fake.path}.missing` },
      ]) {
        // Refused, and as late as one that never answers: a closed port is not told from an open one.
        const saved = await timed(() => quick.answers(setting));
        expect(saved.answer).toBe(false);
        expect(saved.ms).toBeGreaterThanOrEqual(QUICK_PAD - 20);
        const tested = await timed(() => quick.check(setting));
        expect(tested.answer).toEqual({ ok: false, version: null, detects: null, reason: 'unreachable' });
        expect(tested.ms).toBeGreaterThanOrEqual(QUICK_PAD - 20);
      }
      // A daemon that answers and never finishes: the same.
      fake.mode = 'slow';
      expect(await quick.answers({ via: 'socket', path: fake.path })).toBe(false);
      expect(await quick.check({ via: 'socket', path: fake.path })).toEqual({ ok: false, version: null, detects: null, reason: 'unreachable' });
      fake.mode = 'confused';
      expect(await quick.check({ via: 'socket', path: fake.path })).toEqual({ ok: false, version: null, detects: null, reason: 'unreachable' });
      // Clamd itself, not saved yet: told as it is.
      fake.mode = 'ok';
      expect(await quick.check({ via: 'socket', path: fake.path })).toEqual({ ok: true, version: FAKE_CLAMD_VERSION, detects: true, reason: null });
    } finally {
      for (const socket of open) socket.destroy();
      await new Promise<void>((resolve) => other.close(() => resolve()));
    }
  });
});
