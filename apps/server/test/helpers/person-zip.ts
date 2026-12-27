// SPDX-License-Identifier: MIT
import { personZip as parts } from '../../src/privacy/export.js';
import type { PersonFound } from '../../src/privacy/sources.js';

/** A person's download whole, of what a search found, without the files' bytes. */
export async function personZip(found: PersonFound, at: number): Promise<Uint8Array> {
  const all: Buffer[] = [];
  for await (const part of parts(found, at, [], [])) all.push(part);
  return new Uint8Array(Buffer.concat(all));
}
