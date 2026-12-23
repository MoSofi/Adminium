// SPDX-License-Identifier: MIT
/**
 * A public demo's background work and files by themselves: whose queue is
 * looked at, when, and how many at a time (`demo/background.ts`), and which
 * folder a file is read from and written to (`demo/files.ts`).
 */
import { mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Readable } from 'node:stream';

import { newId } from '@adminium/meta';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildServer } from '../src/app.js';
import { createDemoBackground, type DemoQueue } from '../src/demo/background.js';
import { currentVisitor, runAs, type Visitor } from '../src/demo/context.js';
import { demoFileBytes, demoFileDriver, dropDemoFiles, dropOtherDemoFiles } from '../src/demo/files.js';
import { createDemoOutbox, KEPT_MESSAGES } from '../src/demo/outbox.js';
import type { FileDriver } from '../src/files/drivers/driver.js';
import { createLocalDriver } from '../src/files/drivers/local.js';
import { registerJobsAndRealtime } from '../src/jobs/register.js';
import { rbacPlugin } from '../src/plugins/rbac.js';
import type { SmsService } from '../src/sms/service.js';
import { makeEnv } from './helpers.js';
import { makeJobsContext } from './jobs-helpers.js';

const visitor = (n: number): Visitor => ({ id: n.toString(16).padStart(16, '0'), database: `demo_${String(n)}` });
const [ada, ben] = [visitor(1), visitor(2)];

describe('a request that waits for what it queued', () => {
  it('has that visitor’s own queue looked at, and nobody else’s', async () => {
    const { meta } = await makeJobsContext();
    const app = await buildServer({ env: makeEnv(), logger: false, metaDb: meta });
    await app.register(rbacPlugin, { meta });
    const background = createDemoBackground({ about: () => [ada, ben], onError: () => undefined });
    const jobs = await registerJobsAndRealtime(app, { meta, demo: background, resolveUser: () => null, can: () => Promise.resolve(false), startWorker: false, startScheduler: false });
    try {
      jobs.nudge();
      expect([background.known(ada), background.known(ben)]).toEqual([false, false]);
      runAs(ada, () => jobs.nudge());
      expect([background.known(ada), background.known(ben)]).toEqual([true, false]);
    } finally {
      await app.close();
    }
  });
});

describe('a demo’s background work', () => {
  let clock: number;
  let about: Visitor[];
  let errors: string[];
  /** Jobs waiting, by visitor; `later`: when the next is due. */
  let waiting: Map<string, number>;
  let later: Map<string, number>;
  let ran: string[];
  const queue: DemoQueue = {
    runOnce: () => {
      const id = currentVisitor()?.id ?? 'nobody';
      const left = waiting.get(id) ?? 0;
      if (left < 0) return Promise.reject(new Error('its database went'));
      if (left === 0) return Promise.resolve(0);
      waiting.set(id, left - 1);
      ran.push(id);
      return Promise.resolve(1);
    },
    nextDue: () => Promise.resolve(later.get(currentVisitor()?.id ?? '') ?? null),
  };
  const make = () => createDemoBackground({ about: () => about, now: () => clock, onError: (_, what) => void errors.push(what) });

  beforeEach(() => {
    [clock, about, errors, waiting, later, ran] = [1_000, [ada, ben], [], new Map(), new Map(), []];
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] });
  });
  afterEach(() => vi.useRealTimers());

  it('looks at whoever changed something, as them, and leaves the others alone', async () => {
    const background = make();
    background.start(queue);
    waiting = new Map([[ada.id, 2], [ben.id, 1]]);
    background.wake(ada);
    await background.look();
    expect(ran).toEqual([ada.id, ada.id]);
    expect([background.known(ada), background.known(ben)]).toEqual([true, false]);
    waiting.set(ada.id, 1);
    await background.look();
    expect(ran, 'not looked at again without a reason').toHaveLength(2);
  });

  it('comes back when a later job falls due, and only while the visitor is about', async () => {
    const background = make();
    background.start(queue);
    later.set(ada.id, 5_000);
    background.wake(ada);
    await background.look();
    waiting.set(ada.id, 1);
    clock = 4_999;
    await background.look();
    expect(ran).toEqual([]);
    clock = 5_000;
    about = [ben];
    await background.look();
    expect(ran).toEqual([]);
    about = [ada];
    await background.look();
    expect(ran).toEqual([ada.id]);
  });

  it('gives a long queue its turn after everybody else’s', async () => {
    const background = make();
    background.start(queue);
    waiting.set(ada.id, 25);
    background.wake(ada);
    await background.look();
    expect(ran).toHaveLength(20);
    await background.look();
    expect(ran).toHaveLength(25);
  });

  it('a queue that cannot be read is told and tried again, and holds nobody else up', async () => {
    const background = make();
    background.start(queue);
    waiting = new Map([[ada.id, -1], [ben.id, 1]]);
    background.wake(ada);
    background.wake(ben);
    await background.look();
    expect(errors).toHaveLength(1);
    expect(ran).toEqual([ben.id]);
    waiting.set(ada.id, 1);
    await background.look();
    expect(ran).toEqual([ben.id]);
    clock += 30_000;
    await background.look();
    expect(ran).toEqual([ben.id, ada.id]);
  });

  it('works for a few at a time, and a stop waits for them', async () => {
    about = Array.from({ length: 10 }, (_, n) => visitor(n + 1));
    const background = make();
    let [now, most] = [0, 0];
    const gates: (() => void)[] = [];
    const ticked = background.each(async () => {
      now += 1;
      most = Math.max(most, now);
      await new Promise<void>((resolve) => gates.push(resolve));
      now -= 1;
      if (currentVisitor()?.id === ada.id) throw new Error('this one failed');
    });
    let stopped = false;
    await vi.waitFor(() => expect(gates).toHaveLength(4));
    const stop = background.stop().then(() => (stopped = true));
    await Promise.resolve();
    expect(stopped).toBe(false);
    for (let done = 0; done < 10; done += 1) {
      await vi.waitFor(() => expect(gates.length).toBeGreaterThan(0));
      gates.shift()?.();
    }
    await Promise.all([ticked, stop]);
    expect([most, errors.length]).toEqual([4, 1]);
    await background.look();
    expect(ran).toEqual([]);
  });

  it('only the schedules a demo shows fire', () => {
    const background = make();
    expect([background.held('app-outbox-sweep'), background.held('retention-gc'), background.held('one-made-next-year')]).toEqual([false, true, true]);
  });
});

describe('a demo’s files', () => {
  let dir: string;
  let driver: FileDriver;
  let shared: string;
  const [theirs, mine] = [newId('file'), newId('file')];
  const read = async (stream: Readable): Promise<string> => {
    let text = '';
    for await (const part of stream) text += String(part);
    return text;
  };
  const put = async (key: string, text: string) => {
    const path = join(dir, `spool-${key}`);
    await writeFile(path, text);
    await driver.put(key, { path, sizeBytes: text.length, mime: 'text/plain', sha256: '' });
  };

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'demo-files-'));
    shared = join(dir, 'files');
    driver = demoFileDriver(createLocalDriver({ root: shared }), dir);
    await put(theirs, 'of everybody');
  });
  afterEach(() => rm(dir, { recursive: true, force: true }));

  it('a visitor reads everybody’s files and their own, and writes and deletes their own alone', async () => {
    await runAs(ada, async () => {
      await put(mine, 'of Ada');
      expect(await read((await driver.open(mine)).stream)).toBe('of Ada');
      expect(await read((await driver.open(theirs)).stream)).toBe('of everybody');
      expect([await driver.head(mine), await driver.head(theirs), await driver.head(newId('file'))]).toEqual([{ sizeBytes: 6 }, { sizeBytes: 12 }, null]);
      await driver.remove(theirs);
    });
    await runAs(ben, async () => {
      await expect(driver.open(mine)).rejects.toMatchObject({ name: 'FileNotFoundError' });
      expect(await driver.head(mine)).toBeNull();
    });
    await runAs(null, () => driver.remove(theirs));
    expect(await readFile(join(shared, theirs), 'utf8')).toBe('of everybody');
    expect(await demoFileBytes(dir, ada.id)).toBe(6);
    expect(await demoFileBytes(dir, ben.id)).toBe(0);
  });

  it('a folder goes with its visitor, and whatever a stopped server left behind goes at the start', async () => {
    for (const who of [ada, ben]) await runAs(who, () => put(newId('file'), 'x'));
    await dropDemoFiles(dir, ada.id);
    expect(await readdir(join(dir, 'demo'))).toEqual([ben.id]);
    await dropOtherDemoFiles(dir, new Set([ben.id]));
    expect(await readdir(join(dir, 'demo'))).toEqual([ben.id]);
    await dropOtherDemoFiles(dir, new Set());
    expect(await readdir(join(dir, 'demo'))).toEqual([]);
    expect(() => dropDemoFiles(dir, '../files')).toThrow('no demo visitor');
  });
});

describe('a demo’s outbox', () => {
  let dir: string;
  let clock: number;
  beforeEach(async () => {
    [dir, clock] = [await mkdtemp(join(tmpdir(), 'demo-outbox-')), 1_700_000_000_000];
  });
  afterEach(() => rm(dir, { recursive: true, force: true }));
  const make = () => createDemoOutbox(dir, () => (clock += 1));
  const mail = { to: 'a@example.com', subject: 'Your order', html: '<img src="cid:logo">', text: 'Your order' };

  it('keeps a mail with its pictures in it and its files by name', async () => {
    const outbox = make();
    await runAs(ada, () =>
      outbox.transport.send({
        ...mail,
        attachments: [
          { filename: 'logo.png', content: Buffer.from('x'), contentType: 'image/png', cid: 'logo' },
          { filename: 'receipt.pdf', content: Buffer.from('pdf') },
        ],
        calendar: { method: 'REQUEST', content: 'BEGIN:VCALENDAR' },
      }),
    );
    const [kept] = await runAs(ada, () => outbox.list());
    expect(kept).toMatchObject({ kind: 'email', to: 'a@example.com', from: 'Demo <demo@demo.invalid>', html: '<img src="data:image/png;base64,eA==">', files: ['receipt.pdf', 'invite.ics'] });
    expect(await runAs(ben, () => outbox.list())).toEqual([]);
    expect(await runAs(ben, () => outbox.one(kept?.id ?? ''))).toBeNull();
  });

  it('a text is taken as sent, from a number of the demo’s, whatever account the template had', async () => {
    const outbox = make();
    const texts = outbox.texts({ view: () => Promise.reject(new Error('no store')), credentials: () => Promise.reject(new Error('not asked')) } as unknown as SmsService);
    await runAs(ada, async () => {
      expect(await texts.view()).toMatchObject({ keyReadable: true, sender: { kind: 'number' } });
      expect(await texts.credentials()).toBeNull();
      expect(await texts.send({ to: '+14155552671', body: 'Your code is 123456', idempotencyKey: 'k' })).toMatchObject({ outcome: 'accepted', status: 'delivered' });
      expect(await outbox.list()).toMatchObject([{ kind: 'text', to: '+14155552671', text: 'Your code is 123456' }]);
    });
  });

  it('keeps the newest hundred, newest first, and nothing of nobody’s', async () => {
    const outbox = make();
    await runAs(null, () => outbox.transport.send(mail));
    expect(await readdir(dir)).toEqual([]);
    await runAs(ada, async () => {
      for (let n = 0; n < KEPT_MESSAGES + 3; n += 1) await outbox.transport.send({ ...mail, subject: String(n) });
      const all = await outbox.list();
      expect([all.length, all[0]?.subject, all.at(-1)?.subject]).toEqual([KEPT_MESSAGES, String(KEPT_MESSAGES + 2), '3']);
      expect(await outbox.latest()).toEqual({ count: KEPT_MESSAGES, newest: all[0]?.id });
      expect(await outbox.one('../../package')).toBeNull();
    });
  });
});
