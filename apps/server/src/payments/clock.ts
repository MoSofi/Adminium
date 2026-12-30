// SPDX-License-Identifier: MIT
/**
 * This server's clock, compared with the payment services' own.
 *
 * Every answer from a payment service carries a `Date` header. A webhook's
 * signature carries a time too, and Stripe accepts one at most five minutes
 * off; that window is never widened here. Instead each answer's date is
 * compared with this clock, and the setup page warns past a minute, while
 * the clock is still near enough for signatures to pass.
 *
 * Kept per service in this process only: it is a fact about this machine's
 * clock, read again with every answer. An HTTP date has whole seconds, so a
 * skew under two seconds is no skew.
 */
import { isProviderError, providerError, type PaymentHttpClient, type ProviderError } from '@adminium/add-on-contracts';

/** Past this, the setup page warns. */
export const CLOCK_WARN_MS = 60_000;

interface Reading {
  /** The service's clock minus this one, at the last answer. */
  skewMs: number;
  at: number;
  /** This process's running time then, which nobody can set. */
  ranMs: number;
}

const readings = new Map<string, Reading>();
/** Who waits for a service's next answer. */
const waiting = new Map<string, Set<() => void>>();

/** Notes one answer's `Date` header for a service. */
export function noteServiceDate(key: string, header: string | null, at: number = Date.now()): void {
  if (header === null) return;
  const theirs = Date.parse(header);
  if (Number.isNaN(theirs)) return;
  const skew = theirs - at;
  readings.set(key, { skewMs: Math.abs(skew) < 2_000 ? 0 : skew, at, ranMs: performance.now() });
  for (const heard of waiting.get(key) ?? []) heard();
}

/** How far a service's clock was from this one at its last answer, or null before any answer. */
export function clockSkewOf(key: string): Reading | null {
  return readings.get(key) ?? null;
}

/** A moment of this server's clock, by the service's own where its last answer said it. */
export function serviceTime(key: string, at: number): number {
  return at + (readings.get(key)?.skewMs ?? 0);
}

/** Whether a service's clock was read within the last minute: before that, this server's own may have been set anew. */
export function clockJustRead(key: string, at: number = Date.now()): boolean {
  const reading = readings.get(key);
  return reading !== undefined && Math.abs(at - reading.at) <= 60_000;
}

/** How long a payment service has to say something that is only read: a silent one never holds up the queue. */
const SAYS_WITHIN_MS = 10_000;

/** The service's answer, or that it did not come in time. */
export async function inTime<T>(answer: Promise<T | ProviderError>): Promise<T | ProviderError> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const over = new Promise<ProviderError>((resolve) => {
    timer = setTimeout(() => resolve(providerError('UNAVAILABLE', 'The payment service did not answer in time.', true)), SAYS_WITHIN_MS);
  });
  try {
    return await Promise.race([answer, over]);
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Reads a service's clock before a lost request is judged by its age, where it was not read just now: this server's may
 * have been set back, and an old request would look new. False: the service cannot be reached now.
 */
export async function readServiceClock(key: string, service: { checkCredentials?: () => Promise<unknown> }): Promise<boolean> {
  if (clockJustRead(key) || typeof service.checkCredentials !== 'function') return true;
  const read = await inTime(service.checkCredentials()).catch(() => null);
  return !(read !== null && isProviderError(read) && read.retryable && !clockJustRead(key));
}

/** A sale waits this long at most for the service's clock. */
const SALE_WAITS_MS = 1_000;

/** Whether what a service's clock was last read as still holds: this server's has run on since, and was not set anew. */
function clockHolds(key: string, now: number): boolean {
  const reading = readings.get(key);
  return reading !== undefined && Math.abs(now - reading.at - (performance.now() - reading.ranMs)) <= CLOCK_WARN_MS;
}

/**
 * The service's clock before a first send, whose age is counted by it later. A customer stands there: nothing is asked
 * where the last reading still holds, else the first answer is enough (the check goes on by itself), and a silent
 * service is not waited for.
 */
export async function clockForSale(key: string, service: { checkCredentials?: () => Promise<unknown> }, now: number = Date.now()): Promise<void> {
  if (clockHolds(key, now) || typeof service.checkCredentials !== 'function') return;
  const all = waiting.get(key) ?? new Set();
  waiting.set(key, all);
  let heard = (): void => {};
  let timer: ReturnType<typeof setTimeout> | undefined;
  const first = new Promise<void>((resolve) => {
    heard = resolve;
    timer = setTimeout(resolve, SALE_WAITS_MS);
  });
  all.add(heard);
  try {
    await Promise.race([first, Promise.resolve(service.checkCredentials()).catch(() => null)]);
  } finally {
    clearTimeout(timer);
    all.delete(heard);
  }
}

/** For tests: forgets every reading. */
export function forgetClockReadings(): void {
  readings.clear();
}

/** The egress client of a service, noting each answer's date on its way back. */
export function watchingClock(key: string, http: PaymentHttpClient, now: () => number = Date.now): PaymentHttpClient {
  return async (url, init) => {
    const answer = await http(url, init);
    try {
      noteServiceDate(key, answer.headers.get('date'), now());
    } catch {
      // A header that cannot be read is no reading.
    }
    return answer;
  };
}
