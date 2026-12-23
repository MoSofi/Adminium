// SPDX-License-Identifier: MIT
/**
 * WHO IS TOLD WHAT IS LEFT.
 *
 * A ledger's refusal may say how much is left and of what ("3 left, Sugar").
 * Both are read from the add-on's own rows, so they are told only to somebody
 * who may read every table the action stands on, and every row of each (a
 * figure adds up rows somebody held to their own never sees); everybody else
 * is told the reason and the line, and no figure. The refusal carries those tables beside
 * its details (never in them), and the two places a refusal leaves the server
 * through — the error a save answers, the answer of a quote — ask here.
 */
import { AppError } from '../errors.js';
import { postingAnswers, readersOf, type LedgerReaders, type PostedOutcome, type PostingAnswer } from '../crud/ledger-write.js';

/** Whether the caller reads a table whole (`crud/row-reach-request.ts` `wholeTableReader`). Undefined: nobody known. */
type ReadsWhole = ((connectionId: string, table: string) => Promise<boolean>) | undefined;

const FIGURES = ['left', 'item'] as const;

/** Whether the caller reads every one of those tables whole. Nobody known, or no tables named: no. */
export async function readsLedger(reads: ReadsWhole, readers: LedgerReaders | undefined): Promise<boolean> {
  if (typeof reads !== 'function' || readers === undefined || readers.tables.length === 0) return false;
  for (const table of readers.tables) if (!(await reads(readers.connectionId, table))) return false;
  return true;
}

/** Takes the figures out of a ledger's refusal, in place, for a caller who may not read where they come from. */
export async function hideLedgerFigures(error: unknown, reads: ReadsWhole): Promise<void> {
  if (!(error instanceof AppError) || error.code !== 'POSTING_REFUSED') return;
  const details = error.details as Record<string, unknown> | undefined;
  if (typeof details !== 'object' || details === null || !FIGURES.some((key) => key in details)) return;
  // Asked whether the caller may read them; a question that fails is answered no.
  if (await readsLedger(reads, readersOf(error)).catch(() => false)) return;
  const told = { ...details };
  for (const key of FIGURES) delete told[key];
  Object.defineProperty(error, 'details', { value: told, configurable: true });
}

/** What each posting of a save or a quote says, with a refused quote's figures for a caller who may read them. */
export async function answersFor(reads: ReadsWhole, outcomes: readonly PostedOutcome[] | undefined): Promise<PostingAnswer[] | undefined> {
  const answers = postingAnswers(outcomes);
  if (answers === undefined || outcomes === undefined) return answers;
  for (const [index, outcome] of outcomes.entries()) {
    const quote = outcome.quote;
    if (quote === undefined || (quote.left === undefined && quote.item === undefined)) continue;
    if (!(await readsLedger(reads, outcome.readers))) continue;
    answers[index] = { ...answers[index]!, ...(quote.left === undefined ? {} : { left: quote.left }), ...(quote.item === undefined ? {} : { item: quote.item }) };
  }
  return answers;
}
