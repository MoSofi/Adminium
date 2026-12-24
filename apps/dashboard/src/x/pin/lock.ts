// SPDX-License-Identifier: MIT
/**
 * Locks a PIN typed while there is no signal, so that only the server opens
 * it: a key made for this one press, agreed with the server's public key
 * (P-256, HKDF-SHA256, AES-256-GCM). Whose press it is, what was pressed,
 * when and its key are bound to it: moved to another press it does not open.
 * The tablet keeps the result and cannot read it either.
 */
export const PIN_SEAL_INFO = 'adminium:pin-door:v1';

export interface LockedAbout {
  person: string;
  act: string;
  key: string;
  saidAt: string;
}

const bytesOf = (text: string): Uint8Array<ArrayBuffer> => new TextEncoder().encode(text) as Uint8Array<ArrayBuffer>;

function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  const raw = atob(text.replaceAll('-', '+').replaceAll('_', '/'));
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

function toBase64Url(bytes: Uint8Array): string {
  let raw = '';
  for (const byte of bytes) raw += String.fromCharCode(byte);
  return btoa(raw).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function joined(...parts: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

/** The locked PIN, or null where the browser has nothing to lock it with (an address without https): then the press is kept without one. */
export async function lockPin(serverKey: string, pin: string, about: LockedAbout): Promise<string | null> {
  const subtle = globalThis.crypto?.subtle as SubtleCrypto | undefined;
  if (subtle === undefined) return null;
  try {
    const curve = { name: 'ECDH', namedCurve: 'P-256' };
    const theirs = fromBase64Url(serverKey);
    const mine = await subtle.generateKey(curve, false, ['deriveBits']);
    const point = new Uint8Array(await subtle.exportKey('raw', mine.publicKey));
    const shared = await subtle.deriveBits({ name: 'ECDH', public: await subtle.importKey('raw', theirs, curve, false, []) }, mine.privateKey, 256);
    const key = await subtle.deriveKey({ name: 'HKDF', hash: 'SHA-256', salt: joined(point, theirs), info: bytesOf(PIN_SEAL_INFO) }, await subtle.importKey('raw', shared, 'HKDF', false, ['deriveKey']), { name: 'AES-GCM', length: 256 }, false, ['encrypt']);
    const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
    const locked = await subtle.encrypt({ name: 'AES-GCM', iv, additionalData: bytesOf(JSON.stringify([about.person, about.act, about.key, about.saidAt])) }, key, bytesOf(pin));
    return toBase64Url(joined(point, iv, new Uint8Array(locked)));
  } catch {
    return null;
  }
}
