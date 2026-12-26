// SPDX-License-Identifier: MIT
/**
 * Locks a PIN as the tablet's page does (`apps/dashboard/src/x/pin/lock.ts`),
 * so the server's tests need nothing of the page. That the page locks the
 * same way is held by its own `lock.test.ts`, by the example in
 * `pin-keys.test.ts`, which the page made, and by the tablet's browser test.
 */
import { createCipheriv, createECDH, hkdfSync, randomBytes } from 'node:crypto';

import { PIN_SEAL_INFO, sealedAbout, type SealedAbout } from '../src/pin/keys.js';

export function lockPin(serverKey: string, pin: string, about: SealedAbout): string {
  const theirs = Buffer.from(serverKey, 'base64url');
  const mine = createECDH('prime256v1');
  const point = mine.generateKeys();
  const key = Buffer.from(hkdfSync('sha256', mine.computeSecret(theirs), Buffer.concat([point, theirs]), PIN_SEAL_INFO, 32));
  const iv = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  cipher.setAAD(sealedAbout(about));
  return Buffer.concat([point, iv, cipher.update(pin, 'utf8'), cipher.final(), cipher.getAuthTag()]).toString('base64url');
}
