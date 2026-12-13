// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE MAIL READER: what the mail channel calls for each stored mail
 * (`channel.ts` `joinReader`), and the seam the support thread joins.
 *
 *   stored mail ──► reader: size, a parse slot, the worker, the reading ──► handler (the thread)
 *
 * WHAT ENDS HOW. Every outcome is one of the inbound core's:
 *   - no handler joined yet: the mail waits, using no try, and is not even
 *     parsed (`InboundDeferError`);
 *   - too large, too deep, too many parts, a parse that ran out of time or
 *     memory, or crashed: failed, body kept, on the staff list
 *     (`InboundFailedError`). Retrying it changes nothing until the reader
 *     does, which is why the raw mail is kept;
 *   - a worker thread that cannot start (the process is out of threads or
 *     files): tried again (`InboundRetryError`);
 *   - a store that cannot be read for this source's trust rule or our own
 *     addresses: the core's own outage rule (it waits);
 *   - everything else is the handler's answer.
 *
 * BACKPRESSURE. Parse jobs already run below every ordinary job. On top of
 * that at most {@link MAIL_PARSES_AT_ONCE} parses run at once, and at most
 * {@link MAIL_PARSES_WAITING_MAX} wait for one. A mail past that goes back to
 * the store as waiting, using no try, so a burst after an outage queues in
 * the table rather than in memory.
 */
import { InboundDeferError, InboundFailedError, InboundRetryError, type InboundHandled, type InboundOpened } from '../../../inbound/index.js';
import { fromAddressOf, mailHeadOf } from '../head.js';
import {
  MAIL_ADDRESS_LIST_MAX,
  MAIL_DEPTH_MAX,
  MAIL_FORWARD_DEPTH_MAX,
  MAIL_FORWARDED_ADDRESSES_MAX,
  MAIL_HEADER_COUNT_MAX,
  MAIL_HEADER_VALUE_MAX,
  MAIL_HEADERS_MAX,
  MAIL_HTML_MAX,
  MAIL_PARSES_AT_ONCE,
  MAIL_PARSES_WAITING_MAX,
  MAIL_PARTS_MAX,
  MAIL_RAW_MAX,
  MAIL_REPORT_PART_MAX,
  MAIL_WORKER_HEAP_MB,
  MAIL_WORKER_STACK_MB,
  MAIL_WORKER_TIMEOUT_MS,
  MAIL_WORKER_YOUNG_MB,
} from './limits.js';
import { readingOf, type MailReading } from './read.js';
import type { ScrubScope } from './scrub.js';
import type { MailTrustRule } from './trust.js';
import { parseInWorker, type WorkerAnswer, type WorkerLimits } from './worker.js';

/** The worker's limits, as the reader runs it. */
export const MAIL_WORKER_LIMITS: WorkerLimits = {
  partsMax: MAIL_PARTS_MAX,
  depthMax: MAIL_DEPTH_MAX,
  headersMax: MAIL_HEADERS_MAX,
  forwardDepthMax: MAIL_FORWARD_DEPTH_MAX,
  forwardedAddressesMax: MAIL_FORWARDED_ADDRESSES_MAX,
  headerCountMax: MAIL_HEADER_COUNT_MAX,
  headerValueMax: MAIL_HEADER_VALUE_MAX,
  addressListMax: MAIL_ADDRESS_LIST_MAX,
  htmlMax: MAIL_HTML_MAX,
  reportPartMax: MAIL_REPORT_PART_MAX,
  heapMb: MAIL_WORKER_HEAP_MB,
  youngMb: MAIL_WORKER_YOUNG_MB,
  stackMb: MAIL_WORKER_STACK_MB,
  timeoutMs: MAIL_WORKER_TIMEOUT_MS,
};

/** Which stored event a reading is of. */
export interface MailEventRef {
  id: string;
  source: string;
  account: string;
  /** The event's kind: a whole mail, or one too large to keep, of which only the header block was (`MAIL_TOO_LARGE_KIND`). */
  kind: string;
}

/**
 * The decoded bytes of the mail's parts, by each part's `index` in
 * {@link MailReading.parts}: what keeps a mail's files (`../attachments/`).
 * Only while the handler runs; null for an index the mail has not got.
 */
export interface MailPartBytes {
  bytesOf(index: number): Uint8Array | null;
}

/** What acts on a reading: the support thread, joined once it is built. Must be safe to run twice, as every inbound handler. */
export type MailHandler = (reading: MailReading, event: MailEventRef, parts: MailPartBytes) => Promise<InboundHandled>;

export interface MailReaderDeps {
  /** How far a mail from this source and account can be believed (`trust.ts`). */
  trustRule(source: string, account: string): Promise<MailTrustRule>;
  /** Our hosts and addresses, scrubbed out of stored text (`scrub.ts`). */
  scrubScope(): Promise<ScrubScope>;
  /** The parse; the worker thread when left out. Asked for the parts' bytes when a handler reads a mail. */
  parse?: ((raw: Uint8Array, limits: WorkerLimits, options?: { withContents?: boolean }) => Promise<WorkerAnswer>) | undefined;
  limits?: Partial<WorkerLimits> | undefined;
  /** Parse slots and the queue for one, when not the defaults. */
  slots?: { atOnce: number; waiting: number } | undefined;
}

export interface MailReader {
  /** What the channel's `joinReader` takes. */
  read(event: InboundOpened & { raw: Buffer }): Promise<InboundHandled>;
  /** Reads one raw mail without acting on it, for a handler's own use (the full original, a replay). Throws as {@link MailReader.read} does. */
  reading(input: { raw: Buffer; source: string; account: string; occurredAt: number | null; storedAt: number }): Promise<MailReading>;
  joinHandler(handler: MailHandler): void;
  /** Parses running and waiting now. */
  busy(): { running: number; waiting: number };
}

/** A parse that could not finish, as the core's error for it. */
function failureOf(reason: string): Error {
  return reason === 'reader-unavailable' ? new InboundRetryError(reason) : new InboundFailedError(reason);
}

export function createMailReader(deps: MailReaderDeps): MailReader {
  const limits: WorkerLimits = { ...MAIL_WORKER_LIMITS, ...deps.limits };
  const parse = deps.parse ?? parseInWorker;
  const atOnce = deps.slots?.atOnce ?? MAIL_PARSES_AT_ONCE;
  const waitingMax = deps.slots?.waiting ?? MAIL_PARSES_WAITING_MAX;
  let handler: MailHandler | null = null;
  let running = 0;
  const queue: (() => void)[] = [];

  async function slot<T>(work: () => Promise<T>): Promise<T> {
    if (running >= atOnce) {
      if (queue.length >= waitingMax) throw new InboundDeferError('reader-busy');
      // A slot is handed over as one ends, so nothing can slip in between.
      await new Promise<void>((resolve) => queue.push(resolve));
    } else {
      running += 1;
    }
    try {
      return await work();
    } finally {
      const next = queue.shift();
      if (next === undefined) running -= 1;
      else next();
    }
  }

  type ReadInput = { raw: Buffer; source: string; account: string; occurredAt: number | null; storedAt: number };

  async function readWith(input: ReadInput, withContents: boolean): Promise<{ reading: MailReading; parts: MailPartBytes }> {
    if (input.raw.length > MAIL_RAW_MAX) throw new InboundFailedError('mail-too-large');
    // Read before the parse: a store that is away now is an outage, and no parse is spent on it.
    const [rule, scope] = await Promise.all([deps.trustRule(input.source, input.account), deps.scrubScope()]);
    const answer = await slot(() => (withContents ? parse(input.raw, limits, { withContents: true }) : parse(input.raw, limits)));
    if (!answer.ok) throw failureOf(answer.reason);
    const contents = answer.contents ?? [];
    return {
      reading: readingOf(answer.mail, { from: fromAddressOf(mailHeadOf(input.raw)), rule, scope, occurredAt: input.occurredAt, storedAt: input.storedAt }),
      parts: { bytesOf: (index) => (Number.isInteger(index) && index >= 0 ? (contents[index] ?? null) : null) },
    };
  }

  async function reading(input: ReadInput): Promise<MailReading> {
    return (await readWith(input, false)).reading;
  }

  return {
    async read(event) {
      const act = handler;
      // Nothing would act on it: it waits, unparsed, for the thread.
      if (act === null) throw new InboundDeferError('no-handler');
      const read = await readWith({ raw: event.raw, source: event.source, account: event.account, occurredAt: event.occurredAt, storedAt: event.receivedAt }, true);
      return act(read.reading, { id: event.id, source: event.source, account: event.account, kind: event.kind }, read.parts);
    },
    reading,
    joinHandler(next) {
      handler = next;
    },
    busy: () => ({ running, waiting: queue.length }),
  };
}
