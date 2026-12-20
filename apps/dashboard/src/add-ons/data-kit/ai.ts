// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `host.data.ai`: own-key AI for an add-on's page. Each call is the signed-in
 * person's, through `/api/v1/ai/make/*`, which asks `ai.make` and spends the
 * person's daily AI allowance on this install's own AI. A refusal is thrown as
 * an {@link AiRefusal}: the server's code, its sentence, and what it names
 * beside it (`resetsAt` once the day's allowance is used).
 */
import type { AddOnAi, AiError, AiPicturesInput, AiPicturesResult, AiTextInput, AiTextResult } from '@adminium/add-on-contracts/runtime';

import { api, ApiError } from '../../app/api.js';

const BASE = '/api/v1/ai/make';

/** A refusal of an AI call, as a page shows it. */
export class AiRefusal extends Error implements AiError {
  override readonly name = 'AiRefusal';
  readonly code: string;
  readonly status: number;
  readonly details?: Record<string, unknown>;

  constructor(status: number, code: string, message: string, details?: Record<string, unknown>) {
    super(message);
    this.status = status;
    this.code = code;
    if (details !== undefined) this.details = details;
  }
}

async function call<T>(work: () => Promise<{ data: T }>): Promise<T> {
  try {
    return (await work()).data;
  } catch (caught) {
    if (caught instanceof ApiError) {
      const details = typeof caught.details === 'object' && caught.details !== null ? (caught.details as Record<string, unknown>) : undefined;
      throw new AiRefusal(caught.status, caught.code, caught.message, details);
    }
    throw new AiRefusal(0, 'CLIENT_ERROR', caught instanceof Error ? caught.message : String(caught));
  }
}

export const ai: AddOnAi = Object.freeze({
  text: (input: AiTextInput) =>
    call(() =>
      api.post<{ data: AiTextResult }>(`${BASE}/text`, {
        prompt: input.prompt,
        ...(input.system === undefined ? {} : { system: input.system }),
        ...(input.schema === undefined ? {} : { schema: input.schema }),
        ...(input.maxTokens === undefined ? {} : { maxTokens: input.maxTokens }),
      }),
    ),
  pictures: (input: AiPicturesInput) =>
    call(() =>
      api.post<{ data: AiPicturesResult }>(`${BASE}/pictures`, {
        prompt: input.prompt,
        ...(input.shape === undefined ? {} : { shape: input.shape }),
        ...(input.count === undefined ? {} : { count: input.count }),
        ...(input.connectionId === undefined ? {} : { connectionId: input.connectionId }),
      }),
    ),
});
