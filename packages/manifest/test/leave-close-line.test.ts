// SPDX-License-Identifier: AGPL-3.0-only
import { describe, expect, it } from 'vitest';

import { leaveCore as core } from '../src/index.js';

const line: core.RunLineHash = { kind: 'close', person: '2', type: '1', year: 2026, policyVersion: 3, termVersion: 't1', noticeId: 'n1', carry: 5000, lapse: 1000, held: 0, sources: [{ id: '10', left: 4000 }, { id: '9', left: 2000 }] };

describe('a run line\'s hash text', () => {
  it('does not depend on the order its sources were read in', () => {
    expect(core.lineHashText({ ...line, sources: [...line.sources].reverse() })).toBe(core.lineHashText(line));
  });

  it('reads a policy version the same as a number or a word', () => {
    expect(core.lineHashText({ ...line, policyVersion: '3' })).toBe(core.lineHashText(line));
  });

  it.each([
    ['kind', { kind: 'recount' }],
    ['person', { person: '3' }],
    ['type', { type: '4' }],
    ['year', { year: 2027 }],
    ['policy version', { policyVersion: 4 }],
    ['term version', { termVersion: 't2' }],
    ['notice', { noticeId: 'n2' }],
    ['carry', { carry: 4000 }],
    ['lapse', { lapse: 2000 }],
    ['held', { held: 1000 }],
    ['a source\'s left', { sources: [{ id: '10', left: 3000 }, { id: '9', left: 2000 }] }],
    ['what the kind adds', { extra: ['x'] }],
  ])('changes with %s', (_name, change) => {
    expect(core.lineHashText({ ...line, ...change })).not.toBe(core.lineHashText(line));
  });
});
