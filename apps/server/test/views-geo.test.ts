// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A visitor's country (plan 89 S1, N3): the table's file read whole or not at
 * all, a lookup at every range's edge, unknown for every address no country
 * owns and behind a proxy this server does not trust, no country header ever
 * read, and the address never written anywhere a count goes.
 */
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { crc32 } from 'node:zlib';

import { settingsRepo } from '@adminium/meta';
import { sql } from 'kysely';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import {
  COUNTRY_TABLE_CREDIT,
  countryOf,
  countryTableAgeMonths,
  isPublicAddress,
  readCountryTable,
  type CountryTableState,
} from '../src/views/geo.js';
import { decodeCountryTable, encodeCountryTable, parseAddress, type CountryRange } from '../src/views/geo-table.js';
import { createCounting } from '../src/views/wiring.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';

/** A small world: three IPv4 ranges with a gap, two of one country side by side, and IPv6 meeting inside one /64. */
const RANGES: CountryRange[] = [
  { first: '81.2.69.0', last: '81.2.69.255', country: 'GB' },
  { first: '81.2.70.0', last: '81.2.70.255', country: 'GB' }, // folded into the one before
  { first: '81.2.72.0', last: '81.2.72.255', country: 'DE' }, // 81.2.71.x is nobody's
  { first: '8.8.8.0', last: '8.8.8.255', country: 'US' },
  { first: '2a00:1450::', last: '2a00:1450:ffff:ffff:ffff:ffff:ffff:ffff', country: 'IE' },
  { first: '2a01:4f8::', last: '2a01:4f8:0:0:7fff:ffff:ffff:ffff', country: 'DE' }, // ends inside 2a01:4f8::/64
  { first: '2a01:4f8:0:0:8000::', last: '2a01:4f8:0:ffff:ffff:ffff:ffff:ffff', country: 'FR' }, // starts inside it
  { first: '2a02:c7c::', last: '2a02:c7c:0:0:ffff:ffff:ffff:ffff', country: 'GB' },
  { first: '2a02:c7c:0:1::', last: '2a02:c7c:0:1:ffff:ffff:ffff:ffff', country: 'GB' }, // the next /64, one country
];

const ready = (ranges: CountryRange[] = RANGES, month = '2026-11'): CountryTableState => {
  const read = decodeCountryTable(encodeCountryTable(ranges, month));
  if (!('table' in read)) throw new Error(read.fault);
  return { state: 'ready', table: read.table, path: 'test' };
};
const at = (table: CountryTableState, ip: string) => countryOf({ ip, headers: {} }, false, table);

describe('reading an address', () => {
  it('reads IPv4, IPv6 in every spelling, and an IPv4 address written for IPv6', () => {
    expect(parseAddress('81.2.69.142')).toEqual({ v: 4, n: 0x5102458e });
    expect(parseAddress('::ffff:81.2.69.142')).toEqual({ v: 4, n: 0x5102458e });
    expect(parseAddress('::ffff:5102:458e')).toEqual({ v: 4, n: 0x5102458e });
    expect(parseAddress('2a00:1450::1')).toEqual({ v: 6, n: (0x2a001450n << 96n) | 1n });
    expect(parseAddress('2A00:1450:0:0:0:0:0:1')).toEqual(parseAddress('2a00:1450::1'));
    expect(parseAddress('::')).toEqual({ v: 6, n: 0n });
  });

  it('reads nothing that is not an address', () => {
    for (const text of ['', '81.2.69', '81.2.69.256', '081.2.69.1', '1.2.3.4.5', 'a.b.c.d', '2a00::1::2', '2a00:1450:0:0:0:0:0:0:1', 'fe80::1%en0', '12345::', 'localhost', ' ']) {
      expect([text, parseAddress(text)]).toEqual([text, null]);
    }
  });

  it('knows the addresses no country owns', () => {
    for (const text of ['10.1.2.3', '172.20.0.1', '192.168.1.1', '127.0.0.1', '169.254.1.1', '100.64.0.1', '0.0.0.0', '192.0.2.1', '198.51.100.1', '203.0.113.9', '224.0.0.1', '255.255.255.255', '::1', '::', 'fd00::1', 'fe80::1', 'ff02::1', '2001:db8::1', '::ffff:10.0.0.1']) {
      expect([text, isPublicAddress(parseAddress(text)!)]).toEqual([text, false]);
    }
    for (const text of ['81.2.69.142', '8.8.8.8', '2a00:1450::1']) expect([text, isPublicAddress(parseAddress(text)!)]).toEqual([text, true]);
  });
});

describe('the table', () => {
  const table = ready();

  it('places an address by the range it falls in, at both edges of each', () => {
    expect(at(table, '81.2.69.0')).toBe('GB');
    expect(at(table, '81.2.69.142')).toBe('GB');
    expect(at(table, '81.2.70.255')).toBe('GB');
    expect(at(table, '81.2.72.0')).toBe('DE');
    expect(at(table, '81.2.72.255')).toBe('DE');
    expect(at(table, '8.8.8.8')).toBe('US');
    expect(at(table, '::ffff:8.8.8.8')).toBe('US');
    expect(at(table, '2a00:1450:4001:80b::200e')).toBe('IE');
    expect(at(table, '2a02:c7c:0:1::5')).toBe('GB');
  });

  it('answers unknown between ranges, before the first and after the last', () => {
    expect(at(table, '81.2.71.1')).toBeNull();
    expect(at(table, '81.2.73.0')).toBeNull();
    expect(at(table, '8.8.7.255')).toBeNull();
    expect(at(table, '1.1.1.1')).toBeNull();
    expect(at(table, '223.255.255.255')).toBeNull();
    expect(at(table, '2a03::1')).toBeNull();
    expect(at(table, '2600::1')).toBeNull();
  });

  it('keeps IPv6 to /64, and a /64 two countries share is nobody’s', () => {
    expect(at(table, '2a01:4f8::1')).toBeNull();
    expect(at(table, '2a01:4f8:0:0:9000::1')).toBeNull();
    expect(at(table, '2a01:4f8:0:1::1')).toBe('FR');
  });

  it('folds neighbours of one country, and says how much it kept', () => {
    // US, a gap, GB (two folded into one), a gap, DE, the end — six IPv4 starts.
    expect(table.state === 'ready' && table.table.ranges.v4).toBe(6);
    expect(table.state === 'ready' && table.table.month).toBe('2026-11');
  });

  it('refuses a source it cannot place visitors by', () => {
    expect(() => encodeCountryTable([{ first: '1.0.0.0', last: '1.0.0.255', country: 'AU' }, { first: '1.0.0.128', last: '1.0.1.0', country: 'CN' }], '2026-11')).toThrow('overlap');
    expect(() => encodeCountryTable([{ first: '1.0.0.0', last: '1.0.0.255', country: 'au' }], '2026-11')).toThrow('country code');
    expect(() => encodeCountryTable([{ first: '1.0.0.9', last: '1.0.0.1', country: 'AU' }], '2026-11')).toThrow('ends before');
    expect(() => encodeCountryTable([{ first: '1.0.0.0', last: '::1', country: 'AU' }], '2026-11')).toThrow('not a range');
    expect(() => encodeCountryTable([], '2026-13')).toThrow('YYYY-MM');
  });
});

describe('a file that is not a whole table is none', () => {
  const bytes = encodeCountryTable(RANGES, '2026-11');
  const fault = (file: Uint8Array) => {
    const read = decodeCountryTable(file);
    return 'fault' in read ? read.fault : 'read';
  };

  it('names what is wrong, and never throws', () => {
    expect(fault(bytes)).toBe('read');
    expect(fault(new Uint8Array(0))).toBe('empty');
    expect(fault(Buffer.from('a text file, not a table at all'))).toBe('not-a-table');
    expect(fault(bytes.subarray(0, 20))).toBe('not-a-table');
    expect(fault(bytes.subarray(0, bytes.length - 3))).toBe('wrong-length');
    expect(fault(Buffer.concat([bytes, Buffer.from([0])]))).toBe('wrong-length');
    const newer = Uint8Array.from(bytes);
    newer[9] = 2;
    expect(fault(newer)).toBe('newer-format');
    const flipped = Uint8Array.from(bytes);
    flipped[bytes.length - 5]! ^= 0xff;
    expect(fault(flipped)).toBe('damaged');
  });

  it('refuses starts out of order even when the CRC was written over them', () => {
    const shuffled = Uint8Array.from(bytes);
    const view = new DataView(shuffled.buffer);
    const c = view.getUint16(18);
    const first = 32 + c * 2;
    // Swap the first two IPv4 starts, then sign the bytes again.
    const [a, b] = [view.getUint32(first), view.getUint32(first + 4)];
    view.setUint32(first, b);
    view.setUint32(first + 4, a);
    view.setUint32(28, crc32(shuffled.subarray(32)));
    expect(fault(shuffled)).toBe('not-in-order');
  });

  describe('on disk', () => {
    let dir: string;
    beforeEach(async () => {
      dir = await mkdtemp(join(tmpdir(), 'country-table-'));
    });
    afterEach(async () => {
      await rm(dir, { recursive: true, force: true });
    });

    it('reads a whole file, and holds a missing, empty or cut one as none', async () => {
      const whole = join(dir, 'whole.bin');
      await writeFile(whole, bytes);
      const state = readCountryTable(whole);
      expect(state.state).toBe('ready');
      expect(at(state, '81.2.69.142')).toBe('GB');

      expect(readCountryTable(join(dir, 'nothing-here.bin'))).toEqual({ state: 'missing', path: join(dir, 'nothing-here.bin') });
      const empty = join(dir, 'empty.bin');
      await writeFile(empty, new Uint8Array(0));
      expect(readCountryTable(empty)).toMatchObject({ state: 'unreadable', fault: 'empty' });
      const cut = join(dir, 'cut.bin');
      await writeFile(cut, bytes.subarray(0, 100));
      expect(readCountryTable(cut)).toMatchObject({ state: 'unreadable', fault: 'wrong-length' });
      // A directory where the file should be: no table, no exception.
      expect(readCountryTable(dir)).toMatchObject({ state: 'unreadable', fault: 'read-failed' });
      // And every one of them answers unknown.
      for (const none of [readCountryTable(empty), readCountryTable(cut), readCountryTable(join(dir, 'nothing-here.bin'))]) expect(at(none, '81.2.69.142')).toBeNull();
    });
  });
});

describe('a request’s country', () => {
  const table = ready();

  it('reads the address the server took, and nothing a client can send', () => {
    expect(countryOf({ ip: '81.2.69.142', headers: {} }, false, table)).toBe('GB');
    // A country header is anybody's to send: never read.
    expect(countryOf({ ip: '81.2.69.142', headers: { 'cf-ipcountry': 'US', 'x-country-code': 'US', 'cloudfront-viewer-country': 'US' } }, false, table)).toBe('GB');
    expect(countryOf({ ip: '10.0.0.5', headers: { 'cf-ipcountry': 'US' } }, false, table)).toBeNull();
  });

  it('is unknown behind a proxy this server does not trust, and known behind one it does', () => {
    // Trust off: the address is the proxy's, and the header is the visitor's word.
    expect(countryOf({ ip: '81.2.69.142', headers: { 'x-forwarded-for': '8.8.8.8' } }, false, table)).toBeNull();
    expect(countryOf({ ip: '81.2.69.142', headers: { forwarded: 'for=8.8.8.8' } }, false, table)).toBeNull();
    // Trust on: Fastify already put the visitor's address in `ip`.
    expect(countryOf({ ip: '8.8.8.8', headers: { 'x-forwarded-for': '8.8.8.8' } }, true, table)).toBe('US');
  });

  it('is unknown for every address no country owns, and with no table', () => {
    for (const ip of ['127.0.0.1', '192.168.0.10', '100.64.1.1', '::1', 'fe80::1', 'not an address', '']) expect([ip, countryOf({ ip, headers: {} }, true, table)]).toEqual([ip, null]);
    expect(countryOf({ ip: '81.2.69.142', headers: {} }, true, { state: 'missing', path: 'x' })).toBeNull();
    expect(countryOf({ ip: '81.2.69.142', headers: {} }, true, { state: 'unreadable', path: 'x', fault: 'damaged' })).toBeNull();
  });

  it('says how old the table is, and the credit its licence asks for', () => {
    expect(countryTableAgeMonths('2026-11', new Date('2026-12-10T00:00:00Z'))).toBe(1);
    expect(countryTableAgeMonths('2025-11', new Date('2026-12-10T00:00:00Z'))).toBe(13);
    expect(COUNTRY_TABLE_CREDIT).toEqual({ text: 'IP Geolocation by DB-IP', href: 'https://db-ip.com', licence: 'CC BY 4.0' });
  });
});

for (const engine of META_ENGINES) {
  describe.skipIf(!engine.available)(`the address is never kept [${engine.name}]`, () => {
    let handle: MetaHandle;
    beforeEach(async () => {
      handle = await engine.make();
    });
    afterEach(async () => {
      await handle.destroy();
    });

    it('counts a visit and writes no trace of the address, in any spelling, in any table', async () => {
      const ip = '81.2.69.142';
      await settingsRepo(handle.meta).set('privacy.tracking', 'counts', { updatedBy: null });
      const counting = await createCounting({ meta: handle.meta, secret: 'x'.repeat(48), log: { warn: () => undefined, info: () => undefined } });
      await counting.counter.refresh();
      const browser = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
      counting.counter.count({ installId: 'mf_geo_1', kind: 'page', thing: 'home', request: { ip, headers: { 'user-agent': browser }, protocol: 'https', host: 'shop.test' } });
      counting.counter.count({ installId: 'mf_geo_1', kind: 'page', thing: 'about', request: { ip: `::ffff:${ip}`, headers: { 'user-agent': browser } } });
      expect(countryOf({ ip, headers: {} }, false, ready())).toBe('GB');
      await counting.counter.flush();

      const tables = (await handle.meta.db.introspection.getTables()).map((table) => table.name);
      let rows = 0;
      let viewRows = 0;
      const traces = [ip, '5102458e', '1359103374', '81.2.69'];
      for (const name of tables) {
        const found = (await sql`select * from ${sql.table(name)}`.execute(handle.meta.db)).rows;
        rows += found.length;
        if (name.endsWith('view_days')) viewRows += found.length;
        const text = JSON.stringify(found, (_key, value: unknown) => (typeof value === 'bigint' ? value.toString() : value instanceof Uint8Array ? Buffer.from(value).toString('hex') : value));
        for (const trace of traces) expect([name, trace, text.includes(trace)]).toEqual([name, trace, false]);
      }
      // The scan read something, and the counts were written: it proves what it says.
      expect(viewRows).toBe(2);
      expect(rows).toBeGreaterThan(viewRows);
    });
  });
}
