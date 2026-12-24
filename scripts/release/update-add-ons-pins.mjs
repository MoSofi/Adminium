#!/usr/bin/env node
// SPDX-License-Identifier: MIT
/**
 * Update the bundled add-ons' pins, at the release round.
 *
 *   node scripts/release/update-add-ons-pins.mjs --releases <RELEASES.json|https URL> [--add key,key]
 *   node scripts/release/update-add-ons-pins.mjs --compile
 *
 * --releases  each bundled add-on (and each of --add) takes the newest row of
 *             the add-ons repository's RELEASES.json: its version, and the
 *             sha512 of the bytes the download host serves. The new pins are
 *             written to add-ons-bundle.json and ADDED to add-ons-released.json,
 *             where the earlier ones stay.
 * --compile   writes only the server's compiled copies, from the two files.
 *
 * WHY THE EARLIER PINS STAY. A package put on a server by hand is trusted by
 * its bytes: they are ones this build names. Were only the current pins named,
 * an update of Adminium would take that trust from a package nobody touched.
 * An entry is a key, a version and a hash, never a key or a version alone, and
 * a hash that is on the list already is never changed: a ledger that names
 * other bytes for the same version stops the run.
 *
 * The add-ons are on no npm registry: their ledger is what names their bytes.
 * Each build fetches the bundled ones and checks them against these pins
 * (fetch-add-ons-bundle.mjs) before a release leaves, so an earlier pin was
 * checked by the release that bundled it.
 *
 * Zero dependencies, Node >= 20.
 */

import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const at = (path) => fileURLToPath(new URL(path, import.meta.url));
const FILES = {
  bundle: at('./add-ons-bundle.json'),
  released: at('./add-ons-released.json'),
  'bundled-module': at('../../apps/server/src/add-ons/bundled-pins.ts'),
  'released-module': at('../../apps/server/src/add-ons/released-pins.ts'),
};
const USAGE = 'usage: update-add-ons-pins.mjs --releases <RELEASES.json|URL> [--add key,key] | --compile';

const KEY_RE = /^[a-z][a-z0-9-]*$/;
const VERSION_RE = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
/** sha512 = 64 digest bytes = 88 base64 characters (two `=` of padding). */
const SRI_RE = /^sha512-[A-Za-z0-9+/]{86}==$/;

function fail(message) {
  console.error(`update-add-ons-pins: ${message}`);
  process.exit(1);
}

function parseArgs(argv) {
  const opts = { releases: null, add: [], compile: false, files: { ...FILES } };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--compile') {
      opts.compile = true;
      continue;
    }
    const value = argv[i + 1];
    if (value === undefined) fail(`${arg} needs a value (${USAGE})`);
    i += 1;
    if (arg === '--releases') opts.releases = value;
    else if (arg === '--add') opts.add = value.split(',').map((key) => key.trim()).filter(Boolean);
    else if (arg.startsWith('--') && Object.hasOwn(FILES, arg.slice(2))) opts.files[arg.slice(2)] = resolve(value);
    else fail(`unknown argument "${arg}" (${USAGE})`);
  }
  if (opts.compile === (opts.releases !== null)) fail(USAGE);
  return opts;
}

const compare = (a, b) => {
  const [x, y] = [a, b].map((version) => version.split('.').map(Number));
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
};
const byKeyAndVersion = (a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : compare(a.version, b.version));

/** Only a key, an exact version and a sha512 make a pin. */
function pinOf(row, where) {
  if (!KEY_RE.test(String(row?.key))) fail(`${where}: "${String(row?.key)}" is not an add-on key`);
  if (!VERSION_RE.test(String(row.version))) fail(`${where}: ${row.key} has no exact version`);
  if (!SRI_RE.test(String(row.integrity))) fail(`${where}: ${row.key} ${row.version} has no sha512`);
  return { key: row.key, version: row.version, integrity: row.integrity };
}

async function readJson(source) {
  if (/^https:\/\//.test(source)) {
    const response = await fetch(source, { redirect: 'error', headers: { 'user-agent': 'Adminium-build/update-add-ons-pins' } });
    if (!response.ok) fail(`GET ${source} → ${String(response.status)}`);
    return response.json();
  }
  return JSON.parse(await readFile(resolve(source), 'utf8'));
}

const list = (pins) => pins.map((pin) => `  { key: '${pin.key}', version: '${pin.version}', integrity: '${pin.integrity}' },`).join('\n');

const bundledModule = (pins) => `// SPDX-License-Identifier: MIT
/**
 * The add-on packages this build bundles, by key, version and the hash of
 * each tarball: a copy of \`scripts/release/add-ons-bundle.json\`, written with
 * it by \`scripts/release/update-add-ons-pins.mjs\` and held equal to it by a
 * test (\`add-on-decide-trust.test.ts\`). A package whose bytes are listed here
 * may run code that decides inside a save (\`decide.ts\`).
 *
 * It is a module, not a read of that file, because the server that runs is
 * built and packed without the repository's \`scripts/\` folder.
 */
import type { TrustedPackage } from './decide.js';

export const BUNDLED_PINS: readonly TrustedPackage[] = [
${list(pins)}
];
`;

const releasedModule = (pins) => `// SPDX-License-Identifier: MIT
/**
 * The official add-on packages that releases of Adminium have bundled, the
 * ones of this build included, by key, version and the hash of each tarball: a
 * copy of \`scripts/release/add-ons-released.json\`, written by
 * \`scripts/release/update-add-ons-pins.mjs\`. A package put on a server by hand
 * and trusted by its bytes stays trusted when a later Adminium bundles a newer
 * one. Only these bytes: another package of the same key and version is not.
 */
import type { TrustedPackage } from './decide.js';

export const RELEASED_PINS: readonly TrustedPackage[] = [
${list(pins)}
];
`;

async function main() {
  const { releases, add, files } = parseArgs(process.argv.slice(2));
  const bundle = await readJson(files.bundle);
  const released = await readJson(files.released);
  let pins = bundle.addOns.map((pin) => pinOf(pin, files.bundle));
  const kept = new Map(released.addOns.map((pin) => [`${pin.key}@${pin.version}`, pinOf(pin, files.released)]));

  if (releases !== null) {
    const ledger = await readJson(releases);
    const rows = Array.isArray(ledger?.releases) ? ledger.releases : [];
    pins = [...new Set([...pins.map((pin) => pin.key), ...add])].sort().map((key) => {
      const newest = rows.filter((row) => row?.key === key && VERSION_RE.test(String(row.version))).sort((a, b) => compare(a.version, b.version)).at(-1);
      if (newest === undefined) fail(`${key}: ${releases} has no release of it`);
      return pinOf(newest, releases);
    });
  }
  for (const pin of pins) {
    const id = `${pin.key}@${pin.version}`;
    const before = kept.get(id);
    if (before !== undefined && before.integrity !== pin.integrity) fail(`${id}: other bytes were released under this version already`);
    kept.set(id, pin);
  }
  const all = [...kept.values()].sort(byKeyAndVersion);

  if (releases !== null) await writeFile(files.bundle, `${JSON.stringify({ ...bundle, addOns: pins }, null, 2)}\n`);
  await writeFile(files.released, `${JSON.stringify({ ...released, addOns: all }, null, 2)}\n`);
  await writeFile(files['bundled-module'], bundledModule(pins));
  await writeFile(files['released-module'], releasedModule(all));
  console.log(`${String(pins.length)} bundled, ${String(all.length)} released`);
}

await main();
