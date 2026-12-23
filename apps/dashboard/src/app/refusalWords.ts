// SPDX-License-Identifier: MIT
/**
 * The person's words for a refusal the server says in English: 403
 * `OFF_BY_OPERATOR` (a switch the operator of a trial or hosted installation
 * turned off, `details.question`), the installation's connection-test
 * budget (429 `RATE_LIMITED`, `details.scope: 'instance'`), and the operator's
 * check of uploaded packages (`SERVER_CODE_NOT_ALLOWED`,
 * `UPLOAD_LIMIT_REACHED`, `PACKAGE_UNDER_REVIEW`), and a public demo with no
 * copy to give (`DEMO_FULL`, `DEMO_LIMIT`, `DEMO_NOT_READY`) or a full one
 * (`DEMO_SIZE`).
 *
 * Loaded only when such an answer first arrives, or when `/system/info`
 * shows switches turned off (`refusals.ts`), and installed as every
 * `ApiError`'s message from then on, so a screen that shows `error.message`
 * says it in the person's language. Its words are the deferred
 * `operatorSwitches`, `operatorLock` and `demo` groups of `common`, in before the
 * first message is built: nothing here reaches the entry chunk.
 */
import { offByOperatorWords, packageCheckWords, testBudgetWords } from '../settings/OffByOperator.js';
import { commonWordsReady } from '../i18n/commonWords.js';
import { t } from '../i18n/t.js';
import { setRefusalWords } from './refusals.js';

/** The words for `code` with `details`, or null where the server's message stands. */
export function refusalWords(code: string, details: unknown): string | null {
  const facts = (typeof details === 'object' && details !== null ? details : {}) as { question?: unknown; reason?: unknown; scope?: unknown; retryAfterSeconds?: unknown; limit?: unknown };
  if (code === 'OFF_BY_OPERATOR') return offByOperatorWords(typeof facts.question === 'string' ? facts.question : '', typeof facts.reason === 'string' ? facts.reason : undefined);
  if (code === 'SERVER_CODE_NOT_ALLOWED' || code === 'UPLOAD_LIMIT_REACHED' || code === 'PACKAGE_UNDER_REVIEW') return packageCheckWords(code, details);
  if (code === 'DEMO_FULL') return t('demo.refused.full', 'This demo is full right now. Try again in a few minutes.');
  if (code === 'DEMO_SIZE') return t('demo.refused.size', 'Your copy of this demo is full, so nothing more can be saved in it.');
  if (code === 'DEMO_LIMIT') return t('demo.refused.limit', 'Too many demos were started from this network. Try again in an hour.');
  if (code === 'DEMO_NOT_READY') return t('demo.refused.notReady', 'This demo is being updated. Try again in a few minutes.');
  if (code === 'RATE_LIMITED' && facts.scope === 'instance' && typeof facts.retryAfterSeconds === 'number') {
    return testBudgetWords(typeof facts.limit === 'number' ? facts.limit : 10, facts.retryAfterSeconds);
  }
  return null;
}

/** Waits for the words, then makes them every refusal's message. */
export async function install(): Promise<void> {
  await commonWordsReady();
  setRefusalWords(refusalWords);
}
