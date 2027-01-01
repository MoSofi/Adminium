// SPDX-License-Identifier: MIT
/**
 * WHAT THE QUEUE TAKES FIRST.
 *
 * One queue holds the refund a person has just asked for, the import they are
 * watching, and the three hundred mails of a campaign. A mail can wait a
 * minute; the other two cannot wait behind all of them. So a job queued
 * without a priority of its own gets the one of its kind:
 *
 *   3  money: a refund sent or asked after, a payment written down;
 *   2  what a person waits for on the screen, a sign-in link or a code sent to
 *      them among it (the mail and the text ask for it themselves);
 *   1  what has its own moment: the rows a clock moves when their time comes;
 *   0  everything else, mail among it.
 *
 * A caller's own `priority` stands: 1 for work that is only to go before
 * mail, below 0 for what may wait for everything. A job queued by an earlier
 * version keeps the 0 it was given.
 *
 * Nothing at 0 or above waits for ever: after {@link JOBS_BEFORE_A_TURN} jobs
 * taken ahead of others, the worker gives one turn to the job below them that
 * has waited longest (`claim` in `repos/jobs.ts`).
 *
 * What comes back every second for as long as somebody takes (the look at a
 * card reader) has places of its own, or two of them would keep everything
 * below 0 from ever running (`beside` in the server's `jobs/registry.ts`).
 */
export const JOB_PRIORITY_MONEY = 3;
export const JOB_PRIORITY_SCREEN = 2;
export const JOB_PRIORITY_CLOCK = 1;

/** So many jobs of a higher priority in a row, then one of a lower. */
export const JOBS_BEFORE_A_TURN = 3;

export const MONEY_JOB_KINDS: readonly string[] = [
  'payments.refund',
  'payments.app-refund',
  'payments.auto-refund',
  'payments.withdraw-refund',
  'payments.withdraw-finish',
  'payments.withdraw-refund-failed',
  'payments.owed-again',
  'payments.record',
  'payments.recorded-late',
  'payments.settle',
  'payments.reader-poll',
  'payments.row-left',
  'payments.sweep',
  'memberships.settle',
  'memberships.stray',
  'memberships.period-paid',
  'memberships.pause-fee-back',
];

export const SCREEN_JOB_KINDS: readonly string[] = [
  'import-run',
  'people-import-run',
  'export-run',
  'leave-report-run',
  'privacy.export',
  'document.render',
  'introspect',
  'app-download',
  'add-on-download',
  'app-sample-add',
  'app-sample-remove',
  'assistant.turn',
  'llm-run',
  'public.sign-in-link',
];

/** Queued once a minute for a moment that is now: behind a wave of mails it would come as late as the wave is long. */
export const CLOCK_JOB_KINDS: readonly string[] = ['app.timed-moves'];

const BY_KIND: ReadonlyMap<string, number> = new Map([
  ...MONEY_JOB_KINDS.map((kind) => [kind, JOB_PRIORITY_MONEY] as const),
  ...SCREEN_JOB_KINDS.map((kind) => [kind, JOB_PRIORITY_SCREEN] as const),
  ...CLOCK_JOB_KINDS.map((kind) => [kind, JOB_PRIORITY_CLOCK] as const),
]);

/** The priority of a job queued without one. */
export const jobPriorityOf = (kind: string): number => BY_KIND.get(kind) ?? 0;
