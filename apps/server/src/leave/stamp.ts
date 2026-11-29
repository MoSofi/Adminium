// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A REQUEST'S NEW STAMP IS ALWAYS PAST THE ONE READ. A move is held to the
 * `updated_at` its asker saw, and MySQL keeps whole seconds: two moves in one
 * second would look the same. So a write stamps the later of now and a second
 * past what it read, and an out-of-date look is always refused.
 */
import { instantOf } from '../crud/states.js';

export function stampAfter(was: unknown, now: number): string {
  const read = instantOf(was);
  return new Date(read === null ? now : Math.max(now, Math.floor(read / 1000) * 1000 + 1000)).toISOString();
}
