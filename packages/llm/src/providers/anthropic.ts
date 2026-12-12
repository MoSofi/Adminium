// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Anthropic Messages API client. Auth: `x-api-key` + `anthropic-version`; POST
 * `/v1/messages`, STREAMED, through the runner's own reader ({@link streamAnthropic}),
 * with room for a generation-5 model's thinking on top of `maxTokens`. Fetch only, no SDK. Enrichment
 * temperature is fixed at 0 (asserted) and sent only to the models that still
 * accept it — see {@link anthropicAcceptsTemperature}.
 */
import { pingComplete, toCompleteResult } from './http.js';
import { anthropicAcceptsTemperature, listAnthropicModels } from './model-catalog.js';
import { anthropicRunBody, streamAnthropic } from './run-anthropic.js';
import type { RunRequest } from './run-types.js';
import {
  assertEnrichmentTemperature,
  ProviderError,
  requireApiKey,
  requireModel,
  stripTrailingSlash,
  type ProviderClient,
  type ProviderConfig,
} from './types.js';

const DEFAULT_BASE_URL = 'https://api.anthropic.com';

export function createAnthropicClient(config: ProviderConfig): ProviderClient {
  const apiKey = requireApiKey(config, 'anthropic');
  const baseUrl = config.baseUrl ? stripTrailingSlash(config.baseUrl) : DEFAULT_BASE_URL;
  const timeoutMs = config.timeoutMs;

  const client: ProviderClient = {
    id: 'anthropic',

    async listModels() {
      return listAnthropicModels({
        apiKey,
        baseUrl,
        ...(timeoutMs !== undefined ? { timeoutMs } : {}),
      });
    },

    async complete(req) {
      assertEnrichmentTemperature(req.temperature, 'anthropic');
      /*
       * `temperature` is OMITTED for every model that has dropped sampling
       * (4.7 and newer): those 400 the whole request rather than ignoring the
       * field, so one deprecated parameter fails an entire enrichment run.
       *
       * The determinism mandate cannot be honoured on those models by any
       * request this client can make — the knob is gone, and the API samples at
       * its own default. `assertEnrichmentTemperature` above still stands: a
       * caller asking for 0.7 is a bug wherever it lands, and on a 4.6-or-older
       * model the 0 below is still sent and still binding.
       */
      /*
       * The same streamed call the Designer's runner makes (live tests 2026-12-06), for two reasons:
       *  - A model from generation 5 on thinks before it answers, and its thinking is paid from
       *    `max_tokens`. `anthropicRunBody` adds room for it (`anthropicMaxTokens`), so `maxTokens`
       *    stays the size of the ANSWER. Without it the chat answerer's 64 came back empty
       *    (Haiku 5.5, 3 of 3) and enrichment's 16,000 was spent 15,093 on thinking.
       *  - Streamed, a long answer is limited by a reply that STOPS arriving, not by a 60 s budget
       *    for the whole reply: enrichment of a 14-table database never finished inside 60 s on
       *    any generation-5 model (64–183 s). A caller that wants a hard limit keeps its own.
       * The two cache marks it adds also let the assistant's repeated rounds read their prefix.
       */
      const run: RunRequest = {
        system: req.system,
        messages: req.messages.map((m) => ({ role: m.role, content: [{ type: 'text' as const, text: m.content }] })),
        tools: [],
        model: req.model,
        maxTokens: req.maxTokens,
        ...(timeoutMs !== undefined ? { firstByteTimeoutMs: timeoutMs } : {}),
      };
      const result = await streamAnthropic({ apiKey, baseUrl }, run, {
        ...anthropicRunBody(run),
        ...(anthropicAcceptsTemperature(req.model) ? { temperature: req.temperature } : {}),
      });

      const text = result.blocks
        .filter((block) => block.type === 'text')
        .map((block) => block.text)
        .join('');
      if (text.length === 0) {
        throw new ProviderError({
          provider: 'anthropic',
          code: 'empty_response',
          message: `anthropic: response contained no text content${result.detail === undefined ? '' : ` (${result.detail})`}`,
        });
      }
      return toCompleteResult(text, result.usage?.inputTokens, result.usage?.outputTokens);
    },

    async test() {
      return pingComplete(client, requireModel(config, 'anthropic'));
    },
  };

  return client;
}
