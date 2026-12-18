// SPDX-License-Identifier: AGPL-3.0-only
/**
 * T19a proof (plan 92 T19, engine attacker review): `gatedEntry`
 * (`routes/public/media.ts`) ignores `unlockBy`. A row read only with a code
 * is no row "anyone could read" (`readByAnyone` in `visible-with.ts` says
 * so), yet the media route hands its reader an anonymous link and plays it
 * without the code for up to 12 h. Manifests refuse unlockBy beside media, but
 * a scope written by hand (or an endpoint) compiles with both. Fails today;
 * passes once fixed.
 *
 * Engine-free: the scope compiler and a pure function, no database.
 */
import { describe, expect, it } from 'vitest';

import { gatedEntry } from '../src/routes/public/media.js';
import { readByAnyone } from '../src/public-api/visible-with.js';
import { compileScope, type PublicScopeDocument } from '../src/public-api/scope.js';

describe('a film on a row a code unlocks', () => {
  const scope = compileScope({
    version: 1,
    side: 'customer',
    timezone: 'UTC',
    resources: [
      {
        ref: 'lessons',
        table: 'public.lessons',
        actions: ['read'],
        expose: ['id', 'film'],
        media: ['film'],
        unlockBy: { table: 'public.passes', column: 'code', link: 'lesson_id' },
      },
    ],
  } as unknown as PublicScopeDocument);
  const lessons = scope.byRef.get('lessons')!;

  it('counts an entry read only with a code as gated: no anonymous media link plays without the code', () => {
    // The scope compiles: nothing refuses media on a row a code unlocks.
    expect(lessons.unlockBy).not.toBeNull();
    expect(lessons.media).toEqual(['film']);
    expect(readByAnyone(lessons)).toBe(false);
    expect(gatedEntry(lessons)).toBe(true);
  });
});
