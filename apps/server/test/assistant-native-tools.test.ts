// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The assistant on a provider's own tool calls (Anthropic).
 *
 * Live on 2026-12-06, asked to write its tool calls as JSON text, Claude Sonnet 5.5 sometimes wrote its own trained
 * syntax instead (`<invoke name="describe_schema">`), once until 8,000 tokens were spent. Offered as real tools, a
 * call arrives as a call. These prove that a native call is read as the same `calls` reply the JSON contract
 * describes, so the loop after it (steps, tool results, repairs, caps) is the one already tested.
 */
import { ASSISTANT_SCHEMA_VERSION, type ProviderRunner, type RunRequest, type RunResult } from '@adminium/llm';
import { describe, expect, it } from 'vitest';

import { nativeRound, nativeToolsOf, runAssistantTurn, type TurnMessage } from '../src/assistant/turn-runner.js';

const TOOLS = [{ name: 'aggregate', description: 'Counts and sums.', args: { type: 'object', properties: { table: { type: 'string' } }, required: ['table'] } }];

/** A runner that answers from a script and keeps what it was asked. */
function scriptedRunner(script: RunResult[]): { runner: ProviderRunner; asked: RunRequest[] } {
  const asked: RunRequest[] = [];
  return {
    asked,
    runner: {
      id: 'anthropic',
      run: (req) => {
        asked.push(req);
        const next = script.shift();
        if (next === undefined) throw new Error('the script ran out');
        return Promise.resolve(next);
      },
    },
  };
}

const CALL: RunResult = {
  blocks: [
    { type: 'text', text: 'Counting.' },
    { type: 'tool_call', id: 'toolu_01Db7PFnjzr1ntDjuw4qUKKXlongerthanthecontract', name: 'aggregate', input: { args: { table: 'main.orders' }, step: { icon: 'database', label: 'Counting the orders', detail: 'main.orders' } } },
  ],
  stop: 'tool_calls',
  malformed: [],
  usage: { inputTokens: 100, outputTokens: 20 },
};

describe('a native tool call', () => {
  it('offers each tool with { args, step } as its input', () => {
    const [tool] = nativeToolsOf(TOOLS);
    expect(tool?.name).toBe('aggregate');
    expect(tool?.inputSchema).toMatchObject({ required: ['args', 'step'], properties: { args: TOOLS[0]?.args } });
  });

  it('is read as the JSON contract\'s calls, with a short id, its step and its words', async () => {
    const { runner } = scriptedRunner([CALL]);
    const reply = await nativeRound({ runner, tools: TOOLS }, nativeToolsOf(TOOLS), { system: 's', messages: [{ role: 'user', content: 'How many orders?' }], model: 'm', maxTokens: 100, round: 0 });
    expect(JSON.parse(reply.text)).toEqual({
      schema_version: ASSISTANT_SCHEMA_VERSION,
      say: 'Counting.',
      calls: [{ id: 'r1c1', tool: 'aggregate', args: { table: 'main.orders' }, step: { icon: 'database', label: 'Counting the orders', detail: 'main.orders' } }],
    });
    expect(reply.usage).toEqual({ inputTokens: 100, outputTokens: 20 });
  });

  it('gives a call with no step one named after its tool', async () => {
    const { runner } = scriptedRunner([{ ...CALL, blocks: [{ type: 'tool_call', id: 'x', name: 'aggregate', input: { args: { table: 't' } } }] }]);
    const reply = await nativeRound({ runner, tools: TOOLS }, nativeToolsOf(TOOLS), { system: 's', messages: [], model: 'm', maxTokens: 100, round: 2 });
    expect(JSON.parse(reply.text).calls[0]).toMatchObject({ id: 'r3c1', step: { label: 'aggregate', detail: '' } });
  });

  it('passes a reply with no call through as its words, and an empty one as empty_response', async () => {
    const answer = JSON.stringify({ schema_version: ASSISTANT_SCHEMA_VERSION, say: 'There are 18 orders.' });
    const { runner } = scriptedRunner([
      { blocks: [{ type: 'text', text: answer }], stop: 'end', malformed: [] },
      { blocks: [], stop: 'max_tokens', malformed: [], detail: 'stop_reason max_tokens; blocks not kept: thinking' },
    ]);
    const ask = () => nativeRound({ runner, tools: TOOLS }, nativeToolsOf(TOOLS), { system: 's', messages: [], model: 'm', maxTokens: 100, round: 0 });
    expect((await ask()).text).toBe(answer);
    await expect(ask()).rejects.toMatchObject({ code: 'empty_response' });
  });
});

describe('a plain answer after a native tool result', () => {
  const PROSE: RunResult = { blocks: [{ type: 'text', text: 'Federal Shipping carried the most orders, with 7.' }], stop: 'end', malformed: [] };

  it('is read as "say" on a page that drafts nothing', async () => {
    const { runner } = scriptedRunner([PROSE]);
    const reply = await nativeRound({ runner, tools: TOOLS }, nativeToolsOf(TOOLS), { system: 's', messages: [], model: 'm', maxTokens: 100, round: 1, plainAnswers: true });
    expect(JSON.parse(reply.text)).toEqual({ schema_version: ASSISTANT_SCHEMA_VERSION, say: 'Federal Shipping carried the most orders, with 7.' });
  });

  it('is left as it is where a page drafts, so a draft written as prose is repaired, not lost', async () => {
    const { runner } = scriptedRunner([PROSE]);
    const reply = await nativeRound({ runner, tools: TOOLS }, nativeToolsOf(TOOLS), { system: 's', messages: [], model: 'm', maxTokens: 100, round: 1, plainAnswers: false });
    expect(reply.text).toBe('Federal Shipping carried the most orders, with 7.');
  });
});

describe('a turn on native tool calls', () => {
  it('runs the tool the model called, sends its result back, and ends on the answer', async () => {
    const answer = JSON.stringify({ schema_version: ASSISTANT_SCHEMA_VERSION, say: 'There are 18 orders.' });
    const { runner, asked } = scriptedRunner([CALL, { blocks: [{ type: 'text', text: answer }], stop: 'end', malformed: [], usage: { inputTokens: 150, outputTokens: 10 } }]);
    const executed: { id: string; tool: string; args: Record<string, unknown> }[] = [];
    const messages: TurnMessage[] = [{ role: 'user', content: 'How many orders?' }];
    const outcome = await runAssistantTurn({
      // Never asked: the runner answers every round.
      client: { id: 'anthropic', listModels: () => Promise.resolve([]), complete: () => Promise.reject(new Error('not used')), test: () => Promise.reject(new Error('not used')) },
      native: { runner, tools: TOOLS },
      model: 'claude-sonnet-5-5',
      provider: 'anthropic',
      maxTokens: 8000,
      system: 'SYSTEM',
      messages,
      execute: (call) => {
        executed.push(call);
        return Promise.resolve({ result: { count: 18 } });
      },
      accept: (artefact) => Promise.resolve({ ok: true as const, artefact }),
    });
    expect(outcome).toMatchObject({ status: 'done', say: 'There are 18 orders.', tokensIn: 250, tokensOut: 30 });
    expect(executed).toEqual([{ id: 'r1c1', tool: 'aggregate', args: { table: 'main.orders' } }]);
    // The tools are offered every round, and the second round carries the first call and its result.
    expect(asked).toHaveLength(2);
    expect(asked[0]?.tools.map((tool) => tool.name)).toEqual(['aggregate']);
    const second = asked[1]?.messages.map((message) => (message.content[0] as { text: string }).text) ?? [];
    expect(second.some((text) => text.includes('"r1c1"') && text.includes('"tool_results"'))).toBe(true);
  });
});
