// SPDX-License-Identifier: MIT
/** What is kept of a service's webhook: when a delivery last verified, and when one last did not. */
import type { PaymentMode } from '@adminium/add-on-contracts';
import { z } from 'zod';

/** The health document for one service and mode. */
export function webhookDocName(key: string, mode: PaymentMode): string {
  return `webhook:${key}:${mode}`;
}

export const webhookHealthSchema = z
  .object({
    firstAt: z.number().int().nonnegative().nullable(),
    lastAt: z.number().int().nonnegative().nullable(),
    /** The last delivery whose signature did not verify. */
    lastBadAt: z.number().int().nonnegative().nullable(),
    /** The address (`https://host`) the last verified event came to: a moved webhook address is warned about. */
    origin: z.string().max(300).nullable().default(null),
  })
  .strict();
export type WebhookHealth = z.infer<typeof webhookHealthSchema>;
