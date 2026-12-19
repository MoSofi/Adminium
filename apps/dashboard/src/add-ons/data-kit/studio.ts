// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `host.data.studio`: Adminium Studio for an add-on's page. Each call is the
 * signed-in person's, through `/api/v1/ai/studio/*`, which asks `ai.make` and
 * sends Studio only what a preset reads. A refusal is thrown as a
 * {@link StudioRefusal}: the server's code, Studio's own sentence, and what it
 * names beside it (`billing_url` for "Add credits").
 */
import type { AddOnStudio, StudioCredits, StudioError, StudioPresets, StudioRun, StudioRunInput } from '@adminium/add-on-contracts/runtime';

import { api, ApiError } from '../../app/api.js';
import { studioAvailable } from '../studioAvailable.js';

const BASE = '/api/v1/ai/studio';

/** A refusal of a Studio call, as a page shows it. */
export class StudioRefusal extends Error implements StudioError {
  override readonly name = 'StudioRefusal';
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

function refusal(caught: unknown): StudioRefusal {
  if (caught instanceof ApiError) {
    const details = typeof caught.details === 'object' && caught.details !== null ? (caught.details as Record<string, unknown>) : undefined;
    return new StudioRefusal(caught.status, caught.code, caught.message, details);
  }
  return new StudioRefusal(0, 'CLIENT_ERROR', caught instanceof Error ? caught.message : String(caught));
}

async function call<T>(work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (caught) {
    throw refusal(caught);
  }
}

export const studio: AddOnStudio = Object.freeze({
  get available(): boolean {
    return studioAvailable();
  },
  presets: () => call(() => api.get<StudioPresets>(`${BASE}/presets`)),
  credits: () => call(() => api.get<StudioCredits>(`${BASE}/credits`)),
  run: (input: StudioRunInput) =>
    call(() =>
      api.post<StudioRun>(`${BASE}/runs`, {
        preset: input.preset,
        inputs: input.inputs ?? {},
        ...(input.record === undefined ? {} : { record: input.record }),
        ...(input.connectionId === undefined ? {} : { connectionId: input.connectionId }),
      }),
    ),
  poll: (runId: string) => call(() => api.get<StudioRun>(`${BASE}/runs/${encodeURIComponent(runId)}`)),
});
