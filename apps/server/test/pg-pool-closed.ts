// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WAIT FOR A PG POOL'S SOCKETS TO CLOSE before a test drops its database WITH (FORCE).
 *
 * pg-pool's `end()` (which kysely's `destroy()` awaits) resolves as soon as it has
 * ASKED its idle clients to end: it forgets them at once and calls back, while each
 * socket is still saying goodbye. A `DROP DATABASE ... WITH (FORCE)` sent in that
 * window terminates a backend still alive, the client reads its 57P01 ("terminating
 * connection due to administrator command"), its idle listener re-emits it on the
 * pool, and a pool with no 'error' listener throws it: vitest reports an unhandled
 * error and the shard goes red with every test passed (dispatch 46928182169).
 *
 * Every client the pool opens is counted on 'connect' and uncounted on 'remove',
 * which pg-pool emits only once that client's socket has ended. Waiting for zero
 * means no backend of this pool is left for FORCE to end.
 */

interface PoolEvents {
  on(event: 'connect' | 'remove', listener: () => void): unknown;
}

/** Call right after creating `pool`; await the result after ending it, before the drop. */
export function socketsClosed(pool: PoolEvents, deadlineMs = 10_000): () => Promise<void> {
  let open = 0;
  let wake: (() => void) | undefined;
  pool.on('connect', () => {
    open += 1;
  });
  pool.on('remove', () => {
    open -= 1;
    if (open === 0) wake?.();
  });
  return () =>
    open === 0
      ? Promise.resolve()
      : new Promise<void>((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error(`${String(open)} pg socket(s) still open ${String(deadlineMs)} ms after the pool ended`)), deadlineMs);
          wake = () => {
            clearTimeout(timer);
            resolve();
          };
        });
}
