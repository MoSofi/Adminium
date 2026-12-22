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

import { createDemoBackground, type DemoQueue } from '../src/demo/background.js';
import { currentVisitor, runAs, type Visitor } from '../src/demo/context.js';
import { demoFileBytes, demoFileDriver, dropDemoFiles, dropOtherDemoFiles } from '../src/demo/files.js';
import type { FileDriver } from '../src/files/drivers/driver.js';
import { createLocalDriver } from '../src/files/drivers/local.js';

const visitor = (n: number): Visitor => ({ id: n.toString(16).padStart(16, '0'), database: `demo_${String(n)}` });
const [ada, ben] = [visitor(1), visitor(2)];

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
