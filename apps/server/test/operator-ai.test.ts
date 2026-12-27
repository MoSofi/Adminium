// SPDX-License-Identifier: MIT
/**
 * The operator's own AI with a hard limit, and the Designer's start prompt.
 *
 *  - `ADMINIUM_AI_OPERATOR_BUDGET_TOKENS` is counted at the one place every model call passes (the client, runner and
 *    picture maker `llm/connections.ts` hands out), for every feature on the operator's connection; it survives a
 *    restart and travels with no archive or export.
 *  - `ADMINIUM_AI_OPERATOR_SCOPE=dashboard` holds a Designer turn on the operator's connection to dashboards where things
 *    take effect: the jail, the build, the apply, `add_side` and `use_html_site`, whatever the model is offered. Each guard
 *    both ways: on the person's own key the same turn goes through.
 *  - `ADMINIUM_AI_OPERATOR_ONLY` refuses a typed address for every provider, and a refused saved connection gives way to
 *    the operator's.
 *  - The start prompt runs once, as the first user turn, every question answered no.
 *
 * The model is a small HTTP server on this machine that speaks Ollama's streaming chat, as in `designer-routes.test.ts`.
 */
import { randomBytes } from 'node:crypto';
import { createServer, type Server } from 'node:http';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createProviderClient, createProviderRunner, estimateTokens, PictureError, ProviderError, type PictureMaker, type ProviderConfig } from '@adminium/llm';
import { operatorTalliesRepo, settingsRepo, type MetaDb } from '@adminium/meta';
import { afterAll, afterEach, beforeAll, describe, expect, it, onTestFinished, vi } from 'vitest';

import { createArchive } from '../src/archive/create.js';
import { NEVER_ARCHIVED_TABLES, sanitizeDump } from '../src/archive/policy.js';
import { composeServer, type ComposedServer } from '../src/compose.js';
import { gateTools } from '../src/designer/declarative.js';
import { createEventLog } from '../src/designer/events.js';
import { createJail, JailError } from '../src/designer/jail.js';
import { enterScope, heldRefusal, outsideReachRefusal, publicReach, reachRefusal, recordApplied, releaseHold } from '../src/designer/operator-scope.js';
import { SCOPE_REACH, scopeTools } from '../src/designer/scope-gate.js';
import type { DesignerSession } from '../src/designer/session-store.js';
import type { DesignerTool, ToolContext } from '../src/designer/tool-types.js';
import { DESIGNER_TOOL_NAMES } from '../src/designer/tool-types.js';
import { exportZip } from '../src/export/zip-service.js';
import { useSites } from '../src/sites/document.js';
import { createAiEnv } from '../src/llm/ai-env.js';
import { createAiConnections } from '../src/llm/connections.js';
import { AI_TOKENS_TALLY, createOperatorAiMeter, OperatorAiUsedUpError, operatorAiRules, PICTURE_TOKENS, USED_UP_MESSAGE, USED_UP_MESSAGE_HERE, usedUpMessage } from '../src/llm/operator-ai.js';
import { createApplyService } from '../src/llm/apply-service.js';
import { createRunService } from '../src/llm/run-service.js';
import type { MetaStoreHandle } from '../src/meta/store.js';
import { operatorAiTokensUsed } from '../src/operator/counters.js';
import { starterParts } from '../src/project/apps/scaffold-app.js';
import { buildProject, rebuildApps } from '../src/project/build.js';
import { writeLlmConfig } from '../src/routes/llm/config-service.js';
import { trialPolicy } from '../src/trial/policy.js';
import { APP_VERSION } from '../src/version.js';
import { asProject, canBuildSides } from './app-project-helpers.js';
import { AVAILABLE, CRYPTO, makeStore, SECRET, SIGNING, type EngineName } from './archive.helpers.js';
import { makeInstall, type Install } from './project-fixtures.js';
import { makeEnv } from './helpers.js';

// ── a model on this machine ──────────────────────────────────────────────────

let model: Server;
let modelUrl: string;
type ScriptStep = () => { text: string } | { calls: { name: string; arguments: Record<string, unknown> }[] };
let script: ScriptStep[] = [];
/** Each request to the model: its messages (the system prompt first) and the tools it was offered. */
let asked: { messages: { role: string; content?: string }[]; tools: string[] }[] = [];
/** What each reply reports it used, in and out. */
const USED = { in: 50, out: 5 };
/** Reply with what was sent as its input, counted as the server estimates it, in place of {@link USED}'s fixed 50. */
let honestUsage = false;

beforeAll(async () => {
  model = createServer((request, response) => {
    let body = '';
    request.on('data', (chunk: Buffer) => {
      body += chunk.toString('utf8');
    });
    request.on('end', () => {
      if (request.url === '/api/tags') {
        response.end(JSON.stringify({ models: [{ name: 'fake', model: 'fake' }] }));
        return;
      }
      const sent = JSON.parse(body) as { messages: { role: string; content?: string }[]; tools?: { function: { name: string } }[] };
      const line = (value: unknown): void => {
        response.write(`${JSON.stringify(value)}\n`);
      };
      const done = { model: 'fake', done: true, done_reason: 'stop', prompt_eval_count: honestUsage ? Math.ceil(JSON.stringify(sent.messages).length / 3.6) : USED.in, eval_count: USED.out, message: { role: 'assistant', content: '' } };
      // The build check a new session makes: call `echo`, then answer once the result is back.
      if (sent.tools?.some((tool) => tool.function.name === 'echo') === true) {
        line(
          sent.messages.some((message) => message.role === 'tool')
            ? { model: 'fake', done: false, message: { role: 'assistant', content: 'done' } }
            : { model: 'fake', done: false, message: { role: 'assistant', content: '', tool_calls: [{ function: { name: 'echo', arguments: { word: 'adminium' } } }] } },
        );
        line(done);
        response.end();
        return;
      }
      asked.push({ messages: sent.messages, tools: (sent.tools ?? []).map((tool) => tool.function.name) });
      const made = script.shift()?.() ?? { text: 'Done.' };
      line('calls' in made ? { model: 'fake', done: false, message: { role: 'assistant', content: '', tool_calls: made.calls.map((call) => ({ function: call })) } } : { model: 'fake', done: false, message: { role: 'assistant', content: made.text } });
      line(done);
      response.end();
    });
  });
  await new Promise<void>((resolve) => model.listen(0, '127.0.0.1', resolve));
  modelUrl = `http://127.0.0.1:${String((model.address() as AddressInfo).port)}`;
});
afterAll(async () => {
  await new Promise<void>((resolve) => model.close(() => resolve()));
});

describe('the used-up words', () => {
  it('name the trial, with its Upgrade, in trial mode, and this installation on any other server', () => {
    const env = { ADMINIUM_AI_OPERATOR_ONLY: false, ADMINIUM_AI_OPERATOR_SCOPE: undefined, ADMINIUM_AI_OPERATOR_BUDGET_TOKENS: 1000 };
    expect(usedUpMessage(operatorAiRules({ ...env, ADMINIUM_TRIAL_MODE: true }).trial === true)).toBe(USED_UP_MESSAGE);
    expect(USED_UP_MESSAGE).toContain('this trial');
    const elsewhere = usedUpMessage(operatorAiRules({ ...env, ADMINIUM_TRIAL_MODE: false }).trial === true);
    expect(elsewhere).toBe(USED_UP_MESSAGE_HERE);
    expect(elsewhere).not.toMatch(/trial|Upgrade/);
  });
});

// ── the budget, at the client ────────────────────────────────────────────────

const OPERATOR_ENV = { ADMINIUM_AI_OPENAI_API_KEY: 'sk-operator-test', ADMINIUM_AI_GOOGLE_API_KEY: 'g-operator-test', ADMINIUM_AI_MODEL: 'openai/gpt-test' };
const PLAIN_KEYS = { encrypt: (value: string) => value, decrypt: (value: string) => value };

// A migrated MySQL store takes most of half a minute to make.
describe.each((['sqlite', 'postgres', 'mysql'] as EngineName[]).filter((engine) => AVAILABLE[engine]))('the operator’s AI budget [%s]', { timeout: 120_000 }, (engine) => {
  let meta: MetaDb;
  let destroy: () => Promise<void> = async () => undefined;
  afterEach(async () => {
    await destroy();
  });

  /** Connections as a server has them, with every call answered by fakes that report what they used. */
  async function connections(budget: number | undefined, opts: { counted?: boolean } = {}) {
    const rules = operatorAiRules(makeEnv(budget === undefined ? (opts.counted === false ? {} : { ADMINIUM_AI_OPERATOR_ONLY: 'on' }) : { ADMINIUM_AI_OPERATOR_BUDGET_TOKENS: String(budget) }));
    const meter = createOperatorAiMeter(meta, rules);
    await meter.open();
    const calls: string[] = [];
    const made = createAiConnections({
      settings: settingsRepo(meta),
      keyCrypto: PLAIN_KEYS,
      aiEnv: createAiEnv({ root: null, fromEnvironment: OPERATOR_ENV }),
      networkFeatures: true,
      production: false,
      resolve: async () => ['93.184.216.34'],
      operatorAi: meter,
      createClient: (config: ProviderConfig) => ({
        id: config.provider,
        listModels: async () => [],
        test: async () => ({ ok: true as const, model: 'm', latencyMs: 1 }),
        complete: async () => (calls.push(`complete:${config.apiKey ?? ''}`), { text: 'an answer', usage: { inputTokens: 30, outputTokens: 10 } }),
        transcribe: async () => (calls.push('transcribe'), { text: 'four words were said', seconds: 3 }),
      }),
      createRunner: (config: ProviderConfig) => ({
        id: config.provider,
        run: async (req) => (calls.push(`run:${String(req.maxTokens)}`), { blocks: [{ type: 'text' as const, text: 'ok' }], stop: 'end' as const, malformed: [], usage: { inputTokens: 70, outputTokens: 30 } }),
      }),
      createPictureMaker: (kind): PictureMaker => ({
        kind,
        listModels: async () => [],
        make: async (req) => (calls.push('picture'), { pictures: Array.from({ length: req.count }, () => ({ bytes: new Uint8Array([1]), type: 'image/png' as const, width: 1, height: 1 })), dropped: 0, refused: 0 }),
      }),
    });
    return { made, meter, calls };
  }

  async function ownKeySaved(): Promise<void> {
    await settingsRepo(meta).set('llm.provider', 'anthropic', { updatedBy: null });
    await settingsRepo(meta).set('llm.apiKey', 'sk-own', { updatedBy: null });
    await settingsRepo(meta).set('llm.model', 'claude-test', { updatedBy: null });
  }

  it('counts every feature on the operator’s connection, and nothing on the person’s own key', async () => {
    ({ meta, destroy } = await makeStore(engine, true));
    const { made, calls } = await connections(1_000_000);
    expect(await operatorAiTokensUsed(meta)).toBe(0);

    // The Designer's runner, the page assistant's complete(), voice, and a picture made with Gemini's key.
    const runner = await made.runner('env:openai', 'gpt-test');
    await runner.runner.run({ system: 's', messages: [], tools: [], model: 'gpt-test', maxTokens: 1000 });
    const assistant = await made.client('env:openai');
    await assistant.client.complete({ system: 's', messages: [{ role: 'user', content: 'hi' }], model: 'gpt-test', maxTokens: 100, temperature: 0 });
    await assistant.client.transcribe!({ audio: new Uint8Array(10), mime: 'audio/webm' });
    const maker = await made.pictureMaker('google', 'gemini-3.1-flash-image');
    await maker.maker.make({ prompt: 'a loaf', model: 'gemini-3.1-flash-image', shape: 'square', count: 2 });
    const used = (await operatorAiTokensUsed(meta)) ?? 0;
    // 100 for the run, 40 for the answer, three seconds of speech and its words, two pictures and their words.
    expect(used).toBeGreaterThanOrEqual(100 + 40 + 30 + 2 * PICTURE_TOKENS);
    expect(used).toBeLessThan(100 + 40 + 30 + 2 * PICTURE_TOKENS + 20);
    expect(calls).toEqual(['run:1000', 'complete:sk-operator-test', 'transcribe', 'picture']);

    // The person's own key, saved in Settings → AI: not the operator's, not counted.
    await ownKeySaved();
    expect(made.isOperator('database')).toBe(false);
    expect(made.isOperator('env:openai')).toBe(true);
    expect(made.isOperator('google')).toBe(true);
    const own = await made.client('database');
    await own.client.complete({ system: 's', messages: [], model: 'claude-test', maxTokens: 100, temperature: 0 });
    expect(await operatorAiTokensUsed(meta)).toBe(used);
  });

  it('refuses the next call past the budget, for every feature, holds a reply to what is left, and survives a restart', async () => {
    ({ meta, destroy } = await makeStore(engine, true));
    const first = await connections(150);
    const runner = await first.made.runner('env:openai', 'gpt-test');
    await runner.runner.run({ system: 's', messages: [], tools: [], model: 'gpt-test', maxTokens: 1000 });
    // Each reply may use no more than is left after its input (2 tokens, as estimated): 148, then 48.
    await runner.runner.run({ system: 's', messages: [], tools: [], model: 'gpt-test', maxTokens: 1000 });
    expect(first.calls).toEqual(['run:148', 'run:48']);
    expect(await operatorAiTokensUsed(meta)).toBe(200);

    // A restart: a new meter over the same store reads what was spent.
    const again = await connections(150);
    const assistant = await again.made.client('env:openai');
    await expect(assistant.client.complete({ system: 's', messages: [], model: 'gpt-test', maxTokens: 100, temperature: 0 })).rejects.toBeInstanceOf(OperatorAiUsedUpError);
    // Not a trial: the words name this installation, with no Upgrade.
    await expect(assistant.client.transcribe!({ audio: new Uint8Array(10), mime: 'audio/webm' })).rejects.toThrow(USED_UP_MESSAGE_HERE);
    await expect((await again.made.runner('env:openai', 'gpt-test')).runner.run({ system: 's', messages: [], tools: [], model: 'gpt-test', maxTokens: 10 })).rejects.toBeInstanceOf(OperatorAiUsedUpError);
    const maker = await again.made.pictureMaker('google', 'gemini-3.1-flash-image');
    await expect(maker.maker.make({ prompt: 'a loaf', model: 'm', shape: 'square', count: 1 })).rejects.toBeInstanceOf(PictureError);
    expect(again.calls).toEqual([]);

    // The person's own key goes on.
    await ownKeySaved();
    await (await again.made.client('database')).client.complete({ system: 's', messages: [], model: 'claude-test', maxTokens: 100, temperature: 0 });
    expect(again.calls).toEqual(['complete:sk-own']);
  });

  /** A model that reports what it was sent as the estimate has it, and answers with all it was allowed. */
  const honest = (meter: ReturnType<typeof createOperatorAiMeter>) =>
    meter.runner({
      id: 'openai',
      run: async (req) => {
        await new Promise((resolve) => setTimeout(resolve, 20));
        return { blocks: [], stop: 'end' as const, malformed: [], usage: { inputTokens: estimateTokens(req.system) + estimateTokens(JSON.stringify(req.messages)), outputTokens: req.maxTokens } };
      },
    });

  it('calls at once never pass the line together: each reserves its input and its most in one step', async () => {
    ({ meta, destroy } = await makeStore(engine, true));
    const meter = createOperatorAiMeter(meta, operatorAiRules(makeEnv({ ADMINIUM_AI_OPERATOR_BUDGET_TOKENS: '1000' })));
    await meter.open();
    // Twenty Designer-sized asks at once, each for more than the whole budget: the first takes what is left, the rest are refused.
    const system = 'x'.repeat(2000);
    const results = await Promise.allSettled(Array.from({ length: 20 }, () => honest(meter).run({ system, messages: [], tools: [], model: 'm', maxTokens: 4000 })));
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(1);
    expect(results.filter((result) => result.status === 'rejected').every((result) => (result as PromiseRejectedResult).reason instanceof OperatorAiUsedUpError)).toBe(true);
    expect(await operatorAiTokensUsed(meta)).toBe(1000);
  });

  it('of calls at once, only those whose reservation fits run, and the spend stays within the budget', async () => {
    ({ meta, destroy } = await makeStore(engine, true));
    const meter = createOperatorAiMeter(meta, operatorAiRules(makeEnv({ ADMINIUM_AI_OPERATOR_BUDGET_TOKENS: '1000' })));
    await meter.open();
    // Each asks for 100 in (as estimated) and up to 200 out: 300 reserved. Three fit whole; the fourth gets the last
    // 100 for its input and nothing to answer with, so it is refused; so are the rest.
    const system = 'x'.repeat(356);
    expect(estimateTokens(system) + estimateTokens('[]')).toBe(100);
    const results = await Promise.allSettled(Array.from({ length: 10 }, () => honest(meter).run({ system, messages: [], tools: [], model: 'm', maxTokens: 200 })));
    expect(results.filter((result) => result.status === 'fulfilled')).toHaveLength(3);
    expect(await operatorAiTokensUsed(meta)).toBe(900);
    // What is left is used whole by one call that fits its input: its answer is held to the rest.
    const last = honest(meter);
    await last.run({ system: 'x'.repeat(38), messages: [], tools: [], model: 'm', maxTokens: 200 });
    expect(await operatorAiTokensUsed(meta)).toBe(1000);
    await expect(last.run({ system: 's', messages: [], tools: [], model: 'm', maxTokens: 10 })).rejects.toBeInstanceOf(OperatorAiUsedUpError);
  });

  it('a stopped or failed call is counted for what reached the model; one that reached none is not', async () => {
    ({ meta, destroy } = await makeStore(engine, true));
    const meter = createOperatorAiMeter(meta, operatorAiRules(makeEnv({ ADMINIUM_AI_OPERATOR_BUDGET_TOKENS: '100000' })));
    await meter.open();
    const system = 'x'.repeat(400);
    const stopped = (events: { type: 'text'; delta: string }[] | 'tool') =>
      meter.runner({
        id: 'openai',
        run: async (req) => {
          if (events === 'tool') req.onEvent?.({ type: 'tool_call', id: 'c1', name: 'write_file' });
          else for (const event of events) req.onEvent?.(event);
          throw new ProviderError({ provider: 'openai', code: 'aborted', message: 'the run was stopped' });
        },
      });
    const run = (runner: ReturnType<typeof stopped>) => runner.run({ system, messages: [], tools: [], model: 'm', maxTokens: 2000 }).catch(() => undefined);
    await run(stopped([]));
    const input = (await operatorAiTokensUsed(meta)) ?? 0;
    expect(input).toBeGreaterThan(50);
    await run(stopped([{ type: 'text', delta: 'y'.repeat(400) }]));
    expect(await operatorAiTokensUsed(meta)).toBeGreaterThan(input * 2 + 50);
    const before = (await operatorAiTokensUsed(meta)) ?? 0;
    // A tool call had begun: its arguments do not stream, so all the reply could have been is counted.
    await run(stopped('tool'));
    expect(await operatorAiTokensUsed(meta)).toBe(before + input + 2000);
    // Refused before any model ran (no connection, a 401, a 429): nothing.
    const refused = meter.runner({ id: 'openai', run: async () => Promise.reject(new ProviderError({ provider: 'openai', code: 'network', message: 'refused' })) });
    await run(refused);
    expect(await operatorAiTokensUsed(meta)).toBe(before + input + 2000);
  });

  it('counts nothing where no operator variable is set', async () => {
    ({ meta, destroy } = await makeStore(engine, true));
    const { made } = await connections(undefined, { counted: false });
    await (await made.client('env:openai')).client.complete({ system: 's', messages: [], model: 'gpt-test', maxTokens: 100, temperature: 0 });
    expect(await operatorAiTokensUsed(meta)).toBeNull();
  });

  it('travels with no archive and no export, and a restore never writes it', async () => {
    ({ meta, destroy } = await makeStore(engine, true));
    await operatorTalliesRepo(meta).add(AI_TOKENS_TALLY, 987_654_321);
    expect(NEVER_ARCHIVED_TABLES).toContain('adminium_operator_tallies');
    const dir = mkdtempSync(join(tmpdir(), 'adminium-operator-ai-'));
    try {
      mkdirSync(join(dir, 'data'));
      for (const kind of ['full', 'export'] as const) {
        const archive = join(dir, `archive-${kind}.zip`);
        const created = await createArchive({ meta, outPath: archive, dataDir: join(dir, 'data'), projectRoot: null, kind, secret: SECRET, dsnCrypto: CRYPTO, signing: SIGNING });
        expect(JSON.stringify(created.manifest)).not.toContain('adminium_operator_tallies');
        const tables = new Map([['adminium_operator_tallies', { columns: ['name', 'amount', 'changed_at'], kinds: {}, rows: [[AI_TOKENS_TALLY, 0, 1]] }]]);
        expect(sanitizeDump(tables as never, { kind, dialect: 'sqlite' }).droppedTables).toContain('adminium_operator_tallies');
        expect(tables.size).toBe(0);
      }
      const bundle = await exportZip({ meta, outPath: join(dir, 'bundle.zip'), dataDir: join(dir, 'data') });
      expect(readFileSync(bundle.path).includes(Buffer.from('987654321'))).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
    expect(await operatorAiTokensUsed(meta)).toBe(987_654_321);
  });
});

// ── operator only: the typed address, and the saved connection that gives way ──

describe('ADMINIUM_AI_OPERATOR_ONLY', () => {
  it('refuses a typed llm.baseUrl for every provider, and only with the variable set', async () => {
    const store = await makeStore('sqlite', true);
    try {
      const settings = settingsRepo(store.meta);
      for (const provider of ['anthropic', 'openai', 'openai-compatible', 'ollama'] as const) {
        const body = { provider, model: 'm', baseUrl: 'https://models.example.test/v1' };
        await expect(writeLlmConfig(settings, PLAIN_KEYS, body as never, { updatedBy: null, at: 1, policy: trialPolicy(makeEnv({ ADMINIUM_AI_OPERATOR_ONLY: 'on' })) })).rejects.toThrow(/operator/i);
        await writeLlmConfig(settings, PLAIN_KEYS, body as never, { updatedBy: null, at: 1, policy: trialPolicy(makeEnv()) });
      }
    } finally {
      await store.destroy();
    }
  });

  it('a saved connection the operator refuses gives way to the operator’s for every feature', async () => {
    const store = await makeStore('sqlite', true);
    try {
      const settings = settingsRepo(store.meta);
      await settings.set('llm.provider', 'ollama', { updatedBy: null });
      await settings.set('llm.baseUrl', 'http://10.0.0.5:11434', { updatedBy: null });
      await settings.set('llm.model', 'own', { updatedBy: null });
      const made = (env: Record<string, string>) =>
        createAiConnections({
          settings,
          keyCrypto: PLAIN_KEYS,
          aiEnv: createAiEnv({ root: null, fromEnvironment: OPERATOR_ENV }),
          networkFeatures: true,
          production: false,
          policy: trialPolicy(makeEnv(env)),
          createClient: createProviderClient,
          createRunner: createProviderRunner,
        });
      expect((await made({ ADMINIUM_AI_OPERATOR_ONLY: 'on' }).default())?.connection.id).toBe('env:openai');
      expect((await made({}).default())?.connection.id).toBe('database');
    } finally {
      await store.destroy();
    }
  });

  it('refuses Adminium’s managed AI, saved or saving: it is not the person’s own key', async () => {
    const store = await makeStore('sqlite', true);
    try {
      const settings = settingsRepo(store.meta);
      const body = { provider: 'adminium-managed', model: 'm' };
      await expect(writeLlmConfig(settings, PLAIN_KEYS, body as never, { updatedBy: null, at: 1, policy: trialPolicy(makeEnv({ ADMINIUM_AI_OPERATOR_ONLY: 'on' })) })).rejects.toMatchObject({ code: 'OFF_BY_OPERATOR', details: { question: 'customAiProviders' } });
      await writeLlmConfig(settings, PLAIN_KEYS, body as never, { updatedBy: null, at: 1, policy: trialPolicy(makeEnv()) });
      // Saved before the variable was set: the operator's own connection is used in its place.
      const made = (env: Record<string, string>) =>
        createAiConnections({
          settings,
          keyCrypto: PLAIN_KEYS,
          aiEnv: createAiEnv({ root: null, fromEnvironment: OPERATOR_ENV }),
          networkFeatures: true,
          production: false,
          policy: trialPolicy(makeEnv(env)),
          createClient: createProviderClient,
          createRunner: createProviderRunner,
        });
      expect((await made({ ADMINIUM_AI_OPERATOR_ONLY: 'on' }).default())?.connection.id).toBe('env:openai');
      expect((await made({}).default())?.connection.id).toBe('database');
    } finally {
      await store.destroy();
    }
  });
});

// ── the dashboard scope, tool by tool ────────────────────────────────────────

describe('every Designer tool is listed with what it may reach on the operator’s AI', () => {
  it('the table names exactly the tools the Designer has', () => {
    expect(Object.keys(SCOPE_REACH).sort()).toEqual([...DESIGNER_TOOL_NAMES].sort());
  });

  it('a tool the table does not name is refused whole in a scoped turn, and runs in any other', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'adminium-scope-'));
    try {
      let ran = 0;
      const unknown: DesignerTool = { name: 'publish_everything', description: '', inputSchema: { type: 'object' }, running: () => '', run: async () => ((ran += 1), { content: 'ran', label: 'Ran' }) };
      const [gated] = gateTools(scopeTools(dir, 'repairs', [unknown]));
      const signal = new AbortController().signal;
      const ask = async () => ({ type: 'question' as const, text: 'no' });
      const ctx: ToolContext = { session: { id: 'ds_x', appKey: 'repairs' } as DesignerSession, turn: 1, signal, ask, handle: { turn: 1, by: { id: null, label: 'x' }, signal, ask, events: createEventLog({ lastSeq: 0, append: () => undefined, publish: () => undefined }) } };
      expect(await gated!.run({}, ctx)).toMatchObject({ content: 'ran' });
      const scope = enterScope(dir, 'repairs');
      expect(await gated!.run({}, ctx)).toMatchObject({ isError: true, facts: { operator: 'operator-ai-scope' } });
      expect(scope.tripped()).toBe(true);
      scope.end();
      expect(ran).toBe(1);

      // The doors that are customer-facing whatever they are given, and add_side by the side it is asked for.
      const named = (name: string): DesignerTool => ({ ...unknown, name });
      const [site, side] = scopeTools(dir, 'repairs', [named('use_html_site'), named('add_side')]);
      const again = enterScope(dir, 'repairs');
      expect(await site!.run({}, ctx)).toMatchObject({ isError: true, facts: { operator: 'operator-ai-scope' } });
      expect(await side!.run({ side: 'customer' }, ctx)).toMatchObject({ isError: true });
      expect(await side!.run({ side: 'staff' }, ctx)).toMatchObject({ content: 'ran' });
      again.end();
      expect(await site!.run({}, ctx)).toMatchObject({ content: 'ran' });
      expect(ran).toBe(3);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('the jail refuses customer, phone and site folders only in a scoped turn', () => {
    const dir = mkdtempSync(join(tmpdir(), 'adminium-scope-'));
    try {
      mkdirSync(join(dir, 'apps', 'repairs'), { recursive: true });
      const jail = createJail(dir, 'repairs');
      const paths = ['apps/repairs/customer/src/App.tsx', 'apps/repairs/mobile/App.tsx', 'apps/repairs/staff/src/site/index.css', 'apps/repairs/site/site.json', 'apps/repairs/site/pictures/spots.json'];
      const scope = enterScope(dir, 'repairs');
      for (const path of paths) expect(() => jail.write(path, 'x'), path).toThrow(JailError);
      expect(scope.tripped()).toBe(true);
      // Dashboard work goes on.
      jail.write('apps/repairs/manifest/tables/jobs.json', '{}');
      scope.end();
      for (const path of paths) jail.write(path, 'x');
      expect(existsSync(join(dir, 'apps', 'repairs', 'customer', 'src', 'App.tsx'))).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('what an app reaches of the public: a side, a public entry, a form, mail, a pay page, a site', () => {
    const dir = mkdtempSync(join(tmpdir(), 'adminium-scope-'));
    try {
      const parts = join(dir, 'apps', 'repairs', 'manifest');
      mkdirSync(parts, { recursive: true });
      const bare = (): void => writeFileSync(join(parts, 'app.json'), JSON.stringify({ kind: 'app', key: 'repairs', frontends: [{ side: 'staff', kind: 'spa' }] }));
      bare();
      const scope = enterScope(dir, 'repairs');
      expect(reachRefusal(dir, 'repairs')).toBeNull();
      const grows: [string, unknown][] = [
        ['app.json', { kind: 'app', key: 'repairs', frontends: [{ side: 'staff', kind: 'spa' }, { side: 'customer', kind: 'spa' }] }],
        ['access.json', { publicAccess: [{ table: 'jobs', methods: ['GET'], select: ['id'] }] }],
        ['access.json', { publicAccess: [{ key: 'forms', table: 'jobs', methods: ['POST'], writable: ['note'] }] }],
        ['emails.json', { outbox: { table: 'mail' } }],
        ['emails.json', { textTemplates: [{ key: 'repairs-ready', name: 'Ready', locales: { 'en-US': { body: 'Your repair is ready.' } } }] }],
        ['saved.json', { payments: { links: [] } }],
        // A rule's text goes to a number the row holds: never staff.
        ['automations.json', [{ key: 'ready', graph: { nodes: [{ id: 'a', kind: 'action', action: { kind: 'text', templateKey: 'repairs-ready', to: { kind: 'field', column: 'phone' } } }] } }]],
      ];
      for (const [file, content] of grows) {
        writeFileSync(join(parts, file), JSON.stringify(content));
        expect(reachRefusal(dir, 'repairs'), file).not.toBeNull();
        if (file !== 'app.json') rmSync(join(parts, file));
        bare();
        expect(reachRefusal(dir, 'repairs'), `${file} taken back`).toBeNull();
      }
      mkdirSync(join(dir, 'apps', 'repairs', 'staff', 'src', 'site'), { recursive: true });
      expect(publicReach(dir, 'repairs').has('site:staff')).toBe(true);
      expect(reachRefusal(dir, 'repairs')).not.toBeNull();
      scope.end();
      expect(reachRefusal(dir, 'repairs')).toBeNull();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('a site is public reach: its working copy and its published one, each its own mark', () => {
    const dir = mkdtempSync(join(tmpdir(), 'adminium-scope-'));
    try {
      const app = join(dir, 'apps', 'repairs');
      mkdirSync(join(app, 'manifest'), { recursive: true });
      writeFileSync(join(app, 'manifest', 'app.json'), JSON.stringify({ kind: 'app', key: 'repairs', frontends: [{ side: 'staff', kind: 'none' }] }));
      // An empty site folder draws nothing.
      mkdirSync(join(app, 'site', '.published'), { recursive: true });
      expect([...publicReach(dir, 'repairs')].filter((mark) => mark.startsWith('site:'))).toEqual([]);
      const scope = enterScope(dir, 'repairs');
      writeFileSync(join(app, 'site', 'site.json'), '{}');
      expect(publicReach(dir, 'repairs').has('site:document')).toBe(true);
      expect(reachRefusal(dir, 'repairs')).toContain('site:document');
      scope.end();
      // The person's own start of it is kept, as an apply is: what is published next is new again.
      recordApplied(dir, 'repairs');
      const next = enterScope(dir, 'repairs');
      expect(reachRefusal(dir, 'repairs')).toBeNull();
      writeFileSync(join(app, 'site', '.published', 'site.json'), '{}');
      expect(reachRefusal(dir, 'repairs')).toContain('site:published');
      next.end();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('what a scoped turn may keep reaching is the app’s at its last apply', () => {
  const bareApp = (dir: string): string => {
    const parts = join(dir, 'apps', 'repairs', 'manifest');
    mkdirSync(parts, { recursive: true });
    writeFileSync(join(parts, 'app.json'), JSON.stringify({ kind: 'app', key: 'repairs', frontends: [{ side: 'staff', kind: 'spa' }] }));
    return parts;
  };

  it('a second turn does not take what the first was refused as given; the build is held until an apply on the person’s own key', () => {
    const dir = mkdtempSync(join(tmpdir(), 'adminium-scope-'));
    try {
      const parts = bareApp(dir);
      const first = enterScope(dir, 'repairs');
      writeFileSync(join(parts, 'access.json'), JSON.stringify({ publicAccess: [{ table: 'jobs', methods: ['GET'], select: ['id'] }] }));
      expect(reachRefusal(dir, 'repairs')).not.toBeNull();
      first.end();
      // The file stays for the person to carry on with their own key; nothing builds it meanwhile.
      expect(heldRefusal(dir, 'repairs')).not.toBeNull();
      const second = enterScope(dir, 'repairs');
      expect(reachRefusal(dir, 'repairs')).not.toBeNull();
      second.end();
      // A person's own action in the session (a save, a style, pictures) is held the same.
      expect(outsideReachRefusal(dir, 'repairs')).not.toBeNull();
      // On the person's own key: the hold is let go, and once applied the entry is what a scoped turn may keep.
      releaseHold(dir, 'repairs');
      expect(heldRefusal(dir, 'repairs')).toBeNull();
      recordApplied(dir, 'repairs');
      const third = enterScope(dir, 'repairs');
      expect(reachRefusal(dir, 'repairs')).toBeNull();
      third.end();
      expect(outsideReachRefusal(dir, 'repairs')).toBeNull();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('an app a turn names (its folder moved) began bare, in this turn and the next', () => {
    const dir = mkdtempSync(join(tmpdir(), 'adminium-scope-'));
    try {
      bareApp(dir);
      const first = enterScope(dir, 'repairs');
      const parts = join(dir, 'apps', 'repair-desk', 'manifest');
      mkdirSync(parts, { recursive: true });
      writeFileSync(join(parts, 'app.json'), JSON.stringify({ kind: 'app', key: 'repair-desk', frontends: [{ side: 'staff', kind: 'spa' }] }));
      writeFileSync(join(parts, 'access.json'), JSON.stringify({ publicAccess: [{ table: 'jobs', methods: ['GET'], select: ['id'] }] }));
      expect(reachRefusal(dir, 'repair-desk')).not.toBeNull();
      first.end();
      const next = enterScope(dir, 'repair-desk');
      expect(reachRefusal(dir, 'repair-desk')).not.toBeNull();
      next.end();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('widening an entry is new reach, whatever part of it; taking a column away is not', () => {
    const dir = mkdtempSync(join(tmpdir(), 'adminium-scope-'));
    try {
      const parts = bareApp(dir);
      // Built and applied earlier on the person's own key: customers read their own jobs, published ones only.
      const before = { table: 'jobs', methods: ['GET'], select: ['id', 'title'], claimedBy: { table: 'customers', column: 'customer_id' }, filters: [{ column: 'published', eq: true }] };
      const mail = { emailTemplates: [{ key: 'ready', subject: 'Ready' }], outbox: { table: 'mail', kinds: ['ready'] } };
      const rule = (to: unknown) => ({ automations: [{ key: 'tell', name: 'Tell', enabled: true, trigger: { kind: 'record' }, graph: { nodes: [{ id: 'a', action: { kind: 'email', templateKey: 'ready', to } }] } }] });
      const write = (entry: unknown, extra: Record<string, unknown> = {}): void => {
        const { automations, ...rest } = extra;
        writeFileSync(join(parts, 'access.json'), JSON.stringify({ publicAccess: [entry] }));
        writeFileSync(join(parts, 'emails.json'), JSON.stringify({ ...mail, ...rest }));
        if (automations !== undefined) writeFileSync(join(parts, 'automations.json'), JSON.stringify(automations));
      };
      write(before, rule({ kind: 'staff', column: 'owner' }));
      recordApplied(dir, 'repairs');
      const scope = enterScope(dir, 'repairs');
      const widened: [string, unknown, Record<string, unknown>][] = [
        ['every row, not only the customer’s own, and unpublished too', { table: 'jobs', methods: ['GET'], select: ['id', 'title'] }, {}],
        ['every column', { ...before, select: undefined }, {}],
        ['public uploads and files', { ...before, uploads: ['photo'], files: ['contract'] }, {}],
        ['a share link', { ...before, shareLink: 'token' }, {}],
        ['another kind of mail in the outbox', before, { outbox: { table: 'mail', kinds: ['ready', 'offer'] } }],
        ['a template’s words', before, { emailTemplates: [{ key: 'ready', subject: 'Click here' }] }],
        ['an automation’s mail to the record’s own address', before, rule({ kind: 'field', column: 'email' })],
      ];
      for (const [what, entry, extra] of widened) {
        write(entry, { ...rule({ kind: 'staff', column: 'owner' }), ...extra });
        expect(reachRefusal(dir, 'repairs'), what).not.toBeNull();
      }
      // Narrower is never stopped, and staff mail is a dashboard's.
      write({ ...before, select: ['id'] }, rule({ kind: 'listed', table: 'watchers' }));
      expect(reachRefusal(dir, 'repairs')).toBeNull();
      scope.end();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

// ── a whole server ───────────────────────────────────────────────────────────

let composed: ComposedServer | undefined;
let root: string | undefined;
let install: Install | null = null;
afterEach(async () => {
  await composed?.app.close();
  composed = undefined;
  await install?.close();
  install = null;
  root = undefined;
  script = [];
  asked = [];
  honestUsage = false;
});

const DESIGN_PORT = 4802;
const HOST = `127.0.0.1:${String(DESIGN_PORT)}`;

interface Client {
  meta: MetaDb;
  cookie: string;
  call: (method: 'GET' | 'POST' | 'PATCH' | 'PUT', url: string, payload?: unknown) => Promise<{ status: number; body: Record<string, unknown> }>;
}

const memoryStore = (meta: MetaDb): MetaStoreHandle => ({ meta, url: 'sqlite::memory:', engine: 'sqlite', source: 'embedded', close: async () => Promise.resolve() });

async function compose(meta: MetaDb, environment: Record<string, string>): Promise<ComposedServer> {
  const runService = createRunService({ meta });
  const made = await composeServer({
    env: makeEnv({ HOST: '127.0.0.1', ADMINIUM_AI_OLLAMA_BASE_URL: modelUrl, ADMINIUM_AI_MODEL: 'ollama/fake', ...environment }),
    metaStore: memoryStore(meta),
    manager: install!.manager,
    runService,
    applyService: createApplyService({ meta, runService }),
    allowed: { templates: [], widgets: [], widgetContracts: {} },
    logger: false,
    telemetry: false,
    onMetaRelocated: () => undefined,
    project: { root: root!, mode: 'dev', log: () => undefined, warn: () => undefined, databases: ['main'] },
    designer: { mode: 'local' as const, token: 'a'.repeat(64), port: DESIGN_PORT },
    designerBundler: () => true,
  });
  await made.app.ready();
  return made;
}

async function server(environment: Record<string, string>): Promise<Client> {
  install = await makeInstall();
  root = asProject(install.dir);
  await buildProject({ root, configFile: join(root, 'adminium.config.ts') }, { version: APP_VERSION });
  composed = await compose(install.meta, environment);
  const setup = await composed.app.inject({ method: 'POST', url: '/api/v1/setup/super-admin', headers: { host: HOST }, payload: { email: 'owner@example.test', password: 'a-long-enough-test-password-1!', name: 'Owner' } });
  expect(setup.statusCode, setup.body).toBe(201);
  const cookie = String(setup.headers['set-cookie']).split(';')[0] ?? '';
  return {
    meta: install.meta,
    cookie,
    call: async (method, url, payload) => {
      const res = await composed!.app.inject({ method, url, headers: { host: HOST, cookie }, ...(payload === undefined ? {} : { payload: payload as Record<string, unknown> }) });
      return { status: res.statusCode, body: (res.body === '' ? {} : res.json()) as Record<string, unknown> };
    },
  };
}

type EventRow = { seq: number; kind: string; outcome?: string; card?: unknown; tool?: string; state?: string; stage?: string; value?: unknown; text?: string; delta?: string };
async function finishedTurn(client: Client, sessionId: string, turn = 1): Promise<EventRow[]> {
  let events: EventRow[] = [];
  await vi.waitFor(
    async () => {
      events = (await client.call('GET', `/api/v1/designer/sessions/${sessionId}/events-since?after=0`)).body['events'] as EventRow[];
      expect(events.filter((event) => event.kind === 'turn-finished')).toHaveLength(turn);
    },
    { timeout: 30_000, interval: 100 },
  );
  return events;
}

const SCOPED = { ADMINIUM_AI_OPERATOR_SCOPE: 'dashboard' };
const cardOf = (events: EventRow[]): unknown => events.find((event) => event.kind === 'operator-ai')?.card ?? null;
/** The starter's parts, as a model would write them: the bare app given its table, page and grants. */
const writesStarter =
  (key: string): ScriptStep =>
  () => ({
    calls: Object.entries(starterParts({ key, name: 'Repair desk', sides: [], version: APP_VERSION }))
      .filter(([file]) => file !== 'manifest/app.json')
      .map(([file, value]) => ({ name: 'write_file', arguments: { path: `apps/${key}/${file}`, content: JSON.stringify(value, null, 2) } })),
  });

/** The person's own key: a connection saved in Settings → AI, to the same model. */
async function ownKey(client: Client): Promise<void> {
  const settings = settingsRepo(client.meta);
  await settings.set('llm.provider', 'ollama', { updatedBy: null });
  await settings.set('llm.baseUrl', modelUrl, { updatedBy: null });
  await settings.set('llm.model', 'fake', { updatedBy: null });
}

async function turn(client: Client, connectionId: string, steps: ScriptStep[], text = 'Make me a repair desk.'): Promise<{ session: { id: string; appKey: string; target: string }; events: EventRow[] }> {
  script = steps;
  const created = await client.call('POST', '/api/v1/designer/sessions', { name: 'Repair desk', target: 'web', connectionId, model: 'fake', text });
  expect(created.status, JSON.stringify(created.body)).toBe(201);
  const session = created.body['session'] as { id: string; appKey: string; target: string };
  return { session, events: await finishedTurn(client, session.id) };
}

describe.skipIf(!canBuildSides)('a Designer turn on the operator’s AI', { timeout: 120_000 }, () => {
  it('writes no customer side by hand, and ends with the card, never the model’s words; on the person’s own key it is written', async () => {
    const write = (key: string) => ({ name: 'write_file', arguments: { path: `apps/${key}/customer/src/App.tsx`, content: 'export default function App() { return null; }' } });
    const client = await server(SCOPED);
    const scoped = await turn(client, 'env:ollama', [() => ({ calls: [write('repair-desk')] }), () => ({ text: 'I have built your customer site.' })], 'now make the customer ordering site');
    expect(scoped.session.target).toBe('dashboard');
    expect(existsSync(join(root!, 'apps', 'repair-desk', 'customer'))).toBe(false);
    expect(cardOf(scoped.events)).toBe('scope');
    // The model was asked once: the refusal is the card's to say, never the model's.
    expect(asked).toHaveLength(1);
    expect(JSON.stringify(scoped.events)).not.toContain('built your customer site');
    // What it was told: dashboards only, the card's tool, and no "call add_side first".
    const system = asked[0]!.messages[0]!.content ?? '';
    expect(system).toContain('needs_own_ai_key');
    expect(system).not.toContain('call add_side ("staff" or "customer") first');
    expect(asked[0]!.tools).toContain('needs_own_ai_key');

    // The person's own key: the same request writes the file.
    asked = [];
    await ownKey(client);
    const own = await turn(client, 'database', [() => ({ calls: [write('repair-desk-2')] })]);
    expect(own.session.target).toBe('web');
    expect(existsSync(join(root!, 'apps', 'repair-desk-2', 'customer', 'src', 'App.tsx'))).toBe(true);
    expect(cardOf(own.events)).toBeNull();
    expect(asked[0]!.messages[0]!.content ?? '').toContain('call add_side ("staff" or "customer") first');
    expect(asked[0]!.tools).not.toContain('needs_own_ai_key');
  });

  it('a site session is let through on the operator’s AI: no card, no free file to write, and the blank site applies', async () => {
    const client = await server({ ...SCOPED, ADMINIUM_EXPERIMENTAL_SITES: 'on' });
    onTestFinished(() => {
      useSites(false);
    });
    const screen = { name: 'write_file', arguments: { path: 'apps/rosa-flowers/customer/src/App.tsx', content: 'export default function App() { return null; }' } };
    script = [() => ({ calls: [screen] }), () => ({ calls: [{ name: 'apply_app', arguments: {} }] }), () => ({ text: 'Your site is ready to change.' })];
    const created = await client.call('POST', '/api/v1/designer/sessions', { kind: 'site', site: { name: 'Rosa Flowers' }, target: 'web', connectionId: 'env:ollama', model: 'fake', text: 'A site for my flower shop.' });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const session = created.body['session'] as { id: string };
    expect(created.body['session']).toMatchObject({ kind: 'site', site: { appKey: 'rosa-flowers' }, appKey: 'rosa-flowers', target: 'web', createdApp: true });
    // The person's own start is kept as the reach a turn may keep.
    expect(readFileSync(join(root!, '.adminium', 'designer', 'applied', 'rosa-flowers.reach.json'), 'utf8')).toContain('site:document');
    const events = await finishedTurn(client, session.id);
    expect(cardOf(events)).toBeNull();
    for (const tool of ['write_file', 'edit_file', 'add_side', 'needs_own_ai_key']) expect(asked[0]!.tools).not.toContain(tool);
    expect(asked[0]!.tools).toContain('apply_app');
    expect(existsSync(join(root!, 'apps', 'rosa-flowers', 'customer'))).toBe(false);
    expect(events.some((event) => event.kind === 'apply' && event.state === 'installed')).toBe(true);
    expect(events.at(-1)).toMatchObject({ outcome: 'done' });
  });

  it('a site’s canvas and the Designer write one document: its reads, its save, the events, and a turn that changes only the document', async () => {
    const client = await server({ ADMINIUM_EXPERIMENTAL_SITES: 'on' });
    onTestFinished(() => {
      useSites(false);
    });
    script = [() => ({ calls: [{ name: 'apply_app', arguments: {} }] }), () => ({ text: 'Your site is ready.' })];
    const created = await client.call('POST', '/api/v1/designer/sessions', { kind: 'site', site: { name: 'Rosa Flowers' }, target: 'web', connectionId: 'env:ollama', model: 'fake', text: 'A site for my flower shop.' });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const id = (created.body['session'] as { id: string }).id;
    const base = `/api/v1/designer/sessions/${id}`;
    await finishedTurn(client, id);
    const all = async () => (await client.call('GET', `${base}/events-since?after=0`)).body['events'] as (EventRow & Record<string, unknown>)[];

    // The working copy and the revision a save names; never published yet.
    const site = await client.call('GET', `${base}/site`);
    expect(site.status, JSON.stringify(site.body)).toBe(200);
    const rev = site.body['rev'] as number;
    expect(site.body).toMatchObject({ rev, published: null, document: { rev, home: 'home' } });

    // The person's burst: a stale one is a conflict naming the revision now, and nothing is written.
    const ops = [{ op: 'word', language: 'en', key: 'hero.title', value: 'Fresh flowers, every morning' }];
    const stale = await client.call('POST', `${base}/site/ops`, { baseRev: rev - 1, ops });
    expect(stale.status).toBe(409);
    expect(stale.body).toMatchObject({ error: { details: { reason: 'SITE_REV', rev } } });
    const bad = await client.call('POST', `${base}/site/ops`, { baseRev: rev, ops: [{ op: 'remove', target: { node: 'nowhere' } }] });
    expect(bad.status).toBe(409);
    expect(bad.body).toMatchObject({ error: { details: { reason: 'SITE_GONE', rev, op: 0 } } });
    expect((await client.call('POST', `${base}/site/ops`, { baseRev: rev, ops: [] })).status).toBe(422);
    const saved = await client.call('POST', `${base}/site/ops`, { baseRev: rev, ops });
    expect(saved.status, JSON.stringify(saved.body)).toBe(200);
    expect(saved.body).toMatchObject({ rev: rev + 1, applied: ops, version: { n: expect.any(Number), name: expect.stringMatching(/· Changed on the canvas$/) } });
    expect(saved.body['inverse']).toEqual([{ op: 'word', language: 'en', key: 'hero.title', value: expect.any(String) }]);
    // Told to the session's pages as the person's, with no mark; no build, no apply.
    const mine = (await all()).filter((event) => event.kind === 'site-ops');
    expect(mine).toHaveLength(1);
    expect(mine[0]).toMatchObject({ kind: 'site-ops', rev: rev + 1, ops, by: 'person', version: saved.body['version'] });
    expect(mine[0]).not.toHaveProperty('ai');

    // What the person selected, worded by the server from its own copy; only on a site, only what is there.
    const gone = await client.call('POST', `${base}/turns`, { text: 'make this bigger', selected: { page: 'home', node: 'nowhere' } });
    expect(gone.status).toBe(422);
    expect(gone.body).toMatchObject({ error: { details: { reason: 'TURN_SELECTED', selected: 'gone' } } });
    expect((await client.call('POST', `${base}/turns`, { text: 'x', selected: { page: 'elsewhere', node: null } })).status).toBe(422);
    const other = await client.call('POST', '/api/v1/designer/sessions', { name: 'Repair desk', target: 'web', connectionId: 'env:ollama', model: 'fake' });
    expect(other.status, JSON.stringify(other.body)).toBe(201);
    const notSite = await client.call('POST', `/api/v1/designer/sessions/${(other.body['session'] as { id: string }).id}/turns`, { text: 'x', selected: { page: 'home', node: null } });
    expect(notSite.status).toBe(422);
    expect(notSite.body).toMatchObject({ error: { details: { reason: 'TURN_SELECTED', selected: 'not-a-site' } } });

    // A turn that changes only the document: marked as the Designer's, saved as a version, neither built nor applied.
    asked = [];
    script = [() => ({ calls: [{ name: 'set_words', arguments: { words: { 'hero.lead': 'Picked at dawn' } } }] }), () => ({ text: 'Changed.' })];
    const second = await client.call('POST', `${base}/turns`, { text: 'Say when they are picked.', selected: { page: 'home', node: 'hero-lead' } });
    expect(second.status, JSON.stringify(second.body)).toBe(202);
    await finishedTurn(client, id, 2);
    const turnTwo = (await all()).filter((event) => event['turn'] === 2);
    expect(turnTwo.find((event) => event.kind === 'turn-started')).toMatchObject({ selected: { page: 'home', node: 'hero-lead' } });
    expect(JSON.stringify(asked[0]!.messages.at(-1))).toContain('The person is talking about the text \\"hero-lead\\" on the page \\"home\\"');
    expect(turnTwo.find((event) => event.kind === 'site-ops')).toMatchObject({ rev: rev + 2, ai: true });
    expect(turnTwo.some((event) => event.kind === 'version')).toBe(true);
    expect(turnTwo.filter((event) => event.kind === 'build' || event.kind === 'apply')).toEqual([]);
    expect(turnTwo.at(-1)).toMatchObject({ outcome: 'done' });
    expect((await client.call('GET', `${base}/site`)).body['rev']).toBe(rev + 2);

    // A site entry's rows: an entry the site does not have is unknown; one not applied yet is a conflict.
    expect(await client.call('GET', `${base}/site/rows?entry=messages`)).toMatchObject({ status: 404, body: { error: { details: { reason: 'SITE_ENTRY' } } } });
    const parts = join(root!, 'apps', 'rosa-flowers', 'manifest');
    writeFileSync(join(parts, 'tables', 'dishes.json'), JSON.stringify({ ref: 'dishes', label: { 'en-US': 'Dish' }, columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'name', type: 'text', maxLength: 80, rules: { personal: false } }, { ref: 'note', type: 'text', maxLength: 80, nullable: true, rules: { personal: false } }] }));
    const access = JSON.parse(readFileSync(join(parts, 'access.json'), 'utf8')) as { publicAccess: unknown[] };
    writeFileSync(join(parts, 'access.json'), JSON.stringify({ ...access, publicAccess: [...access.publicAccess, { table: 'dishes', key: 'site', methods: ['GET'], select: ['name'] }] }));
    expect(await client.call('GET', `${base}/site/rows?entry=dishes`)).toMatchObject({ status: 409, body: { error: { details: { reason: 'SITE_UNAPPLIED' } } } });
    // (Its rows once applied, on every engine: `sites-staff-rows.test.ts`. A site entry applies from the release that reserves its key.)
    expect((await client.call('GET', `${base}/site/rows?entry=dishes&limit=51`)).status).toBe(422);
  });

  it('a site is published from its working copy once nothing stops it, and no version restore changes what visitors get', async () => {
    // The operator's events on: a Publish is a public page changed (queued; nobody listens at the address).
    const client = await server({ ADMINIUM_EXPERIMENTAL_SITES: 'on', ADMINIUM_OPERATOR_TOKEN: randomBytes(32).toString('hex'), ADMINIUM_OPERATOR_EVENTS_URL: 'http://127.0.0.1:9/events' });
    onTestFinished(() => {
      useSites(false);
    });
    script = [() => ({ calls: [{ name: 'apply_app', arguments: {} }] }), () => ({ text: 'Your site is ready.' })];
    const created = await client.call('POST', '/api/v1/designer/sessions', { kind: 'site', site: { name: 'Rosa Flowers' }, target: 'web', connectionId: 'env:ollama', model: 'fake', text: 'A site for my flower shop.' });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const id = (created.body['session'] as { id: string }).id;
    const base = `/api/v1/designer/sessions/${id}`;
    await finishedTurn(client, id);
    const dir = join(root!, 'apps', 'rosa-flowers', 'site');
    const published = join(dir, '.published', 'site.json');
    const rev = (await client.call('GET', `${base}/site`)).body['rev'] as number;

    // What the canvas saw: taken for a site's session, in its shape only.
    const report = { rev, page: 'home', frame: 'phone', theme: 'light', lang: '', findings: [{ level: 'should-fix', code: 'overflow', node: 'hero-title', words: 'The heading runs out of its box.' }] };
    expect((await client.call('PUT', `${base}/site/rendered`, report)).status).toBe(204);
    expect((await client.call('PUT', `${base}/site/rendered`, { ...report, findings: [{ ...report.findings[0], code: 'video' }] })).status).toBe(422);
    expect((await client.call('PUT', `${base}/site/rendered`, { ...report, extra: true })).status).toBe(422);
    const app = await client.call('POST', '/api/v1/designer/sessions', { name: 'Repair desk', target: 'web', connectionId: 'env:ollama', model: 'fake' });
    const appBase = `/api/v1/designer/sessions/${(app.body['session'] as { id: string }).id}`;
    expect(await client.call('PUT', `${appBase}/site/rendered`, report)).toMatchObject({ status: 409, body: { error: { details: { reason: 'NOT_A_SITE' } } } });
    expect(await client.call('POST', `${appBase}/site/publish`, { rev: 1 })).toMatchObject({ status: 409, body: { error: { details: { reason: 'NOT_A_SITE' } } } });
    // The next turn reads it, after the site, as data.
    asked = [];
    script = [() => ({ text: 'Noted.' })];
    expect((await client.call('POST', `${base}/turns`, { text: 'How does it look on a phone?' })).status).toBe(202);
    await finishedTurn(client, id, 2);
    expect(JSON.stringify(asked[0]!.messages[0])).toContain('===== What the canvas saw =====');
    expect(JSON.stringify(asked[0]!.messages[0])).toContain('- should-fix [overflow] on \\"hero-title\\": The heading runs out of its box.');

    // Nothing published yet: the canvas's "Preview as visitor" has nothing to show.
    expect(await client.call('GET', `${base}/site/published`)).toMatchObject({ status: 404, body: { error: { details: { reason: 'SITE_UNPUBLISHED' } } } });
    expect(await client.call('GET', `${appBase}/site/published`)).toMatchObject({ status: 409, body: { error: { details: { reason: 'NOT_A_SITE' } } } });
    // A stale revision: a conflict naming the one there is now, and nothing published.
    expect(await client.call('POST', `${base}/site/publish`, { rev: rev - 1 })).toMatchObject({ status: 409, body: { error: { details: { reason: 'SITE_REV', rev } } } });
    // What stops it: here, a form on an app made for a release before the one that serves a site's forms.
    const appJson = join(root!, 'apps', 'rosa-flowers', 'manifest', 'app.json');
    const made = JSON.parse(readFileSync(appJson, 'utf8')) as { compatibility: { minAdminiumVersion: string } };
    writeFileSync(appJson, `${JSON.stringify({ ...made, compatibility: { ...made.compatibility, minAdminiumVersion: '0.3.94' } }, null, 2)}\n`);
    const blocked = await client.call('POST', `${base}/site/publish`, { rev });
    expect(blocked.status, JSON.stringify(blocked.body)).toBe(422);
    expect(blocked.body).toMatchObject({ error: { details: { reason: 'SITE_CHECK', rev, blocking: [{ code: 'release', where: 'app.json' }] } } });
    expect(existsSync(published)).toBe(false);

    // Without the form, nothing stops it: the working copy becomes what visitors get, and the pages are told.
    const ops = [
      { op: 'remove', target: { node: 'hero-action' } },
      { op: 'remove', target: { node: 'contact-form' } },
    ];
    const saved = await client.call('POST', `${base}/site/ops`, { baseRev: rev, ops });
    expect(saved.status, JSON.stringify(saved.body)).toBe(200);
    const done = await client.call('POST', `${base}/site/publish`, { rev: rev + 1 });
    expect(done.status, JSON.stringify(done.body)).toBe(200);
    expect(done.body).toEqual({ published: { rev: rev + 1 } });
    expect(readFileSync(published, 'utf8')).toBe(readFileSync(join(dir, 'site.json'), 'utf8'));
    expect((await client.call('GET', `${base}/site`)).body['published']).toEqual({ rev: rev + 1 });
    // What visitors get, as the door reads it, and when it was published: kept beside it, not a file's time.
    const shown = await client.call('GET', `${base}/site/published`);
    expect(shown.status, JSON.stringify(shown.body)).toBe(200);
    expect(shown.body).toMatchObject({ rev: rev + 1, document: { rev: rev + 1 } });
    expect(shown.body['document']).toEqual(JSON.parse(readFileSync(published, 'utf8')));
    const at = shown.body['at'] as string;
    expect(new Date(at).toISOString()).toBe(at);
    expect(Math.abs(Date.parse(at) - Date.now())).toBeLessThan(60_000);
    const told = ((await client.call('GET', `${base}/events-since?after=0`)).body['events'] as EventRow[]).filter((event) => event.kind === 'site-published');
    expect(told).toEqual([expect.objectContaining({ kind: 'site-published', rev: rev + 1 })]);
    // At this computer's address (the preview's name) its maker sees it before any stranger can: not on the Designer's own name.
    const here = (host: string) => composed!.app.inject({ method: 'GET', url: '/x/sites/api/rosa-flowers/site', headers: { host } });
    expect((await here(`localhost:${String(DESIGN_PORT)}`)).json()).toMatchObject({ state: 'live', document: { rev: rev + 1 } });
    expect((await here(HOST)).statusCode).toBe(404);
    // "Your apps" knows it as a site, and continues it in its site session.
    expect((await client.call('GET', '/api/v1/designer/sessions')).body['apps']).toContainEqual(expect.objectContaining({ key: 'rosa-flowers', site: true, sessionId: id }));
    // The site door serves the new copy, to strangers this server says it reaches.
    await settingsRepo(client.meta).set('system.publicOrigin', 'https://rosa.example.com', { updatedBy: null });
    const door = await composed!.app.inject({ method: 'GET', url: '/x/sites/api/rosa-flowers/site', headers: { host: HOST } });
    expect(door.statusCode, door.body).toBe(200);
    expect(door.json()).toMatchObject({ state: 'live', document: { rev: rev + 1 } });
    // The operator is told a public page changed: the site, by its app.
    await vi.waitFor(
      async () => {
        const jobs = await client.meta.db.selectFrom('adminium_jobs').select('payload').where('kind', '=', 'operator.event').execute();
        const payloads = jobs.map((job) => (typeof job.payload === 'string' ? JSON.parse(job.payload) : job.payload) as { type: string; item?: unknown });
        expect(payloads).toContainEqual(expect.objectContaining({ type: 'public-page.changed', item: { kind: 'site', appKey: 'rosa-flowers' } }));
      },
      { timeout: 15_000, interval: 100 },
    );

    // A change after it, then back to a version before it: the working copy goes back, the published copy never.
    const before = readFileSync(published, 'utf8');
    const later = await client.call('POST', `${base}/site/ops`, { baseRev: rev + 1, ops: [{ op: 'word', language: 'en', key: 'hero.title', value: 'Closed for the summer' }] });
    expect(later.status, JSON.stringify(later.body)).toBe(200);
    const versions = (await client.call('GET', `${base}/versions`)).body['versions'] as { n: number; name: string }[];
    expect(versions.length).toBeGreaterThan(1);
    const restored = await client.call('POST', `${base}/versions/1/restore`, { record: true });
    expect(restored.status, JSON.stringify(restored.body)).toBe(200);
    expect(readFileSync(join(dir, 'site.json'), 'utf8')).not.toContain('Closed for the summer');
    expect(readFileSync(published, 'utf8')).toBe(before);
    expect((await client.call('GET', `${base}/site/published`)).body).toMatchObject({ rev: rev + 1, at });
    // A copy published before the time was kept, or put there by other means: the same copy, its time unknown.
    rmSync(join(dir, '.published', 'published.json'));
    expect((await client.call('GET', `${base}/site/published`)).body).toMatchObject({ rev: rev + 1, at: null });
    const again = await composed!.app.inject({ method: 'GET', url: '/x/sites/api/rosa-flowers/site', headers: { host: HOST } });
    expect(again.json()).toMatchObject({ state: 'live', document: { rev: rev + 1 } });
  });

  it('a form writing into a table with no entry is refused with the step that fixes it, which the canvas takes as the person', async () => {
    const client = await server({ ADMINIUM_EXPERIMENTAL_SITES: 'on' });
    onTestFinished(() => {
      useSites(false);
    });
    script = [() => ({ calls: [{ name: 'apply_app', arguments: {} }] }), () => ({ text: 'Your site is ready.' })];
    const created = await client.call('POST', '/api/v1/designer/sessions', { kind: 'site', site: { name: 'Rosa Flowers' }, target: 'web', connectionId: 'env:ollama', model: 'fake', text: 'A site for my flower shop.' });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const id = (created.body['session'] as { id: string }).id;
    const base = `/api/v1/designer/sessions/${id}`;
    await finishedTurn(client, id);
    const rev = (await client.call('GET', `${base}/site`)).body['rev'] as number;
    const parts = join(root!, 'apps', 'rosa-flowers', 'manifest');
    writeFileSync(join(parts, 'tables', 'bookings.json'), JSON.stringify({ ref: 'bookings', label: { 'en-US': 'Booking' }, columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'name', type: 'text', maxLength: 80 }, { ref: 'phone', type: 'text', maxLength: 32, rules: { validation: { format: 'phone' } } }, { ref: 'day', type: 'date' }] }));
    const booking = { id: 'book', kind: 'form', entry: 'bookings', fields: [{ column: 'name', label: 'contact.name', kind: 'text', required: true }, { column: 'phone', label: 'contact.email', kind: 'tel', required: true }, { column: 'day', label: 'contact.message', kind: 'date' }], submit: 'contact.send', done: 'contact.done' };
    expect((await client.call('POST', `${base}/site/ops`, { baseRev: rev, ops: [{ op: 'insert', into: { node: 'contact' }, index: 0, item: booking }] })).status).toBe(200);
    const unwritten = await client.call('POST', `${base}/site/publish`, { rev: rev + 1 });
    expect(unwritten.status, JSON.stringify(unwritten.body)).toBe(422);
    const fix = (unwritten.body['error'] as { details: { blocking: { where: string; fix?: unknown }[] } }).details.blocking.find((finding) => finding.where === 'book')?.fix;
    expect(fix).toEqual({ kind: 'form-entry', table: 'bookings', writable: ['name', 'phone', 'day'], requires: ['name', 'phone'] });
    expect((await client.call('POST', `${base}/site/form-entry`, { table: 'nowhere', writable: ['name'] })).status).toBe(404);
    expect((await client.call('POST', `${base}/site/form-entry`, { table: 'bookings', writable: ['id'] })).status).toBe(422);
    const { kind: _kind, ...asked } = fix as { kind: string };
    const entered = await client.call('POST', `${base}/site/form-entry`, asked);
    expect(entered.status, JSON.stringify(entered.body)).toBe(200);
    expect(entered.body).toMatchObject({ applied: true });
    expect((JSON.parse(readFileSync(join(parts, 'access.json'), 'utf8')) as { publicAccess: { table: string; key: string }[] }).publicAccess.map((entry) => `${entry.table}:${entry.key}`)).toContain('bookings:forms');
    const done = await client.call('POST', `${base}/site/publish`, { rev: rev + 1 });
    expect(done.status, JSON.stringify(done.body)).toBe(200);
  });

  it('a site session is refused plainly on a server without sites', async () => {
    const client = await server({ ADMINIUM_EXPERIMENTAL_SITES: 'off' });
    const created = await client.call('POST', '/api/v1/designer/sessions', { kind: 'site', site: { name: 'Rosa Flowers' }, target: 'web', connectionId: 'env:ollama', model: 'fake' });
    expect(created.status).toBe(422);
    expect(JSON.stringify(created.body)).toContain('SITES_OFF');
    expect(existsSync(join(root!, 'apps', 'rosa-flowers'))).toBe(false);
  });

  it('without the variable, a turn on the operator’s connection writes a customer side as any turn does', async () => {
    const client = await server({});
    const write = { name: 'write_file', arguments: { path: 'apps/repair-desk/customer/src/App.tsx', content: 'export default function App() { return null; }' } };
    const { session, events } = await turn(client, 'env:ollama', [() => ({ calls: [write] })], 'now make the customer ordering site');
    expect(session.target).toBe('web');
    expect(existsSync(join(root!, 'apps', 'repair-desk', 'customer', 'src', 'App.tsx'))).toBe(true);
    expect(cardOf(events)).toBeNull();
    expect(asked[0]!.tools).not.toContain('needs_own_ai_key');
  });

  it('add_side for customers or the phone is refused at its door; the card’s own tool ends the turn', async () => {
    const client = await server(SCOPED);
    for (const call of [{ name: 'add_side', arguments: { side: 'customer' } }, { name: 'add_side', arguments: { side: 'mobile' } }, { name: 'needs_own_ai_key', arguments: {} }]) {
      asked = [];
      const { events } = await turn(client, 'env:ollama', [() => ({ calls: [call] })]);
      expect(cardOf(events), call.name).toBe('scope');
      expect(events.find((event) => event.kind === 'step' && event.state === 'failed')?.tool).toBe(call.name);
      expect(asked).toHaveLength(1);
    }
  });

  it('a manifest that opens the app to the public is neither built nor applied, whichever tool wrote it; on the person’s own key it is', async () => {
    const client = await server(SCOPED);
    const access = (key: string) => ({ name: 'write_file', arguments: { path: `apps/${key}/manifest/access.json`, content: JSON.stringify({ publicAccess: [{ table: 'items', methods: ['GET'], select: ['id', 'title'] }] }) } });
    for (const tool of ['build_sides', 'apply_app']) {
      const { session, events } = await turn(client, 'env:ollama', [writesStarter('repair-desk'), () => ({ calls: [access('repair-desk')] }), () => ({ calls: [{ name: tool, arguments: {} }] })]);
      expect(cardOf(events), tool).toBe('scope');
      expect(events.some((event) => event.kind === 'apply' && event.state === 'installed'), tool).toBe(false);
      const apps = (await client.call('GET', '/api/v1/apps')).body['apps'] as { key: string }[] | undefined;
      expect((apps ?? []).some((app) => app.key === session.appKey), tool).toBe(false);
      rmSync(join(root!, 'apps', session.appKey), { recursive: true, force: true });
    }
    // Dashboard work on the same connection is applied as ever.
    const dashboard = await turn(client, 'env:ollama', [writesStarter('repair-desk')]);
    expect(cardOf(dashboard.events)).toBeNull();
    expect(dashboard.events.find((event) => event.kind === 'apply')).toMatchObject({ state: 'installed' });
    // On the person's own key, the public entry is applied.
    await ownKey(client);
    const own = await turn(client, 'database', [writesStarter('repair-desk-2'), () => ({ calls: [access('repair-desk-2')] }), () => ({ calls: [{ name: 'apply_app', arguments: {} }] })]);
    expect(cardOf(own.events)).toBeNull();
    expect(own.events.some((event) => event.kind === 'apply' && event.state === 'installed')).toBe(true);
  });

  it('a public entry a refused turn left is applied by no later turn, no save and no restart’s build; on the person’s own key it is', async () => {
    const client = await server(SCOPED);
    const access = (key: string) => ({ name: 'write_file', arguments: { path: `apps/${key}/manifest/access.json`, content: JSON.stringify({ publicAccess: [{ table: 'items', methods: ['GET'], select: ['id', 'title'] }] }) } });
    const first = await turn(client, 'env:ollama', [writesStarter('repair-desk'), () => ({ calls: [access('repair-desk')] })]);
    const key = first.session.appKey;
    expect(cardOf(first.events)).toBe('scope');
    // Left on disk, for the person to carry on with their own key.
    expect(existsSync(join(root!, 'apps', key, 'manifest', 'access.json'))).toBe(true);

    // A second turn on the same connection changes nothing customer-facing: the entry is still refused.
    script = [() => ({ text: 'Done.' })];
    expect((await client.call('POST', `/api/v1/designer/sessions/${first.session.id}/turns`, { text: 'rename the dashboard title please' })).status).toBe(202);
    const second = await finishedTurn(client, first.session.id, 2);
    expect(second.filter((event) => event.kind === 'apply').some((event) => event.state === 'installed' || event.state === 'applied')).toBe(false);
    expect(cardOf(second.filter((event) => event.seq > (first.events.at(-1)?.seq ?? 0)))).toBe('scope');
    const keys = await (client.meta.db as unknown as { selectFrom(table: string): { selectAll(): { execute(): Promise<unknown[]> } } }).selectFrom('adminium_public_keys').selectAll().execute();
    expect(keys).toEqual([]);

    // A restart's build makes nothing of it.
    const rebuilt = await rebuildApps({ root: root!, configFile: join(root!, 'adminium.config.ts') }, { version: APP_VERSION, dev: true });
    expect(rebuilt.apps.find((app) => app.key === key)?.problems?.join(' ')).toMatch(/operator's AI/);

    // The person's own hand in that session is held to the same: a customer side is not saved from it, and nothing is copied.
    const save = await client.call('PUT', `/api/v1/designer/sessions/${first.session.id}/files`, { files: [{ path: `apps/${key}/customer/src/App.tsx`, content: 'export default 1;', base: '0'.repeat(64) }] });
    expect(save.status).toBe(403);
    expect(save.body).toMatchObject({ error: { code: 'OFF_BY_OPERATOR', details: { question: 'customerScreensOnOperatorAi', reason: 'operator-ai-scope' } } });
    // Pictures are not placed from it on an app with a customer side, however that side came to be there.
    mkdirSync(join(root!, 'apps', key, 'customer', 'src'), { recursive: true });
    const pictures = await client.call('POST', `/api/v1/designer/sessions/${first.session.id}/pictures/apply`, { id: 'apply-0001', fills: [], mode: 'placeholders' });
    expect(pictures.status).toBe(403);
    expect(pictures.body).toMatchObject({ error: { code: 'OFF_BY_OPERATOR' } });
    rmSync(join(root!, 'apps', key, 'customer'), { recursive: true, force: true });
    const copy = await client.call('POST', '/api/v1/designer/start', { key: 'shop', newKey: 'my-shop', name: 'My shop', approve: 'x', connectionId: 'env:ollama', model: 'fake' });
    expect([403, 404]).toContain(copy.status);
    if (copy.status === 403) expect(copy.body).toMatchObject({ error: { code: 'OFF_BY_OPERATOR' } });

    // On the person's own key, the same app applies with its entry.
    await ownKey(client);
    script = [() => ({ text: 'Done.' })];
    const created = await client.call('POST', '/api/v1/designer/sessions', { appKey: key, target: 'web', connectionId: 'database', model: 'fake', text: 'carry on' });
    expect(created.status, JSON.stringify(created.body)).toBe(201);
    const own = await finishedTurn(client, (created.body['session'] as { id: string }).id);
    expect(cardOf(own)).toBeNull();
    expect(own.some((event) => event.kind === 'apply' && event.state === 'installed')).toBe(true);
  });

  it('the AI used up ends the turn with its card, keeps what was made, and stays used up', async () => {
    // Each call reserves its input as estimated (a Designer turn's first is about 10,500 tokens) and is billed that:
    // two calls fit in 26,000, the third does not.
    honestUsage = true;
    const client = await server({ ADMINIUM_AI_OPERATOR_BUDGET_TOKENS: '26000' });
    const { events } = await turn(client, 'env:ollama', [writesStarter('repair-desk'), writesStarter('repair-desk'), writesStarter('repair-desk'), writesStarter('repair-desk'), writesStarter('repair-desk'), writesStarter('repair-desk')]);
    expect(cardOf(events)).toBe('used-up');
    // What was made before it ran out is checked and applied.
    expect(events.find((event) => event.kind === 'apply')).toMatchObject({ state: 'installed' });
    expect(asked).toHaveLength(2);
    // Never past the budget: the third call was refused before it was made.
    expect(await operatorAiTokensUsed(client.meta)).toBeLessThanOrEqual(26000);
    asked = [];
    const again = await turn(client, 'env:ollama', [() => ({ text: 'hi' })]);
    expect(cardOf(again.events)).toBe('used-up');
    expect(asked).toHaveLength(0);
    expect(again.events.some((event) => event.kind === 'check')).toBe(false);
  });
});

// ── the start prompt ─────────────────────────────────────────────────────────

describe.skipIf(!canBuildSides)('the Designer’s start prompt', { timeout: 120_000 }, () => {
  const PROMPT = 'Make a bakery order system: pickup orders, products, and stock of flour.';
  const b64 = Buffer.from(PROMPT).toString('base64');

  it('runs once, as the first user turn of a dashboard session, every question answered no; never again after a restart', async () => {
    const client = await server({ ADMINIUM_DESIGNER_START_PROMPT_B64: b64 });
    // The first-run wizard asks the server whether one waits before it starts it.
    const waiting = async (): Promise<unknown> => ((await client.call('GET', '/api/v1/system/info')).body['designer'] as { startPrompt?: unknown }).startPrompt;
    expect(await waiting()).toBe(true);
    script = [() => ({ calls: [{ name: 'ask_person', arguments: { question: 'Shall I add a website too?', choices: ['Yes', 'No'] } }] }), () => ({ text: 'Built.' })];
    const started = await client.call('POST', '/api/v1/designer/start-prompt');
    expect(started.status, JSON.stringify(started.body)).toBe(201);
    const sessionId = started.body['sessionId'] as string;
    const events = await finishedTurn(client, sessionId);
    const session = (await client.call('GET', `/api/v1/designer/sessions/${sessionId}`)).body['session'] as { target: string };
    expect(session.target).toBe('dashboard');
    // The prompt is the person's first message, never the system prompt.
    expect(asked[0]!.messages[0]!.role).toBe('system');
    expect(asked[0]!.messages[0]!.content).not.toContain(PROMPT);
    expect(asked[0]!.messages.find((message) => message.role === 'user')?.content).toContain(PROMPT);
    expect(events.find((event) => event.kind === 'turn-started')).toMatchObject({ text: PROMPT });
    // The question was answered no, at once, by nobody.
    expect(events.find((event) => event.kind === 'card-answered')).toMatchObject({ value: { type: 'question', text: 'No.' } });
    expect(JSON.stringify(asked[1]?.messages)).toContain('No.');

    expect(await waiting()).toBe(false);
    const twice = await client.call('POST', '/api/v1/designer/start-prompt');
    expect(twice.status).toBe(409);
    expect(twice.body).toMatchObject({ error: { details: { reason: 'START_PROMPT_RAN' } } });
    await composed!.app.close();
    composed = await compose(client.meta, { ADMINIUM_DESIGNER_START_PROMPT_B64: b64 });
    const again = await composed.app.inject({ method: 'POST', url: '/api/v1/designer/start-prompt', headers: { host: HOST, cookie: client.cookie } });
    expect(again.statusCode, again.body).toBe(409);
  });

  it('is not there without the variable', async () => {
    const client = await server({});
    expect(((await client.call('GET', '/api/v1/system/info')).body['designer'] as { startPrompt?: unknown }).startPrompt).toBe(false);
    const none = await client.call('POST', '/api/v1/designer/start-prompt');
    expect(none.status).toBe(404);
    expect(none.body).toMatchObject({ error: { details: { reason: 'NO_START_PROMPT' } } });
  });
});
