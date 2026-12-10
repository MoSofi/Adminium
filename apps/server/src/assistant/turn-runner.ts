// SPDX-License-Identifier: AGPL-3.0-only
/**
 * One turn: the conversation between the model and this instance's own data,
 * from what the person typed to what the modal ends up showing.
 *
 * The loop, once per round, at most {@link ASSISTANT_MAX_ROUNDS} times:
 *
 *   ask the provider → read the reply against the turn contract
 *     · unreadable → send the errors back as a repair, up to twice; a third
 *       failure ends the turn
 *     · `calls`  → run the tools, append the results, go round again
 *     · `ask`    → stop and wait for the person
 *     · `result` → validate the draft with the HOST PAGE's own acceptor;
 *                  invalid, hand back the page's complaints (one repair) and
 *                  go round again; valid, compute the diff and stop
 *     · nothing  → a plain answer; stop
 *
 * Before the last round the model is TOLD it is the last, so it answers with
 * what it has rather than spending it on one more lookup.
 *
 * WHY IT IS A PURE FUNCTION. Everything that touches the world arrives as an
 * argument: the provider client, the tool executor, the clock, the progress
 * sink. So a whole conversation can be scripted in a test with no network, no
 * job runtime and no meta store, and the job handler is left owning only what
 * it should — persistence and the channel.
 *
 * WHAT IT WILL NOT DO. There is no branch here that writes anything. The
 * terminal move is a validated draft; a person decides what happens to it.
 */

import {
  ASSISTANT_MAX_CALLS_PER_REPLY,
  ASSISTANT_MAX_CALLS_PER_TURN,
  ASSISTANT_MAX_ROUNDS,
  ASSISTANT_SCHEMA_VERSION,
  ASSISTANT_STEP_ICON_FALLBACK,
  ASSISTANT_STEP_ICONS,
  assistantArtefactErrorsMessage,
  assistantLineDiff,
  assistantMoveOf,
  assistantStepEventMessage,
  assistantToolResultsMessage,
  parseAssistantTurn,
  type AssistantActionKind,
  type AssistantAsk,
  type AssistantProposal,
  type AssistantResult,
  type AssistantStepEvent,
  type AssistantToolResult,
  ProviderError,
  type AssistantDiffLine,
  type AssistantTurnV1,
  type LlmValidationError,
  type ProviderClient,
  type ProviderRunner,
  type RunTool,
} from '@adminium/llm';

import { buildRepairMessage, DEFAULT_MAX_REPAIRS, type RunFailureError } from '../llm/direct-runner.js';
import type { AssistantBoardChange, AssistantDocument, AssistantRead, AssistantToolOutcome } from './types.js';

/** A message as it goes to the provider and as the transcript stores it. */
export interface TurnMessage {
  role: 'user' | 'assistant';
  content: string;
}

/** One step row, as it is stored and as the modal draws it. */
export interface TurnStep {
  id: string;
  state: 'started' | 'done' | 'failed';
  icon: string;
  label: string;
  detail: string;
  tables: string[];
  /** Set only on the page-read step; the dashboard words it. */
  facts?: Record<string, string | number | boolean>;
}

/** What the runner is asked to do. */
export interface TurnRunInput {
  client: ProviderClient;
  /**
   * The provider's own tool calls, where it has them (Anthropic): each round is asked through `runner` with the
   * tools offered natively, and a native call is read as the same `calls` reply the JSON contract describes, so
   * everything after it is unchanged. A reply in the JSON contract is still read as before.
   *
   * Why (live, 2026-12-06): asked to write its calls as JSON text, Claude Sonnet 5.5 sometimes wrote its own
   * trained call syntax instead (`<invoke name="describe_schema">`), once looping on it until 8,000 tokens were
   * spent; Haiku 4.5 wrapped calls in `<function_calls>`. Offered as real tools, there is nothing to improvise.
   */
  native?: { runner: ProviderRunner; tools: readonly { name: string; description: string; args: unknown }[] } | undefined;
  model: string;
  provider: string;
  maxTokens: number;
  /** The prompt the context built, already filled. */
  system: string;
  /**
   * The page's own facts, as the first step reports them.
   *
   * The runner opens every turn by saying what it read before it asked
   * anything — the page, and what the page holds. That is not decoration: a
   * person watching a draft appear is owed the same first line the model got,
   * and it is the only step that is TRUE by construction rather than because
   * a model said so. Absent means no such step (a harness that has no page).
   */
  pageFacts?: Record<string, string | number | boolean> | undefined;
  /** Earlier turns' messages, then this turn's opening message. */
  messages: readonly TurnMessage[];
  /**
   * What the page drafts: how a draft is projected for the diff and which
   * rows its details tab carries. `undefined` on a page that drafts nothing —
   * a reply is then checked against the contract that has no `result`, and
   * one that drafts anyway costs a repair like any other unreadable reply.
   */
  document?: Pick<AssistantDocument, 'projectForDiff' | 'details'> | undefined;
  /** The actions a reply may propose here: what the prompt offered. Absent or empty, `propose` is not a move. */
  propose?: readonly AssistantActionKind[] | undefined;
  /** Runs one tool call. Answers a failure as data; never throws for the model's mistakes. */
  execute: (call: { id: string; tool: string; args: Record<string, unknown> }) => Promise<AssistantToolOutcome>;
  /** Resolve the lines a `basedOn` document projects to, for the diff. */
  baseLines?: ((basedOn: string) => Promise<string[] | null>) | undefined;
  /**
   * The document open on the page, on a page where a draft made beside it is
   * a change to it (the email and report editors). A draft that names no base
   * of its own is compared with this one: without it, one sentence added to
   * an open template read as every field of it being new.
   */
  openDocumentId?: string | undefined;
  /** What a base document is called, for the diff's heading. */
  baseName?: ((id: string) => Promise<string | null>) | undefined;
  /** Accept the drafted artefact with the host page's own validator. */
  accept: (artefact: Record<string, unknown>) => Promise<
    { ok: true; artefact: Record<string, unknown> } | { ok: false; errors: { path: string; code: string; message: string }[] }
  >;
  /**
   * Step events, as they happen — with the whole step list beside each one, so
   * a caller can both publish the event and persist the card a reload would
   * have to draw.
   */
  onStep?:
    | ((event: AssistantStepEvent, percent: number, steps: readonly TurnStep[]) => void | Promise<void>)
    | undefined;
  /**
   * Asked before every provider round: may another be asked for? `false` ends
   * the turn as `reason: 'budget'`. The caller holds the day's allowance; the
   * runner only knows that there is something to ask.
   */
  mayContinue?: (() => Promise<boolean>) | undefined;
  /**
   * Told what each provider round cost, as soon as it is known, so what a
   * person has used is counted while the turn is still spending.
   */
  onRound?:
    | ((round: {
        system: string;
        messages: readonly TurnMessage[];
        reply: string;
        usage?: { inputTokens: number; outputTokens: number } | undefined;
      }) => Promise<void>)
    | undefined;
  /** Cooperative cancellation, checked at every round boundary. */
  signal?: AbortSignal | undefined;
  /** Repairs per round; the same budget the enrichment path uses. */
  maxRepairs?: number | undefined;
  now?: (() => number) | undefined;
}

export type TurnOutcome =
  | {
      status: 'done';
      say: string;
      /** Add-on keys the reply pointed at, as the model wrote them: unchecked. */
      suggest: string[];
      /** What the person might ask next, after an answer in words. Empty beside a draft, which carries its own. */
      followups: string[];
      /** Present when the model produced a draft. */
      result: TurnResult | null;
      /** What the reply asked the person to confirm, exactly as the model wrote it: UNCHECKED. */
      proposal: AssistantProposal | null;
      steps: TurnStep[];
      messages: TurnMessage[];
      sources: string[];
      /** Every read of rows this turn made, as it happened: what came back of how much. */
      reads: AssistantRead[];
      /** Boards the tools changed, each with its change to undo. */
      boards: AssistantBoardChange[];
      tokensIn: number;
      tokensOut: number;
    }
  | {
      status: 'awaiting_picks';
      say: string;
      ask: AssistantAsk;
      steps: TurnStep[];
      messages: TurnMessage[];
      sources: string[];
      /** Every read of rows this turn made, as it happened: what came back of how much. */
      reads: AssistantRead[];
      /** Boards the tools changed, each with its change to undo. */
      boards: AssistantBoardChange[];
      tokensIn: number;
      tokensOut: number;
    }
  | {
      status: 'failed';
      errors: RunFailureError[];
      /**
       * `model-format` when the turn ended because the model kept answering
       * in a way the reply contract cannot read (unreadable, empty, or in
       * its own tool format) after every repair it is allowed. It is the
       * MODEL that cannot do this, not this request: the person is told to
       * choose another, not to try again.
       */
      reason?: 'model-format' | 'budget';
      steps: TurnStep[];
      messages: TurnMessage[];
      sources: string[];
      /** Every read of rows this turn made, as it happened: what came back of how much. */
      reads: AssistantRead[];
      /** Boards the tools changed, each with its change to undo. */
      boards: AssistantBoardChange[];
      tokensIn: number;
      tokensOut: number;
    }
  | { status: 'cancelled'; steps: TurnStep[]; messages: TurnMessage[]; sources: string[]; reads: AssistantRead[]; boards: AssistantBoardChange[]; tokensIn: number; tokensOut: number };

/** The drafted document and everything the result card shows beside it. */
export interface TurnResult {
  title: string;
  meta: string;
  workTitle: string | null;
  basedOn: string | null;
  artefact: Record<string, unknown>;
  warning: string | null;
  /** The page's own rows, as kinds the dashboard words. */
  details: { kind: string; args: Record<string, string | number> }[];
  /** What the model added, in its own words. */
  modelDetails: { label: string; value: string }[];
  checks: string[];
  /** What was asked and the draft does not do, each with why: the model's words, drawn as their own row. */
  leftOut: { what: string; why: string }[];
  followups: string[];
  /** `connection.table` names this turn read. */
  sources: string[];
  diff: {
    against: string | null;
    /** What the document it is compared with is called, when that could be read. */
    againstName?: string;
    adds: number;
    dels: number;
    lines: AssistantDiffLine[];
    truncated: boolean;
  };
}

/** A cap the model went past is reported to it, not enforced by silence. */
const CALL_CAP_MESSAGE = `You have used the ${String(ASSISTANT_MAX_CALLS_PER_TURN)} tool calls this request allows. Answer with what you have, or ask the person a question.`;

/**
 * Said before the LAST round. A model that is never told its rounds are
 * numbered spends the last one the way it spent the others — on one more
 * lookup — and the turn ends with the reading done and nothing written.
 */
const LAST_ROUND_MESSAGE =
  'This is your last reply for this request. Do not call a tool: answer with what you have, or ask the person a question.';

const ROUND_CAP_ERROR: LlmValidationError = {
  code: 'LLM_SCHEMA_INVALID',
  severity: 'fatal',
  path: '',
  message: `The assistant took more than ${String(ASSISTANT_MAX_ROUNDS)} rounds without reaching an answer.`,
};

/** The stand-in error of a turn stopped by the day's allowance; the job words it from what it knows. */
const BUDGET_ERROR: LlmValidationError = {
  code: 'LLM_SCHEMA_INVALID',
  severity: 'fatal',
  path: '',
  message: 'Today\'s allowance for the assistant is used up.',
};

/** What a step looks like as a native tool's input: the same three fields a call's `step` has in the JSON contract. */
const STEP_INPUT_SCHEMA = {
  type: 'object',
  properties: {
    icon: { type: 'string', enum: [...ASSISTANT_STEP_ICONS] },
    label: { type: 'string', description: 'What the person sees while it runs, at most 60 characters.' },
    detail: { type: 'string', description: 'One more line, at most 160 characters.' },
  },
  required: ['icon', 'label', 'detail'],
  additionalProperties: false,
} as const;

/** Said after the system prompt when the tools are offered natively. Kept out of the pinned templates on purpose. */
export const NATIVE_TOOLS_NOTE =
  'The tools above are also offered as the API\'s own tools, each taking "args" and "step" as a call in "calls" does. Call them that way or in "calls", never both in one reply and never as XML or other text. Your other replies stay one JSON object as described.';

/** The session's tools as the provider's own: input `{ args, step }`, so a native call says what a JSON call says. */
export function nativeToolsOf(tools: readonly { name: string; description: string; args: unknown }[]): RunTool[] {
  return tools.map((tool) => ({
    name: tool.name,
    description: tool.description,
    inputSchema: {
      type: 'object',
      properties: { args: tool.args ?? { type: 'object' }, step: STEP_INPUT_SCHEMA },
      required: ['args', 'step'],
      additionalProperties: false,
    },
  }));
}

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/**
 * One round through the provider's own tool calls, read back as the reply the JSON contract describes: native calls
 * become `calls` (ids shortened to the contract's 24 characters, a missing step given one), words beside them become
 * `say`. A reply with no call is its text, read exactly as a JSON-contract reply. No text and no call is the same
 * `empty_response` the client gives.
 */
export async function nativeRound(
  native: NonNullable<TurnRunInput['native']>,
  tools: RunTool[],
  req: {
    system: string;
    messages: readonly TurnMessage[];
    model: string;
    maxTokens: number;
    round: number;
    signal?: AbortSignal | undefined;
    /**
     * Read a reply that holds no JSON object at all as a plain answer in `say`. Only where a page drafts nothing:
     * after a real tool result, Claude Sonnet 5.5 answered in plain words 3 times in 9 questions (live, 2026-12-06),
     * each costing a repair round that asked for the same words in JSON. A drafting page keeps the repair, or a
     * draft written as prose would be lost.
     */
    plainAnswers?: boolean | undefined;
  },
): Promise<{ text: string; usage?: { inputTokens: number; outputTokens: number } }> {
  const result = await native.runner.run({
    system: req.system,
    messages: req.messages.map((message) => ({ role: message.role, content: [{ type: 'text' as const, text: message.content }] })),
    tools,
    model: req.model,
    maxTokens: req.maxTokens,
    ...(req.signal === undefined ? {} : { signal: req.signal }),
  });
  const words = result.blocks.flatMap((block) => (block.type === 'text' ? [block.text] : [])).join('');
  const calls = result.blocks.flatMap((block) => (block.type === 'tool_call' ? [block] : [])).slice(0, ASSISTANT_MAX_CALLS_PER_REPLY);
  const usage = result.usage === undefined ? {} : { usage: result.usage };
  if (calls.length === 0) {
    if (words.trim() === '') {
      throw new ProviderError({ provider: native.runner.id, code: 'empty_response', message: `${native.runner.id}: response contained no text content${result.detail === undefined ? '' : ` (${result.detail})`}` });
    }
    if (req.plainAnswers === true && !words.includes('{')) {
      return { text: JSON.stringify({ schema_version: ASSISTANT_SCHEMA_VERSION, say: words.trim().slice(0, 2000) }), ...usage };
    }
    return { text: words, ...usage };
  }
  const text = JSON.stringify({
    schema_version: ASSISTANT_SCHEMA_VERSION,
    say: words.trim().slice(0, 2000),
    calls: calls.map((call, index) => {
      const step = isRecord(call.input['step']) ? call.input['step'] : {};
      const label = typeof step['label'] === 'string' && step['label'].trim() !== '' ? step['label'].slice(0, 60) : call.name.slice(0, 60);
      return {
        id: `r${String(req.round + 1)}c${String(index + 1)}`,
        tool: call.name,
        args: isRecord(call.input['args']) ? call.input['args'] : {},
        step: {
          icon: typeof step['icon'] === 'string' ? step['icon'] : ASSISTANT_STEP_ICON_FALLBACK,
          label,
          detail: typeof step['detail'] === 'string' ? step['detail'].slice(0, 160) : '',
        },
      };
    }),
  });
  return { text, ...usage };
}

export async function runAssistantTurn(input: TurnRunInput): Promise<TurnOutcome> {
  const maxRepairs = input.maxRepairs ?? DEFAULT_MAX_REPAIRS;
  const nativeTools = input.native === undefined ? [] : nativeToolsOf(input.native.tools);
  const messages: TurnMessage[] = input.messages.map((message) => ({ ...message }));

  const steps: TurnStep[] = [];
  const sources: string[] = [];
  // What each row read really covered. The line under an answer is built from these, by the
  // server: never from what the model says it read.
  const reads: AssistantRead[] = [];
  // Boards the tools changed: each a card under the answer, with its Undo.
  const boards: AssistantBoardChange[] = [];
  const usage = { tokensIn: 0, tokensOut: 0 };
  let callsUsed = 0;
  // Two budgets, because they are two different mistakes: a reply the contract cannot READ
  // (unparseable, empty, the model's own tool format), and a draft the page cannot USE. Sharing
  // one let a model that stumbled on the format twice have no repair left for its first draft.
  let formatRepairs = 0;
  let draftRepairs = 0;

  // The page-read step, before the first provider call. It is published
  // `done`: the read already happened — `pageFacts` is what built the prompt
  // this turn is about to send, so there is no moment when it is pending.
  if (input.pageFacts !== undefined) {
    const read: TurnStep = {
      id: 'page',
      state: 'done',
      icon: 'file-search',
      // Empty on purpose: `facts` is what this step SAYS, and the sentence
      // that says it is the dashboard's — in the operator's own language.
      label: '',
      detail: '',
      tables: [],
      facts: input.pageFacts,
    };
    steps.push(read);
    await publish(input, read, 0, { kind: 'ready' }, steps);
  }

  const stopped = (): TurnOutcome => ({
    status: 'cancelled',
    steps,
    messages,
    sources,
    reads,
    boards,
    tokensIn: usage.tokensIn,
    tokensOut: usage.tokensOut,
  });

  const failed = (errors: RunFailureError[], reason?: 'model-format' | 'budget'): TurnOutcome => ({
    status: 'failed',
    errors,
    ...(reason === undefined ? {} : { reason }),
    steps,
    messages,
    sources,
    reads,
    boards,
    tokensIn: usage.tokensIn,
    tokensOut: usage.tokensOut,
  });

  for (let round = 0; round < ASSISTANT_MAX_ROUNDS; round += 1) {
    if (input.signal?.aborted ?? false) return stopped();
    if (input.mayContinue !== undefined && !(await input.mayContinue())) return failed([BUDGET_ERROR], 'budget');
    if (round > 0 && round === ASSISTANT_MAX_ROUNDS - 1) messages.push({ role: 'user', content: LAST_ROUND_MESSAGE });

    let reply: { text: string; usage?: { inputTokens: number; outputTokens: number } };
    try {
      reply =
        input.native === undefined
          ? await input.client.complete({
              system: input.system,
              messages: messages.map((message) => ({ ...message })),
              model: input.model,
              maxTokens: input.maxTokens,
              // Zero, always. A provider that ignores the field samples at its own
              // default; one that honours it gives the same draft twice.
              temperature: 0,
            })
          : await nativeRound(input.native, nativeTools, {
              system: input.system,
              messages,
              model: input.model,
              maxTokens: input.maxTokens,
              round,
              signal: input.signal,
              plainAnswers: input.document === undefined,
            });
    } catch (error) {
      // An EMPTY reply is the model's doing, not the wire's: some answer a request for JSON with
      // a call in their own tool format and no text. It is sent back like any reply that cannot
      // be read, with a line that says what was wrong.
      if (error instanceof ProviderError && error.code === 'empty_response') {
        if (formatRepairs >= maxRepairs) return failed([providerFailure(error, input.provider)], 'model-format');
        formatRepairs += 1;
        // Its empty turn is kept in the record as a word: a provider refuses a message with no text in it.
        messages.push({ role: 'assistant', content: EMPTY_REPLY_PLACEHOLDER });
        messages.push({ role: 'user', content: emptyReplyMessage(error.toolCalls ?? []) });
        continue;
      }
      // A transport or config failure is not something a re-prompt can fix.
      return failed([providerFailure(error, input.provider)]);
    }
    usage.tokensIn += reply.usage?.inputTokens ?? 0;
    usage.tokensOut += reply.usage?.outputTokens ?? 0;
    await input.onRound?.({ system: input.system, messages, reply: reply.text, usage: reply.usage });

    const parsed = parseAssistantTurn(reply.text, undefined, { document: input.document !== undefined, propose: input.propose ?? [] });
    if (!parsed.ok) {
      // A model that DECLINED said so in the contract's own way: that is an answer, not a format it cannot follow.
      const declined = parsed.errors.some((error) => error.code === 'LLM_MODEL_DECLINED');
      if (formatRepairs >= maxRepairs) return failed([...parsed.errors], declined ? undefined : 'model-format');
      formatRepairs += 1;
      messages.push({ role: 'assistant', content: reply.text });
      messages.push({ role: 'user', content: buildRepairMessage(parsed.errors) });
      continue;
    }

    const turn: AssistantTurnV1 = parsed.turn;
    const move = assistantMoveOf(turn);

    if (move === 'ask') {
      messages.push({ role: 'assistant', content: reply.text });
      return {
        status: 'awaiting_picks',
        say: turn.say,
        ask: turn.ask as AssistantAsk,
        steps,
        messages,
        sources,
        reads,
        boards,
        tokensIn: usage.tokensIn,
        tokensOut: usage.tokensOut,
      };
    }

    if (move === 'calls') {
      const calls = turn.calls ?? [];
      messages.push({ role: 'assistant', content: reply.text });

      const remaining = ASSISTANT_MAX_CALLS_PER_TURN - callsUsed;
      if (remaining <= 0) {
        // The cap is told to the model rather than enforced by a silent empty
        // answer — a model that does not know why its calls stopped repeats
        // them until the rounds run out.
        messages.push({ role: 'user', content: CALL_CAP_MESSAGE });
        continue;
      }

      const results: AssistantToolResult[] = [];
      for (const call of calls.slice(0, remaining)) {
        if (input.signal?.aborted ?? false) return stopped();
        callsUsed += 1;
        const step: TurnStep = {
          id: call.id,
          state: 'started',
          icon: call.step.icon || ASSISTANT_STEP_ICON_FALLBACK,
          label: call.step.label,
          detail: call.step.detail,
          tables: [],
        };
        steps.push(step);
        await publish(input, step, round, null, steps);

        const outcome = await input.execute({ id: call.id, tool: call.tool, args: call.args });
        if (outcome.read !== undefined) reads.push(outcome.read);
        if (outcome.boardChange !== undefined) boards.push(outcome.boardChange);
        if (outcome.tables !== undefined) {
          for (const table of outcome.tables) {
            step.tables.push(table);
            if (!sources.includes(table)) sources.push(table);
          }
        }
        if (outcome.error !== undefined) {
          step.state = 'failed';
          await publish(input, step, round, { kind: 'warnings', count: 1 }, steps);
          results.push({ id: call.id, tool: call.tool, ok: false, error: outcome.error });
        } else {
          step.state = 'done';
          await publish(input, step, round, { kind: 'ready' }, steps);
          results.push({ id: call.id, tool: call.tool, ok: true, result: outcome.result });
        }
      }

      const dropped = calls.length - Math.min(calls.length, remaining);
      messages.push({ role: 'user', content: assistantToolResultsMessage(results) });
      if (dropped > 0) messages.push({ role: 'user', content: CALL_CAP_MESSAGE });
      continue;
    }

    if (move === 'result') {
      const result = turn.result as AssistantResult;
      const accepted = await input.accept(result.artefact);
      if (!accepted.ok) {
        // The page's own complaints, in the page's own words. It costs one
        // repair, the same as an unreadable reply, because it is the same
        // kind of mistake: the model produced something this instance cannot
        // use.
        if (draftRepairs >= maxRepairs) {
          return failed(
            accepted.errors.map((error) => ({
              code: 'LLM_SCHEMA_INVALID' as const,
              severity: 'fatal' as const,
              path: error.path,
              message: error.message,
            })),
          );
        }
        draftRepairs += 1;
        messages.push({ role: 'assistant', content: reply.text });
        messages.push({ role: 'user', content: assistantArtefactErrorsMessage(accepted.errors) });
        continue;
      }

      messages.push({ role: 'assistant', content: reply.text });
      const artefact = accepted.artefact;
      const basedOn = result.basedOn ?? null;
      // A `result` only parses on a page that has a document, so this is never the empty case.
      const draftLines = input.document?.projectForDiff(artefact) ?? [];
      // What it is compared with: the document it names, else the one open beside it.
      const comparedWith = basedOn ?? (input.openDocumentId === undefined || input.openDocumentId === '' ? null : input.openDocumentId);
      const baseLines = comparedWith === null ? null : ((await input.baseLines?.(comparedWith)) ?? null);
      const againstName = baseLines === null || comparedWith === null ? null : ((await input.baseName?.(comparedWith).catch(() => null)) ?? null);
      // No base means a new document, and every line of it is an addition —
      // which is what the card says above the lines.
      const diff = assistantLineDiff(baseLines, draftLines);

      return {
        status: 'done',
        say: turn.say,
        suggest: [...(turn.suggest ?? [])],
        followups: [],
        // The one action that saves this draft, when the reply carried it.
        proposal: turn.propose ?? null,
        result: {
          title: result.title,
          meta: result.meta,
          workTitle: result.workTitle ?? null,
          basedOn,
          artefact,
          warning: result.warning ?? null,
          // The page's own rows first, then whatever the model added. The
          // page's are KINDS the dashboard words; the model's are its own
          // label/value pairs and are shown as it wrote them.
          details: input.document?.details(artefact) ?? [],
          modelDetails: [...(result.details ?? [])],
          checks: [...(result.checks ?? [])],
          leftOut: [...(result.leftOut ?? [])],
          followups: [...(result.followups ?? [])],
          sources: [...sources],
          diff: {
            against: baseLines === null ? null : comparedWith,
            ...(againstName === null ? {} : { againstName }),
            adds: diff.adds,
            dels: diff.dels,
            lines: diff.lines,
            truncated: diff.truncated,
          },
        },
        steps,
        messages,
        sources,
        reads,
        boards,
        tokensIn: usage.tokensIn,
        tokensOut: usage.tokensOut,
      };
    }

    if (move === 'propose') {
      messages.push({ role: 'assistant', content: reply.text });
      return {
        status: 'done',
        say: turn.say,
        suggest: [...(turn.suggest ?? [])],
        followups: [],
        result: null,
        proposal: turn.propose ?? null,
        steps,
        messages,
        sources,
        reads,
        boards,
        tokensIn: usage.tokensIn,
        tokensOut: usage.tokensOut,
      };
    }

    // A plain answer: no move, just words. With no words either it is nothing at all, and the
    // person would be shown an empty bubble as if it were an answer: asked again, like any reply
    // that cannot be read.
    if (turn.say.trim() === '') {
      if (formatRepairs >= maxRepairs) return failed([{ code: 'LLM_SCHEMA_INVALID', severity: 'fatal', path: 'say', message: NOTHING_SAID_MESSAGE }], 'model-format');
      formatRepairs += 1;
      messages.push({ role: 'assistant', content: reply.text });
      messages.push({ role: 'user', content: buildRepairMessage([{ code: 'LLM_SCHEMA_INVALID', severity: 'fatal', path: 'say', message: NOTHING_SAID_MESSAGE }]) });
      continue;
    }
    messages.push({ role: 'assistant', content: reply.text });
    return {
      status: 'done',
      say: turn.say,
      suggest: [...(turn.suggest ?? [])],
      followups: [...(turn.followups ?? [])],
      result: null,
      proposal: null,
      steps,
      messages,
      sources,
    reads,
    boards,
      tokensIn: usage.tokensIn,
      tokensOut: usage.tokensOut,
    };
  }

  return failed([ROUND_CAP_ERROR]);
}

/** Said to a model that made no move and wrote nothing. */
const NOTHING_SAID_MESSAGE = 'Your reply made no move and "say" is empty. Answer the person in "say", or use "calls" or "ask".';

/** What stands in the transcript for a reply that had no text. */
export const EMPTY_REPLY_PLACEHOLDER = '(no text)';

/**
 * Said to a model whose reply had no text. When it used its own tool format,
 * the names are given back, so it can see the call it made is the mistake:
 * here a tool is asked for INSIDE the JSON reply, under `calls`.
 */
export function emptyReplyMessage(toolCalls: readonly string[]): string {
  const what =
    toolCalls.length > 0
      ? `Your reply had no text: you called ${toolCalls.map((name) => JSON.stringify(name)).join(', ')} in your own tool format, which does nothing here.`
      : 'Your reply was empty.';
  return [
    what,
    'Reply with ONE JSON object matching the turn schema, and nothing else.',
    'To read data, name one of the tools listed above in "calls" INSIDE that object.',
  ].join('\n');
}

/** Publish one step row's state on the job channel. */
async function publish(
  input: TurnRunInput,
  step: TurnStep,
  round: number,
  note: AssistantStepEvent['note'],
  steps: readonly TurnStep[],
): Promise<void> {
  if (input.onStep === undefined) return;
  const percent = Math.min(100, Math.round(((round + 1) * 100) / ASSISTANT_MAX_ROUNDS));
  await input.onStep(
    {
      kind: 'step',
      id: step.id,
      state: step.state,
      icon: step.icon as AssistantStepEvent['icon'],
      label: step.label,
      detail: step.detail,
      tables: [...step.tables],
      ...(step.facts === undefined ? {} : { facts: step.facts }),
      note,
    },
    percent,
    steps,
  );
}

/** A provider transport failure, with the key already scrubbed by the client. */
function providerFailure(error: unknown, provider: string): RunFailureError {
  if (error instanceof ProviderError) {
    return { kind: 'provider', provider: error.provider, code: error.code, message: error.message };
  }
  return {
    kind: 'provider',
    provider,
    code: 'unknown',
    message: error instanceof Error ? error.message : String(error),
  };
}

/** Serialize a step event for a job progress message. */
export { assistantStepEventMessage };
