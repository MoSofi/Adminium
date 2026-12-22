// SPDX-License-Identifier: MIT
/** The latest of several moments a move waits for: where it may stand, and the floor it asks for. */
import { describe, expect, it } from 'vitest';

import { installFloorWords, stateMoveSchema, WORD_FLOORS } from '../src/index.js';

const CUT_OFF = { column: 'promised_until', or: [{ column: 'cancel_until' }], latest: true };

describe('a moment that is the latest of several', () => {
  it('stands in what a move waits for, beside the others it is one of', () => {
    const move = (before: unknown) => stateMoveSchema.safeParse({ to: 'cancelled', requires: { time: { before } } }).success;
    expect(move(CUT_OFF)).toBe(true);
    expect(move({ column: 'promised_until', latest: true })).toBe(false);
    expect(move({ ...CUT_OFF, latest: false })).toBe(false);
  });

  it('asks for the release that reads it', () => {
    const doc = { kind: 'app', requiredSchema: { tables: [{ ref: 'bookings', states: { moves: { booked: [{ to: 'cancelled', requires: { time: { before: CUT_OFF } } }] } } }] } };
    expect(installFloorWords(doc)).toContainEqual({ word: 'states.latest', path: 'requiredSchema.tables.0.states.moves.booked.0.requires.time.before.latest' });
    expect(WORD_FLOORS['states.latest']).toBe('0.4.9');
  });
});
