// SPDX-License-Identifier: MIT
/**
 * Whose work this is on a public demo's server (`ADMINIUM_DEMO_MODE`): one
 * process serves every visitor, each from a database of their own.
 *
 *   a visitor    a request of theirs, and everything it starts;
 *   `null`       a request of somebody with no copy yet;
 *   `undefined`  work no request made, and everything on any other server.
 */
import { AsyncLocalStorage } from 'node:async_hooks';

export interface Visitor {
  /** Names the visitor in keys kept in memory. Never the cookie. */
  readonly id: string;
  /** Their database. */
  readonly database: string;
}

const context = new AsyncLocalStorage<Visitor | null>();

/** Run `fn`, and everything it starts, as `who`. */
export const runAs = <T>(who: Visitor | null, fn: () => T): T => context.run(who, fn);

/** Whose work this is now. */
export const currentVisitor = (): Visitor | null | undefined => context.getStore();

/**
 * `fn` as whoever is current NOW, whenever it is called: for what a socket or
 * another emitter calls later, outside the request that asked for it.
 */
export function asNow<A extends unknown[], R>(fn: (...args: A) => R): (...args: A) => R {
  const who = context.getStore();
  return who === undefined ? fn : (...args) => context.run(who, () => fn(...args));
}
