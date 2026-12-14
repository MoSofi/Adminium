// SPDX-License-Identifier: MIT
/**
 * The few parts of vitest the shared tests use, as the app hands them in.
 *
 * The helpers never import `vitest` themselves. A test registers with the
 * runner that loaded its file, and a second copy of vitest (the kit linked
 * from a checkout, or nested under it by an install) has no runner: its
 * `describe` fails, or registers nothing and the suite stays green. The app's
 * own `{ describe, it, expect }` are the ones its runner is listening to, so
 * the app passes them in and these types describe only what is called.
 */

/** A suite body. */
export type SuiteBody = () => void;
/** A test body. */
export type TestBody = () => void | Promise<void>;

/** `describe`, with `skipIf`. */
export interface SuiteApi {
  (name: string, body: SuiteBody): unknown;
  skipIf(condition: boolean): (name: string, body: SuiteBody) => unknown;
}

/** `it`, with `skipIf`. */
export interface TestApi {
  (name: string, body: TestBody): unknown;
  skipIf(condition: boolean): (name: string, body: TestBody) => unknown;
}

/** The matchers the shared tests call. */
export interface Assertion {
  toBe(expected: unknown): void;
  toEqual(expected: unknown): void;
  toContain(item: unknown): void;
  toMatch(expected: string | RegExp): void;
  toBeGreaterThan(expected: number): void;
  toBeGreaterThanOrEqual(expected: number): void;
  toBeTypeOf(
    expected: 'string' | 'number' | 'boolean' | 'object' | 'function' | 'undefined' | 'bigint' | 'symbol',
  ): void;
  toBeNull(): void;
  readonly not: Assertion;
}

/** `expect`, with its optional message. */
export type ExpectApi = (actual: unknown, message?: string) => Assertion;

/** What an app passes in: `import { describe, expect, it } from "vitest"`. */
export interface Vitest {
  describe: SuiteApi;
  it: TestApi;
  expect: ExpectApi;
}
