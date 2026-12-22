// SPDX-License-Identifier: MIT
/**
 * What a server's environment lacks before its own pages can call the public
 * API. Each is named, and nothing else is: with an empty list the routes are
 * registered and a page of this server is let in.
 */
import { describe, expect, it } from 'vitest';

import { publicApiMissing, publicApiRegistrationBlocked } from '../src/public-api/serving.js';
import { makeEnv } from './helpers.js';

const missing = (env: Record<string, string>) => publicApiMissing(makeEnv(env));

describe('what the public API lacks', () => {
  it('names both on a server started with neither: no list of origins, and open to other computers with no proxy named', () => {
    expect(missing({})).toEqual(['origins', 'proxy']);
    expect(publicApiRegistrationBlocked(makeEnv({}))).toContain('unset');
  });

  it('still names the proxy when only the origins were set, as the routes are still not there', () => {
    const env = { ADMINIUM_PUBLIC_API_ORIGINS: 'self' };
    expect(missing(env)).toEqual(['proxy']);
    expect(publicApiRegistrationBlocked(makeEnv(env))).toContain('ADMINIUM_TRUST_PROXY');
  });

  it('names nothing once either answer to that is given', () => {
    for (const env of [{ HOST: '127.0.0.1' }, { ADMINIUM_TRUST_PROXY: 'on' }]) {
      const whole = { ADMINIUM_PUBLIC_API_ORIGINS: 'self', ...env };
      expect(missing(whole)).toEqual([]);
      expect(publicApiRegistrationBlocked(makeEnv(whole))).toBeNull();
    }
  });

  it('names self where the list is of other sites: the routes are there, and this server’s own pages are refused', () => {
    const env = { ADMINIUM_PUBLIC_API_ORIGINS: 'https://shop.example.com', HOST: '127.0.0.1' };
    expect(missing(env)).toEqual(['self']);
    expect(publicApiRegistrationBlocked(makeEnv(env))).toBeNull();
  });
});
