// SPDX-License-Identifier: AGPL-3.0-only
/**
 * FILL WITH AI: a model writes a package's missing words in one language as
 * drafts, in a run a person starts after an estimate, can pause, resume,
 * cancel and undo.
 *
 * THE RUN. One row (`adminium_translation_runs`) and a chain of short jobs,
 * one at its head (`jobId`). Each job takes the next batch of words
 * (`plan.ts`), holds back what the call may cost against the run's cap and
 * the operator's allowance, calls the model through the connection's own
 * streamed runner at low effort, counts what it spent, checks every answer
 * (`checks.ts`) and writes the good ones with `insertMissing` (never over a
 * word somebody wrote meanwhile), as drafts of the run. Then it queues the
 * next batch and ends, well inside the job lock. A job that is no longer the
 * head changes nothing.
 *
 *   - An answer that cannot be read, or one cut off, splits its batch in two;
 *     a word whose answer failed twice is kept on the run as failed.
 *   - A word that fails a check is asked again once, with what failed; if it
 *     fails again it is kept on the run for a person ("needs you").
 *   - A provider's 429 queues the batch again after its retry-after.
 *   - A batch starts only while the run has spent less than its cap, so it
 *     goes over by one batch at most; the operator's allowance and the
 *     package's room for edits stop it the same way, as a pause with why.
 *   - Pause and cancel let the batch in hand finish. Undo stops the run and
 *     takes its drafts away, all but those a person approved or changed.
 *   - The jobs are rows: a run outlives a restart, and a run whose head went
 *     missing is queued again at start ({@link FillService.sweep}).
 *
 * When a run ends by itself (done, failed, or stopped at its cap or the
 * allowance or the room) the person who started it is told once.
 */
import { anthropicMaxTokens, estimateTokens, ProviderError, type RunMessage } from '@adminium/llm';
import { isFixedKey } from '@adminium/i18n/editing';
import type { Namespace } from '@adminium/i18n';
import {
  jobsRepo,
  localesRepo,
  translationRunsRepo,
  translationsRepo,
  type MetaDb,
  type TranslationRun,
  type TranslationRunStatus,
} from '@adminium/meta';

import { AppError, NotFoundError } from '../../errors.js';
import { bcp47 } from '../../i18n/bcp47.js';
import { isOperatorAiUsedUp, type OperatorAiMeter } from '../../llm/operator-ai.js';
import type { AiConnection, AiConnections } from '../../llm/connections.js';
import { notify } from '../../notifications/notify.js';
import { translatorFor } from '../../i18n/server-i18n.js';
import type { RealtimeHub } from '../../realtime/hub.js';
import type { PackageEntry, PackageIndex } from '../../routes/i18n/packages.js';
import { storeLocaleOf, wordProblems } from '../folder.js';
import type { InstanceLanguage } from '../../i18n/instance-languages.js';
import type { SourceWord, WordSource, WordView } from '../word-sources.js';
import { fillProblems, type FillPlural } from './checks.js';
import { batchMaxTokens, batchOutTokens, cutBatches, BATCH_KEYS_MAX, type FillWord } from './plan.js';
import { aboutPrice, type AboutPrice } from './prices.js';
import { fillSystem, fillUser, idsFor, readAnswer, repairMessage, suggestUser, type FillTerms } from './prompt.js';

export const TRANSLATION_FILL_KIND = 'translations.fill';
/** The notice a person gets when a run they started ends by itself. */
export const TRANSLATIONS_FILLED_KIND = 'translations.filled';
/** Below the jobs people wait on: a fill is background work. */
export const TRANSLATION_FILL_PRIORITY = -10;
export const TRANSLATION_FILL_MAX_ATTEMPTS = 3;
/** What a run may spend when the admin set no limit for the person's role. */
export const DEFAULT_AI_RUN_LIMIT = 200_000;
/** How long a run waits after a 429 that said nothing of when. */
export const RATE_LIMIT_WAIT_MS = 30_000;
/** How long it waits after the provider failed for a moment, times the failures in a row. */
const TRANSIENT_WAIT_MS = 20_000;
/** Failures in a row before a run fails. */
const TRANSIENT_STRIKES = 3;
/** Tries a word gets: an answer that fails twice fails the word. */
const WORD_TRIES = 2;
/** The realtime event a run's card listens for. */
export const FILL_EVENT = 'i18n.fill';

/** One word waiting in a run. `max` is the most words the next try of it may go in (set by a split). */
interface QueueItem {
  part: string;
  key: string;
  tries: number;
  max?: number;
}

interface NeedYou {
  part: string;
  key: string;
  english: string;
  text: string;
  problems: string[];
  suggestion: { text: string; problems: string[]; at: number } | null;
}

interface FailedKey {
  part: string;
  key: string;
  why: string;
}

type Stopped = 'cap' | 'allowance' | 'room';

/** A run's working state, its `detail`. */
interface FillDetail {
  v: 1;
  tag: string;
  parts: string[];
  terms: FillTerms;
  total: number;
  queue: QueueItem[];
  written: number;
  skipped: number;
  batches: number;
  needYou: NeedYou[];
  failed: FailedKey[];
  strikes: number;
  waitUntil: number | null;
  stopped: Stopped | null;
  announced: boolean;
  error: string | null;
  undone: { at: number; removed: number; approvedKept: number; personKept: number } | null;
}

export interface FillActor {
  userId: string | null;
  /** May choose the connection, the model and the cap (`llm.run`). */
  mayChoose: boolean;
  /** The most one run of theirs may spend, when they may not choose. */
  limit: number | null;
}

export interface FillInput {
  scope: string;
  install: string;
  locale: string;
  parts?: string[] | undefined;
  terms?: FillTerms | undefined;
  connectionId?: string | undefined;
  model?: string | undefined;
  capTokens?: number | undefined;
}

export type FillConnections = Pick<AiConnections, 'default' | 'find' | 'refusal' | 'runner' | 'isOperator'>;

export interface FillServiceDeps {
  meta: MetaDb;
  index: PackageIndex;
  connections: FillConnections;
  operatorAi: Pick<OperatorAiMeter, 'left'>;
  hub?: RealtimeHub | undefined;
  /** Tells the screens a package's words changed. */
  announce?: ((scope: string, at: number) => Promise<unknown>) | undefined;
  /** Asked after the core's e-mail words changed. */
  emailWordsChanged?: (() => void) | undefined;
  now?: () => number;
}

const NO_TERMS: FillTerms = { keep: [], map: [] };
const keyOf = (part: string, key: string): string => `${part}\u0000${key}`;
const roundUp = (value: number, step: number): number => Math.ceil(value / step) * step;

function readDetail(run: TranslationRun): FillDetail {
  const raw = (run.detail ?? {}) as Partial<FillDetail>;
  return {
    v: 1,
    tag: raw.tag ?? run.locale.replaceAll('_', '-'),
    parts: raw.parts ?? [],
    terms: raw.terms ?? NO_TERMS,
    total: raw.total ?? 0,
    queue: raw.queue ?? [],
    written: raw.written ?? 0,
    skipped: raw.skipped ?? 0,
    batches: raw.batches ?? 0,
    needYou: raw.needYou ?? [],
    failed: raw.failed ?? [],
    strikes: raw.strikes ?? 0,
    waitUntil: raw.waitUntil ?? null,
    stopped: raw.stopped ?? null,
    announced: raw.announced ?? false,
    error: raw.error ?? null,
    undone: raw.undone ?? null,
  };
}

/** The package's own rule for a word, the core's included (its words are written through `/i18n/keys`, held to the same). */
function ownProblems(source: WordSource, word: SourceWord, text: string, tag: string): string[] {
  if (source.kind === 'core') return wordProblems(text, word.english, tag, 'icu').errors;
  return source.problems(word, text, tag);
}

function pluralOf(source: WordSource, view: WordView): FillPlural {
  if (view.plural === null) return null;
  if (source.plural === 'pipe') return { kind: 'pipe', forms: view.plural };
  if (source.plural === 'icu') return { kind: 'icu', forms: view.plural };
  return null;
}

/** A word the fill may write: nobody's yet, no lock, the package still has it (and for the core, not a fixed one). */
function fillable(source: WordSource, view: WordView): boolean {
  if (view.unused || view.lock !== null || !view.states.includes('untranslated')) return false;
  if (source.kind === 'core' && isFixedKey(view.word.part as Namespace, view.word.key)) return false;
  return true;
}

class Lost extends Error {}

export function createFillService(deps: FillServiceDeps) {
  const { meta, index } = deps;
  const runs = translationRunsRepo(meta);
  const words = translationsRepo(meta);
  const now = deps.now ?? Date.now;

  // --- what a fill works from ------------------------------------------------

  interface Ground {
    entry: PackageEntry & { source: WordSource };
    language: InstanceLanguage;
    install: string;
    locale: string;
    views: WordView[];
  }

  async function groundOf(scope: string, install: string, locale: string): Promise<Ground> {
    const entry = await index.readable(scope);
    if (entry.kind === 'kit') throw new AppError(422, 'ERR_I18N_LOCKED', 'The legal words are locked: they are written once, by a person, in each language.');
    const language = await index.languageOf(locale, entry.source);
    if (language.tag === entry.source.english) throw new AppError(422, 'ERR_I18N_LANGUAGE', `${language.tag} is the language ${entry.name} is written in.`);
    const chosen = index.installOf(entry, install);
    const { views } = await index.viewsOf(entry, language, chosen);
    return { entry, language, install: chosen, locale: storeLocaleOf(language.tag), views };
  }

  function fillWordOf(source: WordSource, view: WordView): FillWord {
    return { part: view.word.part, key: view.word.key, english: view.word.english, forms: pluralOf(source, view) === null ? null : view.plural };
  }

  async function connectionOf(input: { connectionId?: string | undefined; model?: string | undefined }): Promise<{ connection: AiConnection | null; model: string | null; refusal: string | null }> {
    if (input.connectionId !== undefined) {
      const connection = await deps.connections.find(input.connectionId);
      if (connection === null) throw new AppError(422, 'ERR_AI_CONNECTION', `"${input.connectionId}" names no AI connection on this server.`);
      return { connection, model: input.model ?? connection.model, refusal: deps.connections.refusal(connection) };
    }
    const chosen = await deps.connections.default();
    if (chosen === null) return { connection: null, model: null, refusal: deps.connections.refusal(null) };
    return { connection: chosen.connection, model: input.model ?? chosen.model ?? chosen.connection.model, refusal: deps.connections.refusal(chosen.connection) };
  }

  /** What one batch's call holds back: its input as estimated, what it may write, and the model's room to think. */
  function reservationOf(provider: string | null, model: string | null, batch: readonly FillWord[], tag: string, system: string): { input: number; out: number; thinking: number; maxTokens: number } {
    const maxTokens = batchMaxTokens(batch, tag);
    const thinking = provider === 'anthropic' && model !== null ? anthropicMaxTokens(model, maxTokens, 'low') - maxTokens : 0;
    const input = estimateTokens(system) + estimateTokens(fillUser(batch, idsFor(batch.length))) + 16;
    return { input, out: batchOutTokens(batch, tag), thinking, maxTokens };
  }

  // --- the estimate ----------------------------------------------------------

  async function estimate(input: FillInput, actor: FillActor) {
    assertChoice(input, actor);
    const ground = await groundOf(input.scope, input.install, input.locale);
    const { entry, language, views } = ground;
    const source = entry.source;
    const wanted = input.parts === undefined || input.parts.length === 0 ? null : new Set(input.parts);
    const byPart = new Map<string, number>();
    const leftAlone = { locked: 0, drafts: 0, people: 0, shipped: 0 };
    const chosen: FillWord[] = [];
    for (const view of views) {
      if (view.unused) continue;
      if (fillable(source, view)) {
        byPart.set(view.word.part, (byPart.get(view.word.part) ?? 0) + 1);
        if (wanted === null || wanted.has(view.word.part)) chosen.push(fillWordOf(source, view));
        continue;
      }
      if (wanted !== null && !wanted.has(view.word.part)) continue;
      if (view.lock !== null) leftAlone.locked += 1;
      else if (view.states.includes('ai')) leftAlone.drafts += 1;
      else if (view.edit !== null) leftAlone.people += 1;
      else if (view.shipped !== null) leftAlone.shipped += 1;
    }
    const terms = input.terms ?? NO_TERMS;
    const { connection, model, refusal } = await connectionOf(input);
    const system = fillSystem({ tag: language.tag, name: language.name }, terms, source.plural);
    const batches = cutBatches(chosen, language.tag);
    let tokensIn = 0;
    let tokensOut = 0;
    let thinking = 0;
    let largest = 0;
    for (const batch of batches) {
      const held = reservationOf(connection?.provider ?? null, model, batch, language.tag, system);
      tokensIn += held.input;
      tokensOut += held.out;
      thinking += held.thinking;
      largest = Math.max(largest, held.input + held.maxTokens + held.thinking);
    }
    const suggested = chosen.length === 0 ? 0 : roundUp((tokensIn + tokensOut) * 1.5 + thinking / 4, 1_000);
    const cap = actor.mayChoose ? (input.capTokens ?? suggested) : (actor.limit ?? DEFAULT_AI_RUN_LIMIT);
    const price = connection === null || model === null ? null : aboutPrice(connection.provider, model, tokensIn, tokensOut);

    // The checks: room for edits, the operator's allowance, drafts customers do not see.
    const expectedBytes = chosen.reduce((sum, word) => sum + Buffer.byteLength(word.english, 'utf8') * 2, 0);
    const [usedBytes, budgetBytes] = await Promise.all([index.usedBytes(source.scope, ground.locale), index.budgetOf(source)]);
    const operator = connection !== null && deps.connections.isOperator(connection.id);
    const left = operator ? await deps.operatorAi.left() : null;
    const shown = (await localesRepo(meta).get(ground.locale))?.aiDrafts ?? false;
    return {
      scope: source.scope,
      install: ground.install,
      locale: ground.locale,
      tag: language.tag,
      language: language.name,
      connection: connection === null ? null : { id: connection.id, provider: connection.provider, model, operator },
      noConnection: refusal,
      mayChoose: actor.mayChoose,
      limit: actor.mayChoose ? null : (actor.limit ?? DEFAULT_AI_RUN_LIMIT),
      parts: source.parts.filter((part) => byPart.has(part)).map((part) => ({ part, words: byPart.get(part) ?? 0 })),
      leftAlone,
      terms,
      words: chosen.length,
      batches: batches.length,
      tokensIn,
      tokensOut,
      thinking,
      price,
      cap: { tokens: cap, suggested, overspend: largest, overLimit: !actor.mayChoose && suggested > cap },
      checks: {
        room: { ok: usedBytes + expectedBytes <= budgetBytes, usedBytes, budgetBytes, expectedBytes },
        allowance: { ok: left === null || left >= Math.min(cap, tokensIn + tokensOut), operator, left },
        drafts: { shown },
      },
    };
  }

  /** A person without `llm.run` names no connection or model, and no cap past their limit. */
  function assertChoice(input: FillInput, actor: FillActor): void {
    if (actor.mayChoose) return;
    if (input.connectionId !== undefined || input.model !== undefined) {
      throw new AppError(403, 'FORBIDDEN', 'Choosing another connection or model needs Run AI.', { permission: 'system:llm:run' });
    }
    const limit = actor.limit ?? DEFAULT_AI_RUN_LIMIT;
    if (input.capTokens !== undefined && input.capTokens > limit) {
      throw new AppError(403, 'FORBIDDEN', `One run of yours may spend ${String(limit)} tokens at most: the limit your role has.`, { permission: 'system:llm:run', limit });
    }
  }

  // --- starting --------------------------------------------------------------

  async function start(input: FillInput, actor: FillActor) {
    assertChoice(input, actor);
    const ground = await groundOf(input.scope, input.install, input.locale);
    const { entry, language, views } = ground;
    const { connection, model, refusal } = await connectionOf(input);
    if (connection === null || refusal !== null) throw new AppError(422, 'ERR_AI_NOT_CONFIGURED', refusal === 'network-disabled' ? 'This server makes no calls out, so it has no AI connection.' : 'There is no AI connection: set one up in Connections.');
    if (model === null) throw new AppError(422, 'ERR_AI_NOT_CONFIGURED', 'The AI connection names no model: choose one in Connections.');
    const open = (await runs.list({ scope: entry.source.scope, install: ground.install, locale: ground.locale, limit: 5 })).find((run) => run.status === 'queued' || run.status === 'running' || run.status === 'paused');
    if (open !== undefined) throw new AppError(409, 'ERR_I18N_RUN_OPEN', 'A fill of these words in this language is already under way: resume or cancel it first.', { runId: open.id });
    const wanted = input.parts === undefined || input.parts.length === 0 ? null : new Set(input.parts);
    const queue: QueueItem[] = views.filter((view) => fillable(entry.source, view) && (wanted === null || wanted.has(view.word.part))).map((view) => ({ part: view.word.part, key: view.word.key, tries: 0 }));
    if (queue.length === 0) throw new AppError(422, 'ERR_I18N_NOTHING_TO_FILL', `Every word of ${entry.name} in ${language.name} is written or left alone.`);
    let cap = input.capTokens;
    if (cap === undefined) cap = actor.mayChoose ? (await estimate(input, actor)).cap.tokens : (actor.limit ?? DEFAULT_AI_RUN_LIMIT);
    const detail: FillDetail = {
      v: 1,
      tag: language.tag,
      parts: wanted === null ? [...entry.source.parts] : [...wanted],
      terms: input.terms ?? NO_TERMS,
      total: queue.length,
      queue,
      written: 0,
      skipped: 0,
      batches: 0,
      needYou: [],
      failed: [],
      strikes: 0,
      waitUntil: null,
      stopped: null,
      announced: false,
      error: null,
      undone: null,
    };
    const run = await runs.create({ scope: entry.source.scope, install: ground.install, locale: ground.locale, connectionId: connection.id, model, capTokens: Math.max(1, Math.ceil(cap)), startedBy: actor.userId, detail }, now());
    await queueNext(run.id, null, now());
    publish(run.id);
    return await view(run.id);
  }

  /** Queues the run's next job at `runAt` and makes it the head; false when `from` was no longer the head. */
  async function queueNext(runId: string, from: string | null, runAt: number): Promise<boolean> {
    try {
      await meta.db.transaction().execute(async (trx) => {
        const tx = { ...meta, db: trx } as MetaDb;
        const job = await jobsRepo(tx).enqueue({ kind: TRANSLATION_FILL_KIND, payload: { runId }, runAt, priority: TRANSLATION_FILL_PRIORITY, maxAttempts: TRANSLATION_FILL_MAX_ATTEMPTS }, now());
        if (!(await translationRunsRepo(tx).update(runId, { jobId: job.id }, from === null ? {} : { jobId: from }, now()))) throw new Lost('head');
      });
      return true;
    } catch (error) {
      if (error instanceof Lost) return false;
      throw error;
    }
  }

  function publish(runId: string, extra: Record<string, unknown> = {}): void {
    deps.hub?.publish('config-changed', FILL_EVENT, { runId, ...extra }, now());
  }

  // --- one step of a run -----------------------------------------------------

  /**
   * The head job's work: one batch. Answers what it did, for the job's log.
   * A job that is not the head, or a run that is not going, does nothing.
   */
  async function step(runId: string, jobId: string, signal?: AbortSignal): Promise<Record<string, unknown>> {
    const found = await runs.get(runId);
    if (found === null) return { runId, status: 'gone' };
    if (found.jobId !== jobId) return { runId, superseded: true };
    if (found.status !== 'queued' && found.status !== 'running') return { runId, status: found.status };
    if (found.status === 'queued' && !(await runs.update(runId, { status: 'running' }, { statuses: ['queued'], jobId }, now()))) return { runId, superseded: true };
    const run = { ...found, status: 'running' as TranslationRunStatus };
    const detail = readDetail(run);
    detail.waitUntil = null;

    let ground: Ground;
    try {
      ground = await groundOf(run.scope, run.install, run.locale);
    } catch (error) {
      return await fail(run, jobId, detail, `The package's words could not be read: ${error instanceof Error ? error.message : String(error)}`);
    }
    const { entry, language } = ground;
    const source = entry.source;
    const views = new Map(ground.views.map((one) => [keyOf(one.word.part, one.word.key), one]));

    // Words somebody wrote meanwhile, or the package no longer has, leave the queue.
    const kept: QueueItem[] = [];
    for (const item of detail.queue) {
      const one = views.get(keyOf(item.part, item.key));
      if (one !== undefined && fillable(source, one)) kept.push(item);
      else detail.skipped += 1;
    }
    detail.queue = kept;
    if (detail.queue.length === 0) return await finish(run, jobId, detail, 'done');

    // A batch starts only while the run has spent less than its cap: it goes over by one batch at most.
    if (run.spentIn + run.spentOut >= run.capTokens) return await stop(run, jobId, detail, 'cap');

    const first = detail.queue[0]!;
    const cut = cutBatches(
      detail.queue.filter((item) => item.tries === first.tries).map((item) => ({ item, ...fillWordOf(source, views.get(keyOf(item.part, item.key))!) })),
      language.tag,
      first.max ?? BATCH_KEYS_MAX,
    )[0]!;
    const batch: (FillWord & { item: QueueItem })[] = cut;
    const system = fillSystem({ tag: language.tag, name: language.name }, detail.terms, source.plural);

    let resolved: Awaited<ReturnType<FillConnections['runner']>>;
    try {
      resolved = await deps.connections.runner(run.connectionId as Parameters<FillConnections['runner']>[0], run.model ?? '');
    } catch (error) {
      return await fail(run, jobId, detail, `The AI connection could not be used: ${error instanceof Error ? error.message : String(error)}`);
    }
    const held = reservationOf(resolved.provider, resolved.model, batch, language.tag, system);
    const reservation = held.input + held.maxTokens + held.thinking;
    if (deps.connections.isOperator(resolved.connectionId)) {
      const left = await deps.operatorAi.left();
      if (left !== null && left < reservation) return await stop(run, jobId, detail, 'allowance');
    }
    const expectedBytes = batch.reduce((sum, word) => sum + Buffer.byteLength(word.english, 'utf8') * 2, 0);
    try {
      await index.assertRoom(source, ground.locale, expectedBytes);
    } catch {
      return await stop(run, jobId, detail, 'room');
    }

    const ids = idsFor(batch.length);
    const user = fillUser(batch, ids);
    const call = async (messages: RunMessage[], maxTokens: number) => {
      if (!(await runs.reserve(runId, reservation, jobId, now()))) throw new Lost('head');
      try {
        const result = await resolved.runner.run({ system, messages, tools: [], model: resolved.model, maxTokens, effort: 'low', ...(signal === undefined ? {} : { signal }) });
        const text = result.blocks.flatMap((block) => (block.type === 'text' ? [block.text] : [])).join('');
        const spent = result.usage ?? { inputTokens: held.input, outputTokens: estimateTokens(text) };
        await runs.settle(runId, { input: spent.inputTokens, output: spent.outputTokens }, now());
        return { result, text };
      } catch (error) {
        // A call that failed is counted as its provider bills it: nothing for one that never ran.
        const billed = error instanceof ProviderError && ['aborted', 'timeout', 'bad_response', 'empty_response'].includes(error.code) ? held.input : 0;
        await runs.settle(runId, { input: billed, output: 0 }, now());
        throw error;
      }
    };

    const userMessage: RunMessage = { role: 'user', content: [{ type: 'text', text: user }] };
    let answered: { result: Awaited<ReturnType<typeof resolved.runner.run>>; text: string };
    try {
      answered = await call([userMessage], held.maxTokens);
    } catch (error) {
      return await callFailed(run, jobId, detail, error);
    }
    detail.batches += 1;
    detail.strikes = 0;

    const answer = answered.result.stop === 'max_tokens' || answered.result.stop === 'refused' ? null : readAnswer(answered.text, ids);
    if (answer === null || !answer.ok) {
      const why = answered.result.stop === 'max_tokens' ? 'The answer was cut off.' : answered.result.stop === 'refused' ? 'The provider declined to answer.' : (answer as { why: string }).why;
      split(detail, batch, why);
      return await next(run, jobId, detail);
    }

    // Check every answer; a word with no answer is tried again.
    const good: { word: FillWord; text: string }[] = [];
    const bad: { id: string; word: FillWord & { item: QueueItem }; text: string; problems: string[] }[] = [];
    const missing: (FillWord & { item: QueueItem })[] = [];
    batch.forEach((word, i) => {
      const id = ids[i]!;
      const text = answer.words.get(id);
      if (text === undefined) return void missing.push(word);
      const one = views.get(keyOf(word.part, word.key))!;
      const problems = [...fillProblems(text, word.english, pluralOf(source, one)), ...ownProblems(source, one.word, text, language.tag)];
      if (problems.length === 0) good.push({ word, text });
      else bad.push({ id, word, text, problems });
    });

    // One repair, with what failed.
    if (bad.length > 0) {
      const repairIds = bad.map((one) => one.id);
      let repaired: Map<string, string> | null = null;
      try {
        const again = await call(
          [userMessage, { role: 'assistant', content: [{ type: 'text', text: answered.text }] }, { role: 'user', content: [{ type: 'text', text: repairMessage(bad.map((one) => ({ id: one.id, problems: one.problems }))) }] }],
          held.maxTokens,
        );
        const read = again.result.stop === 'max_tokens' ? null : readAnswer(again.text, repairIds);
        repaired = read !== null && read.ok ? read.words : new Map();
      } catch (error) {
        if (error instanceof Lost) return { runId, superseded: true };
        repaired = new Map();
        if (error instanceof ProviderError && error.code === 'rate_limit') detail.waitUntil = now() + (error.retryAfterMs ?? RATE_LIMIT_WAIT_MS);
      }
      for (const one of bad) {
        const text = repaired.get(one.id);
        const view_ = views.get(keyOf(one.word.part, one.word.key))!;
        const problems = text === undefined ? one.problems : [...fillProblems(text, one.word.english, pluralOf(source, view_)), ...ownProblems(source, view_.word, text, language.tag)];
        if (text !== undefined && problems.length === 0) good.push({ word: one.word, text });
        else detail.needYou.push({ part: one.word.part, key: one.word.key, english: one.word.english, text: text ?? one.text, problems, suggestion: null });
      }
    }

    // Done with these words, written or not; a word with no answer goes back once more.
    const doneKeys = new Set(batch.map((word) => keyOf(word.part, word.key)));
    detail.queue = detail.queue.filter((item) => !doneKeys.has(keyOf(item.part, item.key)));
    const retry: QueueItem[] = [];
    for (const word of missing) {
      if (word.item.tries + 1 >= WORD_TRIES) detail.failed.push({ part: word.part, key: word.key, why: 'The answer left it out twice.' });
      else retry.push({ part: word.part, key: word.key, tries: word.item.tries + 1 });
    }
    detail.queue = [...retry, ...detail.queue];

    // Write: never over a word somebody wrote meanwhile, and never after an undo.
    if (good.length > 0) {
      const bytes = good.reduce((sum, one) => sum + Buffer.byteLength(one.text, 'utf8'), 0);
      try {
        await index.assertRoom(source, ground.locale, bytes);
      } catch {
        detail.queue = [...good.map((one) => ({ part: one.word.part, key: one.word.key, tries: 0 })), ...detail.queue];
        return await stop(run, jobId, detail, 'room');
      }
      const before = await runs.get(runId);
      if (before === null || before.status === 'undone') return { runId, status: 'undone' };
      const at = now();
      const out = await words.insertMissing(
        good.map((one) => ({ scope: source.scope, install: run.install, locale: run.locale, namespace: one.word.part, key: one.word.key, value: one.text, sourceText: one.word.english, origin: 'ai' as const, runId })),
        { at },
      );
      detail.written += out.written;
      detail.skipped += out.skipped;
      // An undo between the look above and the write: what was just written goes too.
      const after = await runs.get(runId);
      if (after?.status === 'undone') {
        const late = await words.undoRun(runId, { at: now() });
        const undone = readDetail(after);
        if (undone.undone !== null) {
          undone.undone.removed += late.removed;
          await runs.update(runId, { detail: undone }, {}, now());
        }
        return { runId, status: 'undone' };
      }
      if (out.written > 0) {
        if (source.kind === 'core' && good.some((one) => one.word.part === 'email')) deps.emailWordsChanged?.();
        await deps.announce?.(source.scope, at);
      }
    }
    return await next(run, jobId, detail);
  }

  /** An answer that could not be read: its words go back in two halves, a word on its second failure is failed. */
  function split(detail: FillDetail, batch: readonly (FillWord & { item: QueueItem })[], why: string): void {
    const keys = new Set(batch.map((word) => keyOf(word.part, word.key)));
    detail.queue = detail.queue.filter((item) => !keys.has(keyOf(item.part, item.key)));
    const half = Math.max(1, Math.ceil(batch.length / 2));
    const back: QueueItem[] = [];
    for (const word of batch) {
      if (word.item.tries + 1 >= WORD_TRIES) detail.failed.push({ part: word.part, key: word.key, why: `${why} Twice.` });
      else back.push({ part: word.part, key: word.key, tries: word.item.tries + 1, max: half });
    }
    detail.queue = [...back, ...detail.queue];
  }

  /** A call that failed: wait and go again, pause, or fail the run, by what failed. */
  async function callFailed(run: TranslationRun, jobId: string, detail: FillDetail, error: unknown): Promise<Record<string, unknown>> {
    if (error instanceof Lost) return { runId: run.id, superseded: true };
    if (isOperatorAiUsedUp(error)) return await stop(run, jobId, detail, 'allowance');
    if (error instanceof ProviderError) {
      if (error.code === 'rate_limit') {
        detail.waitUntil = now() + (error.retryAfterMs ?? RATE_LIMIT_WAIT_MS);
        return await next(run, jobId, detail, detail.waitUntil);
      }
      if (error.code === 'aborted') return await next(run, jobId, detail);
      if (['server', 'network', 'timeout', 'bad_response', 'empty_response'].includes(error.code)) {
        detail.strikes += 1;
        if (detail.strikes >= TRANSIENT_STRIKES) return await fail(run, jobId, detail, `The AI provider failed ${String(TRANSIENT_STRIKES)} times in a row: ${error.message}`);
        detail.waitUntil = now() + TRANSIENT_WAIT_MS * detail.strikes;
        return await next(run, jobId, detail, detail.waitUntil);
      }
      return await fail(run, jobId, detail, `The AI provider refused the call (${error.code}): ${error.message}`);
    }
    return await fail(run, jobId, detail, error instanceof Error ? error.message : String(error));
  }

  /** Saves the step and queues the next one, unless a person paused or stopped the run meanwhile. */
  async function next(run: TranslationRun, jobId: string, detail: FillDetail, runAt: number = now()): Promise<Record<string, unknown>> {
    const failedKeys = detail.failed.map(({ part, key }) => ({ part, key }));
    if (!(await runs.update(run.id, { detail, failedKeys }, { jobId, statuses: ['queued', 'running', 'paused', 'cancelled'] }, now()))) return { runId: run.id, superseded: true };
    publish(run.id, { written: detail.written });
    if (detail.queue.length === 0) return await finish(run, jobId, detail, 'done');
    const fresh = await runs.get(run.id);
    if (fresh === null || (fresh.status !== 'running' && fresh.status !== 'queued')) return { runId: run.id, status: fresh?.status ?? 'gone', written: detail.written };
    await queueNext(run.id, jobId, runAt);
    return { runId: run.id, written: detail.written, left: detail.queue.length, ...(runAt > now() ? { waitUntil: runAt } : {}) };
  }

  /** The run stops by itself, as a pause a person can resume, with why. */
  async function stop(run: TranslationRun, jobId: string, detail: FillDetail, why: Stopped): Promise<Record<string, unknown>> {
    detail.stopped = why;
    const failedKeys = detail.failed.map(({ part, key }) => ({ part, key }));
    if (!(await runs.update(run.id, { status: 'paused', detail, failedKeys, reservedTokens: 0 }, { jobId, statuses: ['queued', 'running'] }, now()))) return { runId: run.id, superseded: true };
    publish(run.id, { status: 'paused', stopped: why });
    await announce(run.id);
    return { runId: run.id, status: 'paused', stopped: why };
  }

  async function finish(run: TranslationRun, jobId: string, detail: FillDetail, status: 'done' | 'failed'): Promise<Record<string, unknown>> {
    detail.stopped = null;
    const failedKeys = detail.failed.map(({ part, key }) => ({ part, key }));
    if (!(await runs.update(run.id, { status, detail, failedKeys, reservedTokens: 0, finishedAt: now() }, { jobId, statuses: ['queued', 'running'] }, now()))) return { runId: run.id, superseded: true };
    publish(run.id, { status });
    await announce(run.id);
    return { runId: run.id, status, written: detail.written };
  }

  async function fail(run: TranslationRun, jobId: string, detail: FillDetail, why: string): Promise<Record<string, unknown>> {
    detail.error = why;
    return await finish(run, jobId, detail, 'failed');
  }

  /** Tells the person who started the run, once, that it ended or stopped by itself. */
  async function announce(runId: string): Promise<void> {
    const run = await runs.get(runId);
    if (run === null || run.startedBy === null) return;
    const detail = readDetail(run);
    if (detail.announced) return;
    detail.announced = true;
    if (!(await runs.update(runId, { detail }, { statuses: [run.status] }, now()))) return;
    try {
      const { t } = await translatorFor(meta, run.startedBy);
      const name = (await index.entryOf(run.scope).catch(() => null))?.name ?? run.scope;
      const language = detail.tag;
      const values = { name, language, written: String(detail.written), total: String(detail.total), needYou: String(detail.needYou.length), failed: String(detail.failed.length) };
      const title =
        run.status === 'done'
          ? t('email:translationsFilled.doneTitle', { ...values, defaultValue: '{name} filled in {language}' })
          : run.status === 'failed'
            ? t('email:translationsFilled.failedTitle', { ...values, defaultValue: 'Filling {name} in {language} failed' })
            : t('email:translationsFilled.stoppedTitle', { ...values, defaultValue: 'Filling {name} in {language} stopped' });
      const body = t('email:translationsFilled.body', { ...values, defaultValue: '{written} of {total} words written · {needYou} need you · {failed} failed' });
      await notify(meta, { userId: run.startedBy, kind: TRANSLATIONS_FILLED_KIND, title, body, actionUrl: `/studio/translations?scope=${encodeURIComponent(run.scope)}&locale=${encodeURIComponent(language)}&run=${encodeURIComponent(runId)}` }, { ...(deps.hub === undefined ? {} : { hub: deps.hub }), email: false });
    } catch {
      // The notice is a courtesy; the run ended whatever it does.
    }
  }

  // --- a person's moves --------------------------------------------------------

  async function mustGet(id: string): Promise<TranslationRun> {
    const run = await runs.get(id);
    if (run === null) throw new NotFoundError(`No fill run "${id}".`);
    return run;
  }

  /** Whether the run's head job is calling the model now. */
  async function inHand(run: TranslationRun): Promise<'pending' | 'running' | 'over'> {
    if (run.jobId === null) return 'over';
    const job = await meta.db.selectFrom('adminium_jobs').select(['status']).where('id', '=', run.jobId).executeTakeFirst();
    if (job?.status === 'pending') return 'pending';
    if (job?.status === 'running') return 'running';
    return 'over';
  }

  /** Stops after the batch in hand. */
  async function pause(id: string) {
    const run = await mustGet(id);
    if (run.status === 'paused') return await view(id);
    if (!(await runs.update(id, { status: 'paused' }, { statuses: ['queued', 'running'] }, now()))) throw new AppError(409, 'ERR_I18N_RUN_STATE', `The run is ${run.status}: only a running run pauses.`);
    publish(id, { status: 'paused' });
    return await view(id);
  }

  /** Goes on, from where it stopped. A cap is raised here, for a run that stopped at it. */
  async function resume(id: string, actor: FillActor, capTokens?: number) {
    const run = await mustGet(id);
    if (run.status !== 'paused') throw new AppError(409, 'ERR_I18N_RUN_STATE', `The run is ${run.status}: only a paused run resumes.`);
    if (capTokens !== undefined && !actor.mayChoose && capTokens > (actor.limit ?? DEFAULT_AI_RUN_LIMIT)) {
      throw new AppError(403, 'FORBIDDEN', `One run of yours may spend ${String(actor.limit ?? DEFAULT_AI_RUN_LIMIT)} tokens at most: the limit your role has.`, { permission: 'system:llm:run' });
    }
    const hand = await inHand(run);
    if (hand === 'running') throw new AppError(409, 'ERR_I18N_RUN_BUSY', 'The batch in hand is still being written: resume it in a moment.');
    const detail = readDetail(run);
    detail.stopped = null;
    detail.announced = false;
    if (!(await runs.update(id, { status: 'queued', detail, ...(capTokens === undefined ? {} : { capTokens }) }, { statuses: ['paused'], ...(run.jobId === null ? {} : { jobId: run.jobId }) }, now()))) {
      throw new AppError(409, 'ERR_I18N_RUN_STATE', 'The run changed meanwhile: look again.');
    }
    if (hand !== 'pending') await queueNext(id, run.jobId, now());
    publish(id, { status: 'queued' });
    return await view(id);
  }

  /** Stops for good; what it wrote stays, as drafts. */
  async function cancel(id: string) {
    const run = await mustGet(id);
    if (run.status === 'cancelled') return await view(id);
    if (!(await runs.update(id, { status: 'cancelled', finishedAt: now(), reservedTokens: 0 }, { statuses: ['queued', 'running', 'paused'] }, now()))) {
      throw new AppError(409, 'ERR_I18N_RUN_STATE', `The run is ${run.status} already.`);
    }
    publish(id, { status: 'cancelled' });
    return await view(id);
  }

  /**
   * Stops the run first, then takes its drafts away: all but those a person
   * approved, and those a person changed since (they are the person's now).
   * The tokens it spent are spent.
   */
  async function undo(id: string, by: string | null) {
    const run = await mustGet(id);
    if (run.status === 'undone') return { ...(await view(id)), stoppedFirst: false };
    const stopped = run.status === 'queued' || run.status === 'running' || run.status === 'paused';
    if (!(await runs.update(id, { status: 'undone', finishedAt: run.finishedAt ?? now(), reservedTokens: 0 }, { statuses: [run.status] }, now()))) throw new AppError(409, 'ERR_I18N_RUN_STATE', 'The run changed meanwhile: look again.');
    const at = now();
    const { removed, approvedKept } = await words.undoRun(id, { updatedBy: by, at });
    const fresh = (await runs.get(id)) ?? run;
    const detail = readDetail(fresh);
    detail.undone = { at, removed, approvedKept, personKept: Math.max(0, detail.written - removed - approvedKept) };
    await runs.update(id, { detail }, {}, now());
    if (removed > 0) {
      if (run.scope === 'workspace') deps.emailWordsChanged?.();
      await deps.announce?.(run.scope, at);
    }
    publish(id, { status: 'undone' });
    return { ...(await view(id)), stoppedFirst: stopped };
  }

  /** Asks again for one word a person turned down (or that needs them), with the text and why. Nothing is written: the person uses it. */
  async function suggest(id: string, part: string, key: string, rejected: string | undefined, reason: string | undefined) {
    const run = await mustGet(id);
    if (run.status === 'undone') throw new AppError(409, 'ERR_I18N_RUN_STATE', 'The run was undone.');
    const ground = await groundOf(run.scope, run.install, run.locale);
    const source = ground.entry.source;
    const one = ground.views.find((view_) => view_.word.part === part && view_.word.key === key);
    if (one === undefined) throw new AppError(422, 'ERR_I18N_UNKNOWN_KEY', `"${key}" is no word of ${source.scope}'s ${part} part.`);
    if (one.lock !== null) throw new AppError(422, 'ERR_I18N_LOCKED', `"${key}" is locked.`);
    const detail = readDetail(run);
    const held = detail.needYou.find((item) => item.part === part && item.key === key);
    const text = rejected ?? held?.text ?? one.edit?.value ?? '';
    const why = reason ?? held?.problems.join(' ') ?? 'A person turned it down.';
    if (run.spentIn + run.spentOut >= run.capTokens) throw new AppError(422, 'ERR_I18N_RUN_CAP', 'The run has spent its cap.');
    const word = fillWordOf(source, one);
    const system = fillSystem({ tag: ground.language.tag, name: ground.language.name }, detail.terms, source.plural);
    const resolved = await deps.connections.runner(run.connectionId as Parameters<FillConnections['runner']>[0], run.model ?? '');
    const heldTokens = reservationOf(resolved.provider, resolved.model, [word], ground.language.tag, system);
    if (deps.connections.isOperator(resolved.connectionId)) {
      const left = await deps.operatorAi.left();
      if (left !== null && left < heldTokens.input + heldTokens.maxTokens + heldTokens.thinking) throw new AppError(422, 'ERR_AI_USED_UP', 'The AI this server includes is used up.');
    }
    let answer: string | null = null;
    try {
      const result = await resolved.runner.run({ system, messages: [{ role: 'user', content: [{ type: 'text', text: suggestUser(word, text, why) }] }], tools: [], model: resolved.model, maxTokens: heldTokens.maxTokens, effort: 'low' });
      const reply = result.blocks.flatMap((block) => (block.type === 'text' ? [block.text] : [])).join('');
      await runs.settle(id, { input: result.usage?.inputTokens ?? heldTokens.input, output: result.usage?.outputTokens ?? estimateTokens(reply) }, now());
      const read = result.stop === 'max_tokens' ? null : readAnswer(reply, ['w1']);
      answer = read !== null && read.ok ? (read.words.get('w1') ?? null) : null;
    } catch (error) {
      if (error instanceof ProviderError) {
        await runs.settle(id, { input: 0, output: 0 }, now());
        if (error.code === 'rate_limit') throw new AppError(429, 'ERR_AI_RATE_LIMIT', 'The AI provider asks to wait: try again in a moment.', { retryAfterMs: error.retryAfterMs ?? RATE_LIMIT_WAIT_MS });
        throw new AppError(502, 'ERR_AI_PROVIDER', `The AI provider failed: ${error.message}`);
      }
      throw error;
    }
    if (answer === null) throw new AppError(502, 'ERR_AI_PROVIDER', 'The answer could not be read: try again.');
    const problems = [...fillProblems(answer, word.english, pluralOf(source, one)), ...ownProblems(source, one.word, answer, ground.language.tag)];
    const suggestion = { text: answer, problems, at: now() };
    // Kept on the run's word that needs a person, so the card shows it after a reload.
    const fresh = await runs.get(id);
    if (fresh !== null) {
      const latest = readDetail(fresh);
      const target = latest.needYou.find((item) => item.part === part && item.key === key);
      if (target !== undefined) {
        target.suggestion = suggestion;
        await runs.update(id, { detail: latest }, { statuses: [fresh.status] }, now());
      }
    }
    return { part, key, english: word.english, text: answer, problems };
  }

  /** "Try again": the failed words (or the ones named) go back in the queue, and a run that ended goes on. */
  async function retry(id: string, keys: readonly { part: string; key: string }[] | undefined) {
    const run = await mustGet(id);
    if (run.status === 'undone' || run.status === 'cancelled') throw new AppError(409, 'ERR_I18N_RUN_STATE', `The run was ${run.status === 'undone' ? 'undone' : 'cancelled'}.`);
    if (run.status === 'queued' || run.status === 'running') throw new AppError(409, 'ERR_I18N_RUN_STATE', 'The run is still going: its failed words are tried again when it is done.');
    if ((await inHand(run)) === 'running') throw new AppError(409, 'ERR_I18N_RUN_BUSY', 'The batch in hand is still being written: try again in a moment.');
    const detail = readDetail(run);
    const wanted = keys === undefined ? null : new Set(keys.map((one) => keyOf(one.part, one.key)));
    const again = detail.failed.filter((one) => wanted === null || wanted.has(keyOf(one.part, one.key)));
    if (again.length === 0) throw new AppError(422, 'ERR_I18N_NOTHING_TO_FILL', 'No failed word of the run was named.');
    const back = new Set(again.map((one) => keyOf(one.part, one.key)));
    detail.failed = detail.failed.filter((one) => !back.has(keyOf(one.part, one.key)));
    detail.queue = [...again.map((one) => ({ part: one.part, key: one.key, tries: 0 })), ...detail.queue];
    detail.stopped = null;
    detail.error = null;
    detail.strikes = 0;
    detail.announced = false;
    const failedKeys = detail.failed.map(({ part, key }) => ({ part, key }));
    if (!(await runs.update(id, { status: 'queued', detail, failedKeys, finishedAt: null }, { statuses: [run.status], ...(run.jobId === null ? {} : { jobId: run.jobId }) }, now()))) {
      throw new AppError(409, 'ERR_I18N_RUN_STATE', 'The run changed meanwhile: look again.');
    }
    await queueNext(id, run.jobId, now());
    publish(id, { status: 'queued' });
    return await view(id);
  }

  /** At start: a run that should be going and has no head job waiting or working gets one. */
  async function sweep(): Promise<number> {
    let queued = 0;
    for (const run of await runs.listByStatus(['queued', 'running'])) {
      if ((await inHand(run)) !== 'over') continue;
      if (await queueNext(run.id, run.jobId, now())) queued += 1;
    }
    return queued;
  }

  // --- what the screens read ---------------------------------------------------

  async function view(id: string) {
    const run = await mustGet(id);
    const detail = readDetail(run);
    const drafts = await meta.db
      .selectFrom('adminium_translations')
      .select((eb) => eb.fn.countAll().as('n'))
      .where('runId', '=', id)
      .where('approvedAt', 'is', null)
      .executeTakeFirst();
    const needYou = [];
    for (const one of detail.needYou) {
      const row = await words.get({ scope: run.scope, install: run.install, locale: run.locale, namespace: one.part, key: one.key });
      needYou.push({ ...one, resolved: row !== null });
    }
    const starter = run.startedBy === null ? null : await meta.db.selectFrom('adminium_users').select(['id', 'name']).where('id', '=', run.startedBy).executeTakeFirst();
    const connection = run.connectionId === null ? null : await deps.connections.find(run.connectionId).catch(() => null);
    const price: AboutPrice | null = connection === null || run.model === null ? null : aboutPrice(connection.provider, run.model, run.spentIn, run.spentOut);
    return {
      id: run.id,
      scope: run.scope,
      install: run.install,
      locale: run.locale,
      tag: detail.tag,
      status: run.status,
      stopped: detail.stopped,
      connectionId: run.connectionId,
      model: run.model,
      capTokens: run.capTokens,
      reservedTokens: run.reservedTokens,
      spentIn: run.spentIn,
      spentOut: run.spentOut,
      price,
      parts: detail.parts,
      terms: detail.terms,
      total: detail.total,
      written: detail.written,
      left: detail.queue.length,
      skipped: detail.skipped,
      batches: detail.batches,
      drafts: Number(drafts?.n ?? 0),
      needYou,
      failed: detail.failed,
      waitUntil: detail.waitUntil,
      error: detail.error,
      undone: detail.undone,
      startedBy: starter === undefined || starter === null ? null : { id: starter.id, name: starter.name },
      createdAt: run.createdAt,
      updatedAt: run.updatedAt,
      finishedAt: run.finishedAt,
    };
  }

  async function list(which: { scope: string; install: string; locale: string }) {
    const tag = bcp47(which.locale);
    const items = await runs.list({ scope: which.scope, install: which.install, locale: storeLocaleOf(tag), limit: 20 });
    const out = [];
    for (const run of items) out.push(await view(run.id));
    return out;
  }

  /** The drafts nobody approved, per language: what customers do not see while a language's switch is off. */
  async function hiddenDrafts(): Promise<Map<string, number>> {
    const rows = await meta.db
      .selectFrom('adminium_translations')
      .select(['locale', (eb) => eb.fn.countAll().as('n')])
      .where('origin', '=', 'ai')
      .where('approvedAt', 'is', null)
      .groupBy('locale')
      .execute();
    return new Map(rows.map((row) => [row.locale, Number(row.n)]));
  }

  return { estimate, start, step, pause, resume, cancel, undo, suggest, retry, sweep, view, list, hiddenDrafts, connectionOf };
}

export type FillService = ReturnType<typeof createFillService>;
