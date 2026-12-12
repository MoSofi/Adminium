// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `translations.fill`: one batch of a Fill with AI run, by the run's head job
 * (`translations/fill/service.ts`). Internal: only the fill routes queue it,
 * from the person's own say on the connection and the cap.
 */
import { z } from 'zod';

import { TRANSLATION_FILL_KIND, type FillService } from '../translations/fill/service.js';
import type { JobRegistry } from './registry.js';

export const translationFillPayloadSchema = z.object({ runId: z.string().min(1).max(64) });

export function registerTranslationFillHandler(registry: JobRegistry, fill: FillService): void {
  // `replace`: a server composed twice in one process (tests) keeps the newest service.
  registry.registerJobHandler(TRANSLATION_FILL_KIND, translationFillPayloadSchema, async (payload, ctx) => await fill.step(payload.runId, ctx.jobId, ctx.signal), { internal: true, replace: true });
}
