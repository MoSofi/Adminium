// SPDX-License-Identifier: MIT
// @vitest-environment node
/** The lock a tablet closes without a signal, opened here the way the server opens it. */
import { createDecipheriv, createECDH, hkdfSync } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';

import { lockPin, PIN_SEAL_INFO } from './lock.js';

const about = { person: '2', act: 'in', key: 'press-0000000001', saidAt: '2026-11-12T07:50:00.000Z' };
const server = createECDH('prime256v1');
const publicKey = server.generateKeys();

function open(locked: string, given: typeof about): string {
  const bytes = Buffer.from(locked, 'base64url');
  const theirs = bytes.subarray(0, 65);
  const key = Buffer.from(hkdfSync('sha256', server.computeSecret(theirs), Buffer.concat([theirs, publicKey]), PIN_SEAL_INFO, 32));
  const decipher = createDecipheriv('aes-256-gcm', key, bytes.subarray(65, 77));
  decipher.setAAD(Buffer.from(JSON.stringify([given.person, given.act, given.key, given.saidAt]), 'utf8'));
  decipher.setAuthTag(bytes.subarray(-16));
  return Buffer.concat([decipher.update(bytes.subarray(77, -16)), decipher.final()]).toString('utf8');
}

describe('a PIN locked on the tablet', () => {
  it('opens with the server’s key, for that press alone', async () => {
    const locked = (await lockPin(publicKey.toString('base64url'), '2580', about))!;
    expect(PIN_SEAL_INFO).toBe('adminium:pin-door:v1');
    expect(open(locked, about)).toBe('2580');
    expect(() => open(locked, { ...about, person: '3' })).toThrow();
    // Two equal PINs can't be told apart on the tablet.
    expect(await lockPin(publicKey.toString('base64url'), '2580', about)).not.toBe(locked);
  });

  it('is none where the browser has nothing to lock with, or the key is no key', async () => {
    expect(await lockPin('BA', '2580', about)).toBeNull();
    vi.stubGlobal('crypto', {});
    expect(await lockPin(publicKey.toString('base64url'), '2580', about)).toBeNull();
    vi.unstubAllGlobals();
  });
});
