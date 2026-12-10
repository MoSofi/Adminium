#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Builds the country table the server ships (plan 89 S1):
 * `apps/server/assets/geo/country-table.bin` and its part of the README beside it.
 *
 *   node scripts/geo/build-country-table.mjs <scratch directory> [YYYY-MM] [--offline]
 *
 * RUN BY A DEVELOPER, by hand, when the table should be refreshed (DB-IP
 * publishes one a month; Tracking warns once the shipped one is over a year
 * old). Not by CI and not by the release: the output is committed, so a build
 * never reaches for another site, and two builds of one commit ship the same
 * table.
 *
 * What it does:
 *
 *  1. Downloads DB-IP's "IP to Country Lite" for the month asked (this month
 *     when none is), `dbip-country-lite-YYYY-MM.csv.gz` from
 *     https://download.db-ip.com/free/, into the scratch directory (kept
 *     there, so a second run fetches nothing; `--offline` never fetches).
 *  2. Reads it a line at a time: `first,last,country` per range, IPv4 and IPv6.
 *     Nothing in it is run.
 *  3. Writes the table with the server's own encoder
 *     (`apps/server/dist/views/geo-table.js`; build the server first), then
 *     reads it back with the server's decoder and refuses to keep a file that
 *     does not read whole.
 *
 * THE DATA'S LICENCE. DB-IP's Lite databases are under the Creative Commons
 * Attribution 4.0 International License, and ask for the credit
 * "IP Geolocation by DB-IP" with a link to https://db-ip.com wherever the
 * data is used: the README this writes, the About screen, Tracking's Country
 * row and the docs carry it (`COUNTRY_TABLE_CREDIT` in `apps/server/src/views/geo.ts`).
 */
import { createReadStream, createWriteStream } from 'node:fs';
import { mkdir, readFile, rename, stat, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { createInterface } from 'node:readline';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createGunzip } from 'node:zlib';

const SOURCE = 'https://download.db-ip.com/free/';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const args = process.argv.slice(2);
const offline = args.includes('--offline');
const [scratchArg, monthArg] = args.filter((arg) => !arg.startsWith('--'));
if (scratchArg === undefined) {
  process.stderr.write('usage: node scripts/geo/build-country-table.mjs <scratch directory> [YYYY-MM] [--offline]\n');
  process.exit(2);
}
const month = monthArg ?? new Date().toISOString().slice(0, 7);
if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
  process.stderr.write(`The month is YYYY-MM, not "${month}".\n`);
  process.exit(2);
}
const scratch = resolve(scratchArg);
const outDir = join(root, 'apps', 'server', 'assets', 'geo');
const name = `dbip-country-lite-${month}.csv.gz`;
const log = (line) => process.stdout.write(`${line}\n`);

const encoderPath = join(root, 'apps', 'server', 'dist', 'views', 'geo-table.js');
const encoder = await import(pathToFileURL(encoderPath).href).catch(() => {
  process.stderr.write(`The server's encoder is not built (${encoderPath}): run \`pnpm --filter @adminium/server build\` first.\n`);
  process.exit(1);
});

await mkdir(scratch, { recursive: true });
const source = join(scratch, name);
const have = await stat(source).then(
  (found) => found.size > 0,
  () => false,
);
if (have) log(`have ${name}`);
else {
  if (offline) throw new Error(`${name} is not in ${scratch}, and --offline fetches nothing`);
  log(`fetching ${name} …`);
  const response = await fetch(SOURCE + name);
  if (!response.ok || response.body === null) throw new Error(`${name}: HTTP ${String(response.status)}`);
  // To a part file first: a download that stops halfway is not mistaken for the file.
  await pipeline(Readable.fromWeb(response.body), createWriteStream(`${source}.part`));
  await rename(`${source}.part`, source);
}

async function* ranges() {
  const lines = createInterface({ input: createReadStream(source).pipe(createGunzip()), crlfDelay: Infinity });
  let n = 0;
  for await (const line of lines) {
    n += 1;
    if (line.trim() === '') continue;
    const cells = line.split(',').map((cell) => cell.trim().replace(/^"|"$/g, ''));
    if (cells.length !== 3) throw new Error(`${name} line ${String(n)}: three cells expected, found ${String(cells.length)}`);
    const [first, last, country] = cells;
    // DB-IP marks ranges of no country "ZZ": left out, so they read as unknown.
    if (country === 'ZZ') continue;
    yield { first, last, country };
  }
}

const list = [];
for await (const range of ranges()) list.push(range);
const bytes = encoder.encodeCountryTable(list, month);
const read = encoder.decodeCountryTable(bytes);
if (!('table' in read)) throw new Error(`The table written does not read back: ${read.fault}`);
await mkdir(outDir, { recursive: true });
await writeFile(join(outDir, 'country-table.bin.part'), bytes);
await rename(join(outDir, 'country-table.bin.part'), join(outDir, 'country-table.bin'));

const countries = new Set(list.map((range) => range.country)).size;
const section = `## The country table

\`country-table.bin\` places a visitor's address in a country, for the region
rules of Studio › Privacy › Tracking and the Country measure (plan 89, N3). The
address is read, turned into a country and dropped: it is never kept. Read by
\`apps/server/src/views/geo.ts\`; its format is described in
\`apps/server/src/views/geo-table.ts\`.

| | |
|---|---|
| Source | [DB-IP](https://db-ip.com) "IP to Country Lite", \`${name}\` |
| Month | ${month} |
| Ranges | ${list.length.toLocaleString('en')} in the source; ${read.table.ranges.v4.toLocaleString('en')} IPv4 and ${read.table.ranges.v6.toLocaleString('en')} IPv6 kept |
| Countries | ${String(countries)} |
| Size | ${(bytes.length / 1_000_000).toFixed(2)} MB |

### Credit

[IP Geolocation by DB-IP](https://db-ip.com). The data is licensed under the
[Creative Commons Attribution 4.0 License](https://creativecommons.org/licenses/by/4.0/).
It was reshaped for Adminium: neighbouring ranges of one country are folded
into one, IPv6 is kept to its first 64 bits, and ranges of no country are left out.

### Making it again

\`\`\`sh
pnpm --filter @adminium/server build
node scripts/geo/build-country-table.mjs <a scratch directory> [YYYY-MM]
\`\`\`
`;
const readmePath = join(outDir, 'README.md');
const readme = await readFile(readmePath, 'utf8').catch(() => '');
const start = readme.indexOf('## The country table');
const kept = start < 0 ? readme : readme.slice(0, start);
await writeFile(readmePath, `${kept.trimEnd()}\n\n${section}`);
log(`wrote country-table.bin: ${month}, ${String(bytes.length)} bytes, ${String(countries)} countries`);
