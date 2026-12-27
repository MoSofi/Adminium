// SPDX-License-Identifier: MIT
/**
 * A PERSON'S DOWNLOAD WRITTEN AS IT IS MADE: the files it holds read one at a
 * time, each written out before the next is read; one whose bytes are gone
 * left out, and the rest still there.
 */
import { unzipSync, strFromU8 } from 'fflate';
import { describe, expect, it } from 'vitest';

import { writePersonZip } from '../src/privacy/export.js';
import type { PersonFound } from '../src/privacy/sources.js';

const found = { address: 'marta@lumen.example', person: null, sources: [{ id: 'people-contacts', rows: [{ name: 'Marta Kovac' }] }], lawLinked: [], classLinked: [], running: [], loggedRows: [], parcelRows: [] } as unknown as PersonFound;

describe('a person’s download, written as it is made', () => {
  it('reads each file only once the one before it is written, and gives the same files', async () => {
    const written: Buffer[] = [];
    const reads: string[] = [];
    let held = 0;
    let most = 0;
    const attachments = ['a', 'b', 'c'].map((name) => ({
      path: `desk-files/${name}.bin`,
      read: async () => {
        reads.push(`${name}@${String(written.length)}`);
        held += 1;
        most = Math.max(most, held);
        return new Uint8Array(1024).fill(name.charCodeAt(0));
      },
    }));
    await writePersonZip(found, Date.UTC(2026, 11, 1), [{ id: 'desk-tickets', rows: [{ code: 'T-1' }] }], attachments, {
      write: async (chunk) => {
        written.push(Buffer.from(chunk));
        held = 0;
      },
    });
    // Each read came after the one before it was handed on: never two files in hand.
    expect(most).toBe(1);
    const at = reads.map((one) => Number(one.split('@')[1]));
    expect(at[1]!).toBeGreaterThan(at[0]!);
    expect(at[2]!).toBeGreaterThan(at[1]!);
    const zip = unzipSync(new Uint8Array(Buffer.concat(written)));
    expect(Object.keys(zip).sort()).toEqual(['desk-files/a.bin', 'desk-files/b.bin', 'desk-files/c.bin', 'desk-tickets.csv', 'desk-tickets.json', 'people-contacts.csv', 'people-contacts.json']);
    expect(JSON.parse(strFromU8(zip['people-contacts.json']!))).toEqual([{ name: 'Marta Kovac' }]);
    expect(zip['desk-files/b.bin']).toEqual(new Uint8Array(1024).fill('b'.charCodeAt(0)));
  });

  it('leaves out a file that reads as nothing, and writes the rest', async () => {
    const written: Buffer[] = [];
    await writePersonZip(found, Date.now(), [], [{ path: 'files/gone.png', read: async () => null }, { path: 'files/here.png', read: async () => new Uint8Array([1]) }], { write: async (chunk) => void written.push(Buffer.from(chunk)) });
    expect(Object.keys(unzipSync(new Uint8Array(Buffer.concat(written)))).sort()).toEqual(['files/here.png', 'people-contacts.csv', 'people-contacts.json']);
  });

  it('stops at a file that cannot be read, and writes nothing after it', async () => {
    const written: Buffer[] = [];
    const failing = [{ path: 'desk-files/x.bin', read: async () => Promise.reject(new Error('gone')) }];
    await expect(writePersonZip(found, Date.now(), [], failing, { write: async (chunk) => void written.push(Buffer.from(chunk)) })).rejects.toThrow('gone');
    expect(written).toEqual([]);
  });
});
