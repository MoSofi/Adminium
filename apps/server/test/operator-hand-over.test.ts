// SPDX-License-Identifier: MIT
/**
 * The hand-over of a trial started before anybody asked for it (`operator/hand-over.ts`): while it
 * runs, it takes its person's address, preview address, end date, Upgrade page and start prompt. From
 * then on everything answers with the new address and nothing with the old one; a second hand-over is
 * refused; and a boot after a crash comes back as the person's.
 */
import { chmod, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { auditRepo, settingsRepo, type MetaDb } from '@adminium/meta';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { loadCliEnv } from '../src/cli/runtime.js';
import { composeServer, type ComposedServer } from '../src/compose.js';
import { enforceProfile, envSchema, type Env } from '../src/config/env.js';
import { dsnCryptoFromSecret } from '../src/connections/crypto.js';
import { ConnectionManager } from '../src/connections/manager.js';
import { createApplyService } from '../src/llm/apply-service.js';
import { createRunService } from '../src/llm/run-service.js';
import { HAND_OVER_FILE, withHandOver } from '../src/operator/hand-over.js';
import { linkOrigin, PUBLIC_ORIGIN_SETTING } from '../src/security/public-origin.js';
import { makeStore } from './archive.helpers.js';
import { TEST_SECRET } from './helpers.js';

const TOKEN = 'b2'.repeat(32);
const READY = 'ready-1a2b3c4d.try.example.com';
const READY_PREVIEW = 'ready-1a2b3c4d.preview.example.net';
const THEIRS = 'hollis.try.example.com';
const THEIR_PREVIEW = 'hollis.preview.example.net';
const FAR_END = '2098-01-01T00:00:00.000Z';
const END = '2097-05-14T09:30:00.000Z';
const PROMPT = 'A booking page for a dog groomer in Leeds.';

const HAND_OVER = {
  publicOrigin: `https://${THEIRS}`,
  previewOrigin: `https://${THEIR_PREVIEW}`,
  endsAt: END,
  upgradeUrl: 'https://example.com/upgrade',
  startPrompt: PROMPT,
};

let dataDir: string;
const cleanups: (() => Promise<void>)[] = [];
beforeEach(async () => {
  dataDir = await mkdtemp(join(tmpdir(), 'hand-over-'));
});
afterEach(async () => {
  while (cleanups.length > 0) await cleanups.pop()?.();
  await rm(dataDir, { recursive: true, force: true });
});

/** What the operator starts a waiting trial with. */
const waiting = (over: Record<string, string | undefined> = {}): Record<string, string | undefined> => ({
  ADMINIUM_SECRET: TEST_SECRET,
  HOST: '127.0.0.1',
  ADMINIUM_DATA_DIR: dataDir,
  ADMINIUM_TRIAL_MODE: 'on',
  ADMINIUM_TRIAL_HAND_OVER: 'on',
  ADMINIUM_TRIAL_ENDS_AT: FAR_END,
  ADMINIUM_PUBLIC_ORIGIN: `https://${READY}`,
  ADMINIUM_PREVIEW_ORIGIN: `https://${READY_PREVIEW}`,
  ADMINIUM_SETUP_TOKEN: 'a-long-enough-setup-token',
  ADMINIUM_DATABASE_HOSTS: 'pg-trials:5432',
  ADMINIUM_OPERATOR_TOKEN: TOKEN,
  ADMINIUM_OPERATOR_LISTEN: '127.0.0.1:4798',
  ADMINIUM_TRIAL_SMTP_URL: 'smtp://relay:secret@mail.example.com:587',
  ADMINIUM_TRIAL_MAIL_FROM: 'ready@mail.example.com',
  ADMINIUM_TRIAL_MAIL_REPORT_URL: 'https://example.com/report',
  ADMINIUM_OPERATOR_NAME: 'Example',
  ...over,
});

const store = async (): Promise<MetaDb> => {
  const made = await makeStore('sqlite', true);
  cleanups.push(made.destroy);
  return made.meta;
};

/** The whole server as the boot composes it, from `raw` read the way the command reads it. */
async function serve(meta: MetaDb, raw: Record<string, string | undefined>): Promise<{ app: ComposedServer['app']; env: Env }> {
  const env = enforceProfile(envSchema.parse(withHandOver(raw)));
  const runService = createRunService({ meta });
  const composed = await composeServer({
    env,
    metaStore: { meta, url: 'sqlite::test', engine: 'sqlite', source: 'embedded', close: async () => Promise.resolve() },
    manager: new ConnectionManager({ meta, crypto: dsnCryptoFromSecret(TEST_SECRET), metaDsn: null }),
    runService,
    applyService: createApplyService({ meta, runService }),
    allowed: { templates: [], widgets: [], widgetContracts: {} },
    logger: false,
    telemetry: false,
    onMetaRelocated: () => undefined,
    surfaces: [],
  });
  await composed.app.ready();
  cleanups.push(async () => composed.app.close());
  return { app: composed.app, env };
}

const handOver = async (app: ComposedServer['app'], payload: object, token = TOKEN) =>
  app.operatorEndpoint!.server.inject({ method: 'POST', url: '/api/v1/operator/hand-over', headers: { host: '127.0.0.1:4798', authorization: `Bearer ${token}` }, remoteAddress: '10.0.0.9', payload });

/** What a visitor on `host` gets, and what the trial says about itself there. */
const info = async (app: ComposedServer['app'], host: string) => app.inject({ method: 'GET', url: '/api/v1/system/info', headers: { host } });

/** Everything that says an address or the end: all of it `to`'s, none of it `from`'s. */
async function isAt(app: ComposedServer['app'], meta: MetaDb, to: { host: string; preview: string; end: string }, from: { host: string; preview: string }): Promise<void> {
  const mine = await info(app, to.host);
  expect(mine.statusCode).toBe(200);
  expect(mine.body).toContain(to.end);
  expect(mine.body).not.toContain(from.host);
  expect((await info(app, from.host)).statusCode).toBe(421);
  expect((await info(app, from.preview)).statusCode).toBe(421);
  expect((await info(app, to.preview)).statusCode).not.toBe(421);
  expect(app.livePreview).toMatchObject({ origin: `https://${to.preview}`, host: to.preview });
  expect(app.livePreview!.framers).toEqual([`https://${to.host}`]);
  expect(app.operatorHosts!.origin).toBe(`https://${to.host}`);
  expect(await linkOrigin(meta, { protocol: 'https', hostname: 'elsewhere.example' })).toBe(`https://${to.host}`);
  expect(await settingsRepo(meta).get(PUBLIC_ORIGIN_SETTING)).toBe(`https://${to.host}`);
}

const OLD = { host: READY, preview: READY_PREVIEW };
const NEW = { host: THEIRS, preview: THEIR_PREVIEW };

describe('a trial started to be handed over', () => {
  it('answers with the new address everywhere and with the old one nowhere, without a restart', async () => {
    const meta = await store();
    const { app, env } = await serve(meta, waiting());
    await isAt(app, meta, { ...OLD, end: FAR_END }, NEW);
    expect(env.ADMINIUM_DESIGNER_START_PROMPT_B64).toBeUndefined();

    const reply = await handOver(app, HAND_OVER);
    expect(reply.statusCode, reply.body).toBe(200);
    expect(reply.json().data).toMatchObject({ publicOrigin: `https://${THEIRS}`, previewOrigin: `https://${THEIR_PREVIEW}`, endsAt: END });

    await isAt(app, meta, { ...NEW, end: END }, OLD);
    // The person's words reach the Designer's start prompt, and nothing the operator or the log reads.
    expect(env.ADMINIUM_DESIGNER_START_PROMPT_B64).toBe(PROMPT);
    expect(reply.body).not.toContain('groomer');
    const trail = JSON.stringify((await auditRepo(meta).list({ limit: 20 })) as unknown);
    expect(trail).toContain('operator.handed_over');
    expect(trail).toContain(THEIRS);
    expect(trail).not.toContain('groomer');
  });

  it('is handed over once: a second call is refused and changes nothing, also of two at the same moment', async () => {
    const meta = await store();
    const { app } = await serve(meta, waiting());
    const other = { ...HAND_OVER, publicOrigin: 'https://mallory.try.example.com', previewOrigin: 'https://mallory.preview.example.net' };
    const both = await Promise.all([handOver(app, HAND_OVER), handOver(app, other)]);
    expect(both.map((r) => r.statusCode).sort()).toEqual([200, 409]);
    const won = both[0]!.statusCode === 200 ? NEW : { host: 'mallory.try.example.com', preview: 'mallory.preview.example.net' };
    const lost = both[0]!.statusCode === 200 ? { host: 'mallory.try.example.com', preview: 'mallory.preview.example.net' } : NEW;
    const again = await handOver(app, both[0]!.statusCode === 200 ? other : HAND_OVER);
    expect(again.statusCode).toBe(409);
    expect(again.json().error.details).toMatchObject({ reason: 'HANDED_OVER' });
    await isAt(app, meta, { ...won, end: END }, lost);
  });

  it('comes back as the person’s after a crash, and refuses another hand-over then too', async () => {
    const meta = await store();
    const first = await serve(meta, waiting());
    expect((await handOver(first.app, HAND_OVER)).statusCode).toBe(200);
    await first.app.close();

    // The same container again: its environment still says the waiting address.
    const second = await serve(meta, waiting());
    await isAt(second.app, meta, { ...NEW, end: END }, OLD);
    expect(second.env.ADMINIUM_DESIGNER_START_PROMPT_B64).toBe(PROMPT);
    expect(second.env.ADMINIUM_TRIAL_UPGRADE_URL).toBe('https://example.com/upgrade');
    expect((await handOver(second.app, HAND_OVER)).statusCode).toBe(409);
    expect(loadCliEnv(waiting() as NodeJS.ProcessEnv).ADMINIUM_PUBLIC_ORIGIN).toBe(`https://${THEIRS}`);

    // A container the operator made again, with the final values and without the switch: its own environment stands.
    const remade = waiting({ ADMINIUM_TRIAL_HAND_OVER: undefined, ADMINIUM_PUBLIC_ORIGIN: 'https://renamed.try.example.com' });
    expect(loadCliEnv(remade as NodeJS.ProcessEnv).ADMINIUM_PUBLIC_ORIGIN).toBe('https://renamed.try.example.com');
  });

  it('keeps the file to the server’s own user, and leaves nothing half-written beside it', async () => {
    const { app } = await serve(await store(), waiting());
    expect((await handOver(app, HAND_OVER)).statusCode).toBe(200);
    expect((await stat(join(dataDir, HAND_OVER_FILE))).mode & 0o777).toBe(0o600);
    expect((await readdir(dataDir)).filter((name) => name.startsWith(HAND_OVER_FILE))).toEqual([HAND_OVER_FILE]);
    expect(Object.keys((JSON.parse(await readFile(join(dataDir, HAND_OVER_FILE), 'utf8')) as { env: object }).env)).not.toContain('ADMINIUM_SECRET');
  });

  it('takes a start template, and no idea at all', async () => {
    const meta = await store();
    const { app, env } = await serve(meta, waiting());
    const { startPrompt: _, upgradeUrl: __, ...bare } = HAND_OVER;
    expect((await handOver(app, { ...bare, startTemplate: 'template-shop' })).statusCode).toBe(200);
    expect(env.ADMINIUM_DESIGNER_START_PROMPT_B64).toBeUndefined();
    expect(env.ADMINIUM_TRIAL_UPGRADE_URL).toBeUndefined();
    expect(env.ADMINIUM_DESIGNER_START_TEMPLATE).toMatchObject({ key: 'template-shop' });
  });
});

describe('a hand-over that cannot be right', () => {
  it.each([
    ['an address with a path', { publicOrigin: `https://${THEIRS}/admin` }, '/publicOrigin'],
    ['a plain-http address', { publicOrigin: `http://${THEIRS}` }, '/publicOrigin'],
    ['the preview on the public address', { previewOrigin: `https://${THEIRS}` }, '/previewOrigin'],
    ['no preview where the server has one', { previewOrigin: null }, '/previewOrigin'],
    ['an end that has passed', { endsAt: '2020-01-01T00:00:00Z' }, '/endsAt'],
    ['an end without its zone', { endsAt: '2097-05-14T09:30:00' }, '/endsAt'],
    ['an Upgrade page over http', { upgradeUrl: 'http://example.com/upgrade' }, '/upgradeUrl'],
    ['a template that is not a key', { startTemplate: 'shop' }, '/startTemplate'],
  ])('is refused, and the trial still waits: %s', async (_name, over, path) => {
    const meta = await store();
    const { app } = await serve(meta, waiting());
    const reply = await handOver(app, { ...HAND_OVER, ...over });
    expect(reply.statusCode).toBe(422);
    expect(reply.body).toContain(path);
    expect(await readdir(dataDir)).not.toContain(HAND_OVER_FILE);
    await isAt(app, meta, { ...OLD, end: FAR_END }, NEW);
    expect((await handOver(app, HAND_OVER)).statusCode).toBe(200);
  });

  it('is refused without the token, and on a server that does not wait for one', async () => {
    const { app } = await serve(await store(), waiting());
    expect((await handOver(app, HAND_OVER, 'c3'.repeat(32))).statusCode).toBe(401);
    await app.close();
    const plain = await serve(await store(), waiting({ ADMINIUM_TRIAL_HAND_OVER: undefined }));
    expect((await handOver(plain.app, HAND_OVER)).statusCode).toBe(404);
    expect((await info(plain.app, READY)).statusCode).toBe(200);
  });

  it('is not on the public address', async () => {
    const { app } = await serve(await store(), waiting());
    expect((await app.inject({ method: 'POST', url: '/api/v1/operator/hand-over', headers: { host: READY, authorization: `Bearer ${TOKEN}` }, payload: HAND_OVER })).statusCode).toBe(404);
  });
});

describe('the variable and the kept file', () => {
  it('needs the operator endpoint', () => {
    const problems = (over: Record<string, string | undefined>): string => {
      const parsed = envSchema.safeParse(waiting(over));
      return parsed.success ? '' : JSON.stringify(parsed.error.issues);
    };
    expect(problems({})).toBe('');
    expect(problems({ ADMINIUM_OPERATOR_LISTEN: undefined, ADMINIUM_OPERATOR_TOKEN: undefined })).toContain('ADMINIUM_TRIAL_HAND_OVER');
  });

  it('stops the boot when the file is there and cannot be read, instead of starting as nobody’s', async () => {
    const file = join(dataDir, HAND_OVER_FILE);
    await writeFile(file, '{"v":1');
    expect(() => withHandOver(waiting())).toThrow();
    await writeFile(file, '{"v":1,"env":{}}');
    expect(() => withHandOver(waiting())).toThrow(/does not hold a hand-over/);
    await chmod(file, 0o600);
  });
});
