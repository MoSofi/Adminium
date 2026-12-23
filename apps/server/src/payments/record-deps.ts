// SPDX-License-Identifier: MIT
/**
 * What the record job is given, kept in a file of its own so the refund code
 * can take a part of it without importing the job.
 */
import type { MetaDb, PaymentAttempt, RefundRow } from '@adminium/meta';
import type { FastifyInstance } from 'fastify';

import type { RecordWriteService } from '../crud/write-service.js';
import type { PayableSources } from './payables.js';

/** A refund failing, or cancelled, and the store that is being written on: what is queued there stands or falls with it. */
export interface RefundFailing {
  held: MetaDb;
  refund: RefundRow;
}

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
   * reads it (`memberships/money.ts`). A throw is logged, never raised.
   *
   * With `failing`: called while a refund that fails after all is written, for
   * a purchase withdrawn from (`withdrawals.ts`). It uses only the `held`
   * store and does nothing slow; a throw leaves the failure unwritten. It
   * answers true where a look was queued that tells of the failure.
   */
  onMoneyMoved?: (attempt: PaymentAttempt, failing?: RefundFailing) => Promise<unknown>;
  /** Crash injection for tests: called between the steps named. */
  faults?: { afterClaim?: () => Promise<void> | void; afterWrite?: () => Promise<void> | void };
}
