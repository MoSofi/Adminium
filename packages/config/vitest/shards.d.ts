// SPDX-License-Identifier: MIT
/** Hand-written declarations for the shard sequencer (shards.js), as for index.js: every `vitest.config.ts` that uses it is typechecked. */
import type { TestSequencerConstructor } from 'vitest/node';

/** What importing and collecting one file costs beside its tests. */
export const PER_FILE_MS: number;

/** Each file's duration in milliseconds, by its path from the package; empty when the file is not there. */
export function readTimings(path: string): Record<string, number>;

/** Which of `count` shards (0-based) each path goes to. */
export function balance(paths: readonly string[], timings: Record<string, number>, count: number): Map<string, number>;

/** A sequencer that deals `--shard` by the timings kept at `url`. */
export function shardSequencer(url: URL): TestSequencerConstructor;
