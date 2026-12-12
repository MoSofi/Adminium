// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The inbound core's side of received mail, on every engine: bytes stay bytes, a
 * body past 256 KiB is a sealed file, and that file goes wherever its body
 * goes (finish, dismiss, the failed-body sweep, an erasure), never before.
 * Also: a failed event with no subject keeps its body for its channel's
 * shorter time, and a channel with a cron of its own catches up on its own
 * schedule, not the sweep's.
 */
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { jobsRepo } from '@adminium/meta';
import { sql, type Kysely } from 'kysely';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import {
  INBOUND_CATCH_UP_JOB,
  INBOUND_FAILED_BODY_MS,
  INBOUND_INLINE_MAX,
  INBOUND_SWEEP_JOB,
  InboundFailedError,
  InboundJobError,
  createInboundCore,
  createInboundEventStore,
  createInboundWiring,
  inboundCatchUpSchedule,
  inboundFilesOn,
  INBOUND_SWEEP_SCHEDULE,
  type InboundCandidate,
  type InboundChannel,
  type InboundCore,
  type InboundFiles,
  type InboundHandled,
  type InboundOpened,
  type InboundEventStore,
} from '../src/inbound/index.js';
import { createTestFileStore } from './helpers/file-store.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';

const SECRET = 'an-inbound-bodies-test-secret-of-length';
const T0 = 1_800_000_000_000;
const DAY = 24 * 60 * 60 * 1000;
const SUBJECT = 'mailto:marta@lumen.example';
const SECRET_WORDS = 'the-private-words-of-marta';

/** A raw mail with 8-bit bytes UTF-8 would change, and the private words, padded to `size` bytes. */
function rawMail(size: number): Buffer {
  const head = Buffer.from(`From: Marta <marta@lumen.example>\r\nSubject: hello\r\nContent-Transfer-Encoding: 8bit\r\n\r\n${SECRET_WORDS} `, 'utf8');
  const eightBit = Buffer.from([0xff, 0xfe, 0x80, 0xc3, 0x28, 0xa0, 0xa1]);
  const out = Buffer.alloc(size, 0x61);
  head.copy(out, 0);
  eightBit.copy(out, head.length);
  return out;
}

async function toTheEnd(core: Pick<InboundCore, 'run'>, id: string): Promise<{ state: string }> {
  for (let tries = 0; tries < 6; tries += 1) {
    try {
      return await core.run(id);
    } catch (error) {
      if (!(error instanceof InboundJobError)) throw error;
    }
  }
  throw new Error('The event never ended.');
}

type Channel = InboundChannel & { handled: InboundOpened[]; next: (event: InboundOpened) => Promise<InboundHandled>; summarized: string[] };

function channelOf(name: string, over: Partial<InboundChannel> = {}): Channel {
  const channel: Channel = {
    channel: name,
    bodyLimit: 1024,
    handled: [],
    summarized: [],
    next: async () => ({ outcome: 'processed' }),
    reach: async () => ({ open: true, origin: 'https://door.lumen.example' }),
    account: async () => ({ state: 'ready', account: 'acct1' }),
    prove: async () => ({ genuine: true, events: [] }),
    async handle(event) {
      channel.handled.push(event);
      return channel.next(event);
    },
    summarize({ body }) {
      channel.summarized.push(body);
      return { masked: body.startsWith('From:') ? 'm•••@l•••.example' : null, holds: false };
    },
    ...over,
  };
  return channel;
}

/** The real file store on a temporary disk, with switches to make it fail. */
function filesOn(dataDir: string): InboundFiles & { failRead: boolean; failRemove: boolean; writes: number } {
  const real = inboundFilesOn(createTestFileStore({ dataDir }));
  const files = {
    failRead: false,
    failRemove: false,
    writes: 0,
    async write(sealed: Buffer) {
      files.writes += 1;
      return real.write(sealed);
    },
    async read(place: Parameters<InboundFiles['read']>[0]) {
      if (files.failRead) throw new Error('the bucket is away');
      return real.read(place);
    },
    async remove(place: Parameters<InboundFiles['remove']>[0]) {
      if (files.failRemove) throw new Error('the bucket is away');
      return real.remove(place);
    },
  };
  return files;
}

describe.each(META_ENGINES)('inbound bodies — $name', (engine) => {
  let handle: MetaHandle;
  let dataDir: string;
  let files: ReturnType<typeof filesOn>;
  let store: InboundEventStore;
  let clock: number;
  let channel: Channel;
  let core: InboundCore;
  const only = engine.available ? it : it.skip;

  const db = (): Kysely<Record<string, Record<string, unknown>>> => handle.meta.db as unknown as Kysely<Record<string, Record<string, unknown>>>;
  const candidate = (id: string, body: string | Buffer, extra: Partial<InboundCandidate> = {}): InboundCandidate => ({ providerId: id, kind: 'message', subject: SUBJECT, body, occurredAt: T0 - 1000, ...extra });
  const accept = (events: InboundCandidate[]) => core.accept({ channel: 'post', account: 'acct1', source: 'box', events });
  const stored = () => readdir(join(dataDir, 'files')).catch(() => [] as string[]);

  async function theOne(): Promise<Record<string, unknown>> {
    const rows = await db().selectFrom('adminium_inbound_events').selectAll().execute();
    expect(rows).toHaveLength(1);
    return rows[0] as Record<string, unknown>;
  }

  beforeAll(async () => {
    if (engine.available) handle = await engine.make();
  }, 120_000);
  afterAll(async () => {
    if (engine.available) await handle.destroy();
  });
  beforeEach(async () => {
    if (!engine.available) return;
    await sql`delete from adminium_inbound_events`.execute(handle.meta.db);
    await sql`delete from adminium_jobs`.execute(handle.meta.db);
    if (dataDir !== undefined) await rm(dataDir, { recursive: true, force: true });
    dataDir = await mkdtemp(join(tmpdir(), 'inbound-bodies-'));
    files = filesOn(dataDir);
    clock = T0;
    channel = channelOf('post');
    store = createInboundEventStore(handle.meta);
    core = createInboundCore({ meta: handle.meta, secret: SECRET, channels: [channel], store, files, now: () => clock, enqueue: async () => undefined });
  });

  only('keeps the exact bytes of a small mail in its row, never read as UTF-8', async () => {
    const raw = rawMail(2048);
    await accept([candidate('small', raw)]);
    const row = await theOne();
    expect(row['bodyForm']).toBe('bytes');
    expect(row['bodyFile']).toBeNull();
    expect(String(row['sealedBody'])).not.toContain(SECRET_WORDS);
    expect(await files.writes).toBe(0);
    expect((await toTheEnd(core, String(row['id']))).state).toBe('processed');
    expect(channel.handled[0]!.body).toBe('');
    expect(channel.handled[0]!.raw?.equals(raw)).toBe(true);
  });

  only('keeps text as text, as before', async () => {
    await accept([candidate('text', 'a plain body')]);
    const row = await theOne();
    expect(row['bodyForm']).toBeNull();
    await toTheEnd(core, String(row['id']));
    expect(channel.handled[0]).toMatchObject({ body: 'a plain body', raw: null });
  });

  only('puts a large mail in a sealed file, reads it back exactly, and removes the file once it is handled', async () => {
    const raw = rawMail(INBOUND_INLINE_MAX + 1);
    await accept([candidate('large', raw)]);
    const row = await theOne();
    expect(row['bodyForm']).toBe('bytes-file');
    // The row holds where, sealed; the file holds the mail, sealed as bytes (not base64 twice).
    expect(String(row['sealedBody']).length).toBeLessThan(1024);
    const [name] = await stored();
    const file = await readFile(join(dataDir, 'files', name!));
    expect(file.length).toBe(raw.length + 28);
    expect(file.includes(Buffer.from(SECRET_WORDS))).toBe(false);
    expect(JSON.parse(String(row['bodyFile']))).toEqual({ d: null, k: name });
    expect((await toTheEnd(core, String(row['id']))).state).toBe('processed');
    expect(channel.handled[0]!.raw?.equals(raw)).toBe(true);
    const after = await theOne();
    expect(after['sealedBody']).toBeNull();
    expect(after['bodyFile']).toBeNull();
    expect(await stored()).toEqual([]);
  });

  only('puts a large text in a file too, and gives it back as text', async () => {
    const text = `${SECRET_WORDS} ${'é'.repeat(INBOUND_INLINE_MAX)}`;
    await accept([candidate('long-text', text)]);
    const row = await theOne();
    expect(row['bodyForm']).toBe('text-file');
    await toTheEnd(core, String(row['id']));
    expect(channel.handled[0]).toMatchObject({ body: text, raw: null });
  });

  only('a repeat writes no second file, and a repeat that won the race leaves none behind', async () => {
    const raw = rawMail(INBOUND_INLINE_MAX + 10);
    await accept([candidate('twice', raw)]);
    expect((await accept([candidate('twice', raw)])).duplicates).toBe(1);
    expect(files.writes).toBe(1);
    // Another process stored it between the check and the write: its file is the only one kept.
    const racing = createInboundCore({ meta: handle.meta, secret: SECRET, channels: [channel], store: { ...store, byProviderIds: async () => null }, files, now: () => clock, enqueue: async () => undefined });
    expect((await racing.accept({ channel: 'post', account: 'acct1', source: 'box', events: [candidate('twice', raw)] })).duplicates).toBe(1);
    expect(files.writes).toBe(2);
    expect(await stored()).toHaveLength(1);
  });

  only('a failed large mail keeps its file for a retry; dismissing it removes the file', async () => {
    channel.next = async () => {
      throw new InboundFailedError('cannot-read');
    };
    await accept([candidate('failing', rawMail(INBOUND_INLINE_MAX + 1))]);
    const id = String((await theOne())['id']);
    expect((await toTheEnd(core, id)).state).toBe('failed');
    expect(await stored()).toHaveLength(1);
    channel.next = async () => ({ outcome: 'processed' });
    expect(await core.failed.retry(id)).toBe(true);
    expect((await toTheEnd(core, id)).state).toBe('processed');
    expect(await stored()).toEqual([]);

    channel.next = async () => {
      throw new InboundFailedError('cannot-read');
    };
    await accept([candidate('failing-2', rawMail(INBOUND_INLINE_MAX + 1))]);
    const second = (await db().selectFrom('adminium_inbound_events').select('id').where('state', '=', 'pending').executeTakeFirstOrThrow())['id'] as string;
    await toTheEnd(core, second);
    expect(await stored()).toHaveLength(1);
    expect(await core.failed.dismiss(second)).toBe(true);
    expect(await stored()).toEqual([]);
  });

  only('the failed list reads the head, never the large body', async () => {
    channel.next = async () => {
      throw new InboundFailedError('cannot-read');
    };
    const head = 'From: Marta <marta@lumen.example>\r\nSubject: hello';
    await accept([candidate('headed', rawMail(INBOUND_INLINE_MAX + 1), { head })]);
    const id = String((await theOne())['id']);
    await toTheEnd(core, id);
    files.failRead = true;
    const page = await core.failed.list({ limit: 10 });
    expect(page.events[0]).toMatchObject({ id, masked: 'm•••@l•••.example', retryable: true });
    expect(channel.summarized).toEqual([head]);
    // A small body of bytes without a head: the channel is given nothing to read.
    channel.summarized.length = 0;
    await accept([candidate('headless', rawMail(512))]);
    const other = String((await db().selectFrom('adminium_inbound_events').select('id').where('state', '=', 'pending').executeTakeFirstOrThrow())['id']);
    await toTheEnd(core, other);
    expect((await core.failed.get(other))?.masked).toBeNull();
    expect(channel.summarized).toEqual(['']);
  });

  only('a file that cannot be read now is retried, then the event ends failed with its file kept', async () => {
    await accept([candidate('away', rawMail(INBOUND_INLINE_MAX + 1))]);
    const id = String((await theOne())['id']);
    files.failRead = true;
    expect((await toTheEnd(core, id)).state).toBe('failed');
    expect((await theOne())['reason']).toBe('body-file-unreadable');
    expect(await stored()).toHaveLength(1);
  });

  only('the failed-body sweep removes the file with the body, and the row goes only once its file has', async () => {
    channel.next = async () => {
      throw new InboundFailedError('cannot-read');
    };
    await accept([candidate('old', rawMail(INBOUND_INLINE_MAX + 1))]);
    const id = String((await theOne())['id']);
    await toTheEnd(core, id);
    clock += INBOUND_FAILED_BODY_MS + DAY;
    files.failRemove = true;
    expect(await core.sweep()).toMatchObject({ bodiesWiped: 1, filesRemoved: 0 });
    expect((await theOne())['bodyFile']).not.toBeNull();
    // Past the row's own time too: still kept, because it alone says where the file is.
    clock += 500 * DAY;
    expect((await core.sweep()).deleted).toBe(0);
    files.failRemove = false;
    expect((await core.sweep())).toMatchObject({ filesRemoved: 1, deleted: 1 });
    expect(await stored()).toEqual([]);
  });

  only('an erasure removes their large mail at once', async () => {
    channel.next = async () => {
      throw new InboundFailedError('cannot-read');
    };
    await accept([candidate('theirs', rawMail(INBOUND_INLINE_MAX + 1))]);
    await toTheEnd(core, String((await theOne())['id']));
    expect(await core.countFrom(SUBJECT)).toBe(1);
    expect((await core.erase({ subject: SUBJECT })).events).toBe(1);
    const row = await theOne();
    expect(row).toMatchObject({ state: 'erased', sealedBody: null, sealedHead: null, bodyFile: null });
    expect(await stored()).toEqual([]);
  });

  only('a failed event with no subject keeps its body only for its channel\'s shorter time', async () => {
    const short = channelOf('post', { unattributedBodyMs: 7 * DAY });
    short.next = async () => {
      throw new InboundFailedError('cannot-read');
    };
    core = createInboundCore({ meta: handle.meta, secret: SECRET, channels: [short], store, files, now: () => clock, enqueue: async () => undefined });
    await accept([candidate('named', 'from marta'), candidate('nameless', 'from nobody', { subject: null })]);
    for (const row of await db().selectFrom('adminium_inbound_events').select('id').execute()) await toTheEnd(core, String(row['id']));
    const views = (await core.failed.list({ limit: 10 })).events;
    // Neither holds, so neither says when; the shorter time is the sweep's.
    expect(views.map((one) => one.retryable)).toEqual([true, true]);
    clock += 8 * DAY;
    expect((await core.sweep()).bodiesWiped).toBe(1);
    const rows = await db().selectFrom('adminium_inbound_events').select(['providerId', 'sealedBody', 'subjectHash']).execute();
    expect(rows.find((one) => one['subjectHash'] === null)?.['sealedBody']).toBeNull();
    expect(rows.find((one) => one['subjectHash'] !== null)?.['sealedBody']).not.toBeNull();
  });

  only('a channel with its own cron catches up on its own schedule, never from the sweep', async () => {
    let asked = 0;
    const polled = channelOf('post', { catchUpCron: '* * * * *', catchUp: async () => (asked += 1) });
    const swept = channelOf('texts', { catchUp: async () => (asked += 100) });
    core = createInboundCore({ meta: handle.meta, secret: SECRET, channels: [polled, swept], store, files, now: () => clock, enqueue: async () => undefined });
    await core.sweep();
    expect(asked).toBe(100);
    expect(await core.catchUp('post')).toBe(true);
    expect(asked).toBe(101);
    expect(await core.catchUp('nowhere')).toBe(false);
    const failing = createInboundCore({ meta: handle.meta, secret: SECRET, channels: [channelOf('post', { catchUpCron: '* * * * *', catchUp: async () => Promise.reject(new Error('down')) })], store, now: () => clock });
    expect(await failing.catchUp('post')).toBe(false);
  });

  only('the wiring gives such a channel a schedule, which queues its catch-up only while it has a source', async () => {
    let connected = false;
    const wiring = createInboundWiring({ meta: handle.meta, secret: SECRET, now: () => clock });
    wiring.addChannel(channelOf('post', { catchUpCron: '* * * * *', hasSource: async () => connected, catchUp: async () => undefined }));
    wiring.addChannel(channelOf('texts', { catchUp: async () => undefined }));
    const schedules: { name: string; cron: string; run: () => Promise<{ id: string } | null> }[] = [];
    wiring.registerSchedules((name, cron, run) => schedules.push({ name, cron, run }), (input) => jobsRepo(handle.meta).enqueue(input, clock));
    expect(schedules.map((one) => [one.name, one.cron])).toEqual([
      [INBOUND_SWEEP_SCHEDULE, '*/10 * * * *'],
      [inboundCatchUpSchedule('post'), '* * * * *'],
    ]);
    expect(await schedules[1]!.run()).toBeNull();
    connected = true;
    const job = await schedules[1]!.run();
    expect(await jobsRepo(handle.meta).findById(job!.id)).toMatchObject({ kind: INBOUND_CATCH_UP_JOB, payload: { channel: 'post' } });
    expect(await wiring.enqueueCatchUp('texts')).toBeNull();
    expect((await jobsRepo(handle.meta).findById((await schedules[0]!.run())!.id))?.kind).toBe(INBOUND_SWEEP_JOB);
  });
});
