// SPDX-License-Identifier: MIT
/** Which entries read a table for whoever asks: a family's for a family alone, a screen's for nobody at these doors. */
import { describe, expect, it, vi } from 'vitest';

import { familyAsk, readersFor } from '../src/public-api/readers.js';

interface Reader {
  ref: string;
  family?: true;
  ofStaff?: true;
}
const plain: Reader = { ref: 'classes' };
const kids: Reader = { ref: 'kids', family: true };
const screen: Reader = { ref: 'here', ofStaff: true };

describe('the readers of a table', () => {
  it('leave out a screen’s always, and a family’s unless the person is in one; asked once, and only where it matters', async () => {
    const yes = vi.fn(async () => true);
    expect(await readersFor([plain, screen], yes)).toEqual([plain]);
    expect(yes).not.toHaveBeenCalled();
    expect(await readersFor([plain, kids, screen], yes)).toEqual([plain, kids]);
    expect(await readersFor([plain, kids], async () => false)).toEqual([plain]);
    // A door that has no way to ask shows it to nobody.
    expect(await readersFor([kids], undefined)).toEqual([]);
  });

  it('take nobody for a family without a proved session of a person: no store is read', async () => {
    const store = { get db(): never { throw new Error('read'); } } as never;
    const scope = { byRef: new Map([['me', { guardians: {} }]]) } as never;
    const session = (over: Record<string, unknown>) => ({ kind: 'link', level: 'verified', grant: { ref: 'me', value: '1' }, ...over }) as never;
    expect(await familyAsk(store, scope, null)()).toBe(false);
    expect(await familyAsk(store, scope, session({ kind: 'token' }))()).toBe(false);
    expect(await familyAsk(store, scope, session({ level: 'found' }))()).toBe(false);
    expect(await familyAsk(store, scope, session({ grant: { ref: 'other', value: '1' } }))()).toBe(false);
    // A guardian acting for a child was found to follow them before.
    expect(await familyAsk(store, scope, session({ guardian: '9' }))()).toBe(true);
  });
});
