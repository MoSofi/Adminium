// SPDX-License-Identifier: MIT
/**
 * What a PIN door keeps secret, and with which key.
 *
 * A PIN has four digits, so a hash of it alone is no secret: ten thousand
 * tries take a minute. It is mixed with a key of this server's before it is
 * hashed, and with whose PIN at which door it is, so a copy of the database
 * without the server's secret gives no PIN away, and a hash moved to somebody
 * else's row opens nothing.
 *
 * A tablet without a signal judges nothing. It locks what was typed with this
 * server's public key ({@link PinKeys.publicKey}), together with who, what and
 * when, and can't open it again itself. The private half is made from the
 * server's secret each time and stands nowhere.
 */
import { createDecipheriv, createECDH, createHash, createHmac, hkdfSync, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

import { hashPassword, verifyPassword } from '../auth/passwords.js';
import { decryptSecret, deriveKey, encryptSecret } from '../config/secrets.js';

const CURVE = 'prime256v1';
/** An uncompressed point of the curve. */
const POINT = 65;
const IV = 12;
const TAG = 16;
/** Said by the page as well (`x/pin/lock.ts`): both ends make the same key of the same secret. */
export const PIN_SEAL_INFO = 'adminium:pin-door:v1';

/** What is locked together with a PIN: moved to another press, it does not open. */
export interface SealedAbout {
  person: string;
  act: string;
  key: string;
  saidAt: string;
}
export const sealedAbout = (about: SealedAbout): Buffer => Buffer.from(JSON.stringify([about.person, about.act, about.key, about.saidAt]), 'utf8');

/** A door's ticket: who it was that typed the right PIN, for one act and a few seconds. */
export interface PinTicket {
  device: string;
  /** The person's row, or null where a tablet tells nobody whether a PIN was right: then what was typed is here. */
  row: string | null;
  typed: { person: string; pin: string } | null;
  nonce: string;
  until: number;
}

export function createPinKeys(secret: string) {
  const pinKey = deriveKey(secret, 'pin-door:pin', 'adminium:pin-door');
  const codeKey = deriveKey(secret, 'pin-door:code', 'adminium:pin-door');
  const sealKey = deriveKey(secret, 'pin-door:seal', 'adminium:pin-door');
  const ecdh = createECDH(CURVE);
  // A number of 256 bits is no key of this curve once in four thousand million: then the next one is taken.
  for (let turn = 0; ; turn += 1) {
    try {
      ecdh.setPrivateKey(deriveKey(secret, `pin-door:lock:${String(turn)}`, 'adminium:pin-door'));
      break;
    } catch (error) {
      if (turn > 8) throw error;
    }
  }
  const publicKey = ecdh.getPublicKey();

  const mixed = (who: { installId: string; door: string; whoKey: string }, pin: string): string => createHmac('sha256', pinKey).update(JSON.stringify([who.installId, who.door, who.whoKey, pin])).digest('base64url');
  let nobody: Promise<string> | null = null;

  return {
    /** The key the page locks a PIN with, as its bytes in base64url. */
    publicKey: publicKey.toString('base64url'),

    hashPin: (who: { installId: string; door: string; whoKey: string }, pin: string): Promise<string> => hashPassword(mixed(who, pin)),

    /** Whether a PIN is the one a hash was made of. Without a hash the same work is done, and the answer is no. */
    async isPin(who: { installId: string; door: string; whoKey: string }, pin: string, hash: string | null): Promise<boolean> {
      if (hash === null) nobody ??= hashPassword(randomBytes(24).toString('base64url'));
      const same = await verifyPassword(hash ?? (await nobody!), mixed(who, pin));
      return hash !== null && same;
    },

    /** Six digits, and what is kept of them. `about` keeps one door's code from opening another. */
    newCode(about: string): { code: string; hash: string } {
      const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
      return { code, hash: this.codeHash(about, code) };
    },
    codeHash: (about: string, code: string): string => createHmac('sha256', codeKey).update(JSON.stringify([about, code])).digest('hex'),
    sameHash: (a: string, b: string): boolean => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b)),

    newToken: (): string => randomBytes(32).toString('base64url'),
    tokenHash: (token: string): string => createHash('sha256').update(token, 'utf8').digest('hex'),

    /** A PIN kept until somebody may judge it. */
    keepPin: (pin: string): string => encryptSecret(pin, sealKey),
    keptPin(sealed: string): string | null {
      try {
        return decryptSecret(sealed, sealKey);
      } catch {
        return null;
      }
    },

    ticket: (ticket: PinTicket): string => encryptSecret(JSON.stringify(ticket), sealKey),
    readTicket(sealed: string): PinTicket | null {
      try {
        return JSON.parse(decryptSecret(sealed, sealKey)) as PinTicket;
      } catch {
        return null;
      }
    },

    /** Opens what a tablet locked while it had no signal; null for anything it did not lock for this very press. */
    unlock(locked: string, about: SealedAbout): string | null {
      try {
        const bytes = Buffer.from(locked, 'base64url');
        if (bytes.length <= POINT + IV + TAG) return null;
        const theirs = bytes.subarray(0, POINT);
        const key = Buffer.from(hkdfSync('sha256', ecdh.computeSecret(theirs), Buffer.concat([theirs, publicKey]), PIN_SEAL_INFO, 32));
        const decipher = createDecipheriv('aes-256-gcm', key, bytes.subarray(POINT, POINT + IV), { authTagLength: TAG });
        decipher.setAAD(sealedAbout(about));
        decipher.setAuthTag(bytes.subarray(bytes.length - TAG));
        return Buffer.concat([decipher.update(bytes.subarray(POINT + IV, bytes.length - TAG)), decipher.final()]).toString('utf8');
      } catch {
        return null;
      }
    },
  };
}
export type PinKeys = ReturnType<typeof createPinKeys>;

export const PIN_SHAPE = /^(?:\d{4}|\d{6})$/;

/** Why a PIN is too easy to guess, or null: all the same, a run up or down, the year. */
export function easyPin(pin: string, year: number): 'same' | 'run' | 'year' | null {
  const digits = [...pin].map(Number);
  if (digits.every((digit) => digit === digits[0])) return 'same';
  const steps = digits.slice(1).map((digit, i) => digit - digits[i]!);
  // 7890 and 0987 are runs on a pad as well.
  if (steps.every((step) => step === 1 || step === -9) || steps.every((step) => step === -1 || step === 9)) return 'run';
  if (pin.includes(String(year))) return 'year';
  return null;
}
