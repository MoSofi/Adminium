// SPDX-License-Identifier: MIT
/**
 * What the record job is given, kept in a file of its own so the refund code
 * can take a part of it without importing the job.
 */
import type { MetaDb, PaymentAttempt, RefundRow } from '@adminium/meta';
import type { FastifyInstance } from 'fastify';

import type { RecordWriteService } from '../crud/write-service.js';
import type { PayableSources } from './payables.js';

export interface RecordDeps {
  meta: MetaDb;
  sources: PayableSources;
  writes?: RecordWriteService;
  /** For the audit row and the automations a written payment sets off. */
  app?: FastifyInstance;
  now?: () => number;
  log?: { warn: (fields: Record<string, unknown>, message: string) => void };
  /**
   * Called once per payment, by the one run that moved the attempt to
   * `recorded` (the receipt email). A throw is logged, never raised.
   */
  onRecorded?: (attempt: PaymentAttempt) => Promise<unknown>;
  /**
   * Called when a taken payment's money moved after it was taken: a refund
   * done or undone, a dispute opened or closed. A membership period's charge
   * reads it (`memberships/money.ts`), and a purchase withdrawn from, with
   * the refund that `failed` after all (`withdrawals.ts`). A throw is logged,
   * never raised.
   */
  onMoneyMoved?: (attempt: PaymentAttempt, failed?: RefundRow) => Promise<unknown>;
  /** Crash injection for tests: called between the steps named. */
  faults?: { afterClaim?: () => Promise<void> | void; afterWrite?: () => Promise<void> | void };
}
