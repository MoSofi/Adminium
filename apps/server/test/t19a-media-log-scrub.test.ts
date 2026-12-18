// SPDX-License-Identifier: AGPL-3.0-only
/**
 * T19a proof (plan 92 T19, engine attacker review): a signed media link's
 * token is not scrubbed from the request log. `scrubPathForLog` /
 * `scrubUrlForLog` replace the tokens of several doors but not
 * `/api/v1/public/media/<token>`, which plays a person's film for as long as
 * it lives to whoever reads the log line. Fails today; passes once fixed.
 *
 * Engine-free: a pure function, no database.
 */
import { describe, expect, it } from 'vitest';

import { REDACTED, scrubUrlForLog } from '../src/log-scrub.js';
import { mediaKey, signMediaToken } from '../src/public-api/media-token.js';

const TOKEN = signMediaToken(mediaKey('t19a-'.repeat(13)), {
  keyId: 'pk_1',
  sessionId: 'pss_1',
  ref: 'lessons_claimed',
  rowId: '1',
  column: 'film',
  fileId: 'fil_1',
  entityTable: 'public.lessons',
  entityId: '1',
  expiresAt: Date.now() + 60 * 60_000,
});

describe('a media link in the request log', () => {
  it('replaces a signed media link’s token in a logged url', () => {
    expect(scrubUrlForLog(`/api/v1/public/media/${TOKEN}`)).toBe(`/api/v1/public/media/${REDACTED}`);
    expect(scrubUrlForLog(`http://api.example/api/v1/public/media/${TOKEN}`)).not.toContain(TOKEN);
    expect(scrubUrlForLog(`/api/v1/public/m%65dia/${TOKEN}`)).not.toContain(TOKEN);
  });
});
