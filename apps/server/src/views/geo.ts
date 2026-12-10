// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A visitor's country (plan 89 S1, N3): the one place an address becomes a
 * country, for region rules (`decide()`) and the `country` measure.
 *
 * COUNTRY ONLY, DECIDED STRICTLY. `countryOf` answers a two-letter code, or
 * null — unknown — for an address that is private, loopback, link-local,
 * shared (CGNAT), reserved or unreadable; for a range the table does not
 * place; for a request that came with a forwarded header while this server
 * trusts no proxy (`ADMINIUM_TRUST_PROXY` off: the address is then the
 * proxy's, and every visitor would be one country); and whenever there is no
 * table. Unknown is decided as the strictest region configured, never as
 * "elsewhere" (`signals.ts`). No CDN or proxy country header is ever read:
 * any client can send one.
 *
 * THE ADDRESS IS NEVER KEPT. It is read here, turned into a country, and
 * dropped; nothing in this file writes, and the country is the only thing
 * that leaves it.
 *
 * THE TABLE. DB-IP's "IP to Country Lite", CC BY 4.0, built monthly into
 * `apps/server/assets/geo/country-table.bin` by `scripts/geo/build-country-table.mjs`
 * (`ADMINIUM_COUNTRY_TABLE` names another file). It is read once, at start,
 * and checked whole (`geo-table.ts`): a missing, short or damaged file is
 * logged once and held as no table, so every country is unknown — never an
 * exception into a count. Its build month is kept: Tracking warns once the
 * table is over a year old.
 */
import { readFileSync } from 'node:fs';
import { BlockList } from 'node:net';
import { fileURLToPath } from 'node:url';

import { decodeCountryTable, parseAddress, type CountryTable, type CountryTableFault, type ParsedAddress } from './geo-table.js';

/** Where the table is when nothing else is named: beside `dist/` in the package. */
export const DEFAULT_COUNTRY_TABLE = fileURLToPath(new URL('../../assets/geo/country-table.bin', import.meta.url));

/** The table as this process holds it: one read whole, or why there is none. */
export type CountryTableState =
  | { state: 'ready'; table: CountryTable; path: string }
  | { state: 'missing'; path: string }
  | { state: 'unreadable'; path: string; fault: CountryTableFault | 'read-failed' };

/** Read and check a table file. Never throws. */
export function readCountryTable(path: string): CountryTableState {
  let bytes: Uint8Array;
  try {
    bytes = readFileSync(path);
  } catch (error) {
    return (error as NodeJS.ErrnoException).code === 'ENOENT' ? { state: 'missing', path } : { state: 'unreadable', path, fault: 'read-failed' };
  }
  const read = decodeCountryTable(bytes);
  return 'table' in read ? { state: 'ready', table: read.table, path } : { state: 'unreadable', path, fault: read.fault };
}

let held: CountryTableState | null = null;

/**
 * This process's table, read the first time it is asked for (at start, from
 * `startCountryTable`). A fault is logged there once; every lookup after it
 * answers unknown.
 */
export function countryTable(): CountryTableState {
  held ??= readCountryTable(process.env['ADMINIUM_COUNTRY_TABLE'] || DEFAULT_COUNTRY_TABLE);
  return held;
}

/** Read the table at start, and say once if it is not there or not whole. */
export function startCountryTable(log: { warn: (fields: object, message: string) => void; info: (fields: object, message: string) => void }): CountryTableState {
  const state = countryTable();
  if (state.state === 'ready') log.info({ path: state.path, month: state.table.month }, 'country table ready');
  else if (state.state === 'missing') log.info({ path: state.path }, 'no country table: every visitor’s country is unknown, decided as the strictest region');
  else log.warn({ path: state.path, fault: state.fault }, 'the country table could not be read: every visitor’s country is unknown, decided as the strictest region');
  return state;
}

/** Tests: hold another table, or forget it so the next ask reads the file again. */
export function setCountryTableForTests(state: CountryTableState | null): void {
  held = state;
}

/**
 * Addresses no country owns: private, loopback, link-local, shared address
 * space (CGNAT), documentation, benchmarking, multicast and reserved, IPv4 and
 * IPv6 (RFC 6890 and its IPv6 table). An address in any of them is unknown.
 */
const NOT_PUBLIC = (() => {
  const list = new BlockList();
  for (const [net, prefix] of [
    ['0.0.0.0', 8],
    ['10.0.0.0', 8],
    ['100.64.0.0', 10],
    ['127.0.0.0', 8],
    ['169.254.0.0', 16],
    ['172.16.0.0', 12],
    ['192.0.0.0', 24],
    ['192.0.2.0', 24],
    ['192.88.99.0', 24],
    ['192.168.0.0', 16],
    ['198.18.0.0', 15],
    ['198.51.100.0', 24],
    ['203.0.113.0', 24],
    ['224.0.0.0', 4],
    ['240.0.0.0', 4],
  ] as const) list.addSubnet(net, prefix, 'ipv4');
  for (const [net, prefix] of [
    ['::', 128],
    ['::1', 128],
    ['64:ff9b::', 96],
    ['64:ff9b:1::', 48],
    ['100::', 64],
    ['2001::', 23],
    ['2001:db8::', 32],
    ['2002::', 16],
    ['fc00::', 7],
    ['fe80::', 10],
    ['fec0::', 10],
    ['ff00::', 8],
  ] as const) list.addSubnet(net, prefix, 'ipv6');
  return list;
})();

/** Whether a parsed address is one a country can own. */
export function isPublicAddress(address: ParsedAddress): boolean {
  if (address.v === 4) {
    const text = [24, 16, 8, 0].map((shift) => String((address.n >>> shift) & 0xff)).join('.');
    return !NOT_PUBLIC.check(text, 'ipv4');
  }
  const groups: string[] = [];
  for (let shift = 112n; shift >= 0n; shift -= 16n) groups.push(((address.n >> shift) & 0xffffn).toString(16));
  return !NOT_PUBLIC.check(groups.join(':'), 'ipv6');
}

/** What `countryOf` reads of a request: its address and its headers, nothing else. */
export interface CountryRequest {
  ip: string;
  headers: Record<string, string | string[] | undefined>;
}

/**
 * A request's country, or null for unknown (see the header). `trustProxy` is
 * the server's `ADMINIUM_TRUST_PROXY`: with it on, `request.ip` is already the
 * visitor's (Fastify read the forwarded header); with it off, a forwarded
 * header means the address is a proxy's.
 */
export function countryOf(request: CountryRequest, trustProxy: boolean, table: CountryTableState = countryTable()): string | null {
  if (table.state !== 'ready') return null;
  if (!trustProxy && (request.headers['x-forwarded-for'] !== undefined || request.headers['forwarded'] !== undefined)) return null;
  const address = parseAddress(request.ip);
  if (address === null || !isPublicAddress(address)) return null;
  return table.table.lookup(address);
}

/** How old a table is, in whole months from its build month to `now`'s; Tracking warns past 12. */
export function countryTableAgeMonths(month: string, now: Date): number {
  const [year, m] = month.split('-').map(Number) as [number, number];
  return (now.getUTCFullYear() - year) * 12 + (now.getUTCMonth() + 1 - m);
}

/** The credit DB-IP's licence asks for, where its data is used (About, Tracking's Country row, the docs). */
export const COUNTRY_TABLE_CREDIT = { text: 'IP Geolocation by DB-IP', href: 'https://db-ip.com', licence: 'CC BY 4.0' } as const;
