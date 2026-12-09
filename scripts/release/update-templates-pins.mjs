#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Update the bundled launch templates' pins.
 *
 *   node scripts/release/update-templates-pins.mjs --releases <RELEASES.json|https URL> [--listings <dir>] [--from <dir>] [--keys a,b]
 *   node scripts/release/update-templates-pins.mjs --local <dir> --listings <dir> [--keys a,b]
 *
 * Writes scripts/release/templates-bundle.json and the server's compiled copy
 * of its pins, apps/server/src/templates/bundled-pins.ts (the server that
 * runs is packed without `scripts/`, and a test holds the two equal).
 *
 * --releases  the release round: each pinned key (or each of --keys) takes the
 *             newest row of the templates repository's RELEASES.json (its
 *             version and sha512). The package is downloaded from
 *             downloads.adminium.dev (or read from --from), checked against
 *             the row, and its manifest gives the engine floor. The pins are
 *             then `"published": true`.
 * --local     before the packages are published: every `template-*.tgz` of a
 *             folder of locally packed packages (or those of --keys), pinned
 *             by their own sha512. The pins are `"published": false`: a build
 *             bundles none of them and a release refuses them, while a run of
 *             fetch-templates-bundle.mjs --from <that folder> bundles them.
 * --listings  a folder of the listings' `<key>.import.json` files
 *             (`marketplace-item-import/1`): each pin's name and line in every
 *             language, its author and its site's languages. Without it a key
 *             already pinned keeps its words; a new key needs it.
 *
 * Zero dependencies, Node >= 20.
 */

import { readdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import { downloadUrl, MAX_TARBALL_BYTES, manifestOf, packageProblem, parsePins, PinError, sriOf, TEMPLATE_KEY_RE, VERSION_RE } from './templates-pins.mjs';

const DOWNLOAD_BASE = 'https://downloads.adminium.dev';
const PINS_FILE = fileURLToPath(new URL('./templates-bundle.json', import.meta.url));
const COMPILED_FILE = fileURLToPath(new URL('../../apps/server/src/templates/bundled-pins.ts', import.meta.url));
const USAGE = 'usage: update-templates-pins.mjs --releases <RELEASES.json|URL> [--listings <dir>] [--from <dir>] [--keys a,b] | --local <dir> --listings <dir> [--keys a,b]';

const COMMENT =
  'The launch templates bundled in the image and the desktop app, so "Start from a template" is never empty offline. Exact pins only, written by update-templates-pins.mjs: --releases from the templates repository\'s RELEASES.json at the release round, --local from locally packed packages before it ("published": false bundles none).';

function fail(message) {
  console.error(`update-templates-pins: ${message}`);
  process.exit(1);
}

function parseArgs(argv) {
  const opts = { releases: null, local: null, listings: null, from: null, keys: null, pins: PINS_FILE, compiled: COMPILED_FILE };
  const takes = { '--releases': 'releases', '--local': 'local', '--listings': 'listings', '--from': 'from', '--keys': 'keys', '--pins': 'pins', '--compiled': 'compiled' };
  for (let i = 0; i < argv.length; i += 1) {
    const name = takes[argv[i]];
    if (name === undefined) fail(`unknown argument "${argv[i]}" (${USAGE})`);
    const value = argv[i + 1];
    if (value === undefined) fail(`${argv[i]} needs a value`);
    opts[name] = value;
    i += 1;
  }
  if ((opts.releases === null) === (opts.local === null)) fail(USAGE);
  return opts;
}

const compare = (a, b) => {
  const x = a.split('.').map(Number);
  const y = b.split('.').map(Number);
  return x[0] - y[0] || x[1] - y[1] || x[2] - y[2];
};

async function readJson(source) {
  if (/^https:\/\//.test(source)) {
    const response = await fetch(source, { redirect: 'error', headers: { 'user-agent': 'Adminium-build/update-templates-pins' } });
    if (!response.ok) throw new Error(`GET ${source} → ${response.status}`);
    return response.json();
  }
  return JSON.parse(await readFile(resolve(source), 'utf8'));
}

/** A listing's words, from its `marketplace-item-import/1` file. */
async function listingFrom(dir, key) {
  const doc = JSON.parse(await readFile(join(resolve(dir), `${key}.import.json`), 'utf8'));
  const name = {};
  const tagline = {};
  for (const [language, texts] of Object.entries(doc.texts ?? {})) {
    if (typeof texts?.name === 'string') name[language] = texts.name;
    if (typeof texts?.tagline === 'string') tagline[language] = texts.tagline;
  }
  const author = { name: doc.item?.author_name, ...(typeof doc.item?.author_url === 'string' ? { url: doc.item.author_url } : {}) };
  return { name, tagline, author, languages: doc.template?.languages ?? [] };
}

async function packageBytes(pin, from) {
  if (from !== null) return readFile(join(resolve(from), `${pin.key}-${pin.version}.tgz`));
  const url = downloadUrl(DOWNLOAD_BASE, pin);
  const response = await fetch(url, { redirect: 'error', headers: { 'user-agent': 'Adminium-build/update-templates-pins' } });
  if (!response.ok) throw new Error(`GET ${url} → ${response.status}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.byteLength > MAX_TARBALL_BYTES) throw new Error(`GET ${url} is over the size cap`);
  return bytes;
}

function compiled(templates) {
  const lines = templates.map((pin) => `  { key: '${pin.key}', version: '${pin.version}', integrity: '${pin.integrity}' },`);
  return `// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The site templates this build bundles, by key, version and the hash of each
 * package: a copy of the pins of \`scripts/release/templates-bundle.json\`,
 * written with it by \`scripts/release/update-templates-pins.mjs\` and held
 * equal to it by a test (\`templates-bundle-script.test.ts\`). A bundled package
 * whose bytes are not listed here is never read.
 *
 * It is a module, not a read of that file, because the server that runs is
 * built and packed without the repository's \`scripts/\` folder.
 */
/** A bundled template's pin: its key, version and the sha512 of its package. */
export interface TemplatePin {
  key: string;
  version: string;
  integrity: string;
}

export const BUNDLED_TEMPLATE_PINS: readonly TemplatePin[] = [${lines.length === 0 ? '' : `\n${lines.join('\n')}\n`}];
`;
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  let current;
  try {
    current = parsePins(JSON.parse(await readFile(resolve(opts.pins), 'utf8')));
  } catch (err) {
    fail(err instanceof Error ? err.message : String(err));
  }
  const wanted = opts.keys === null ? null : opts.keys.split(',').map((key) => key.trim()).filter(Boolean);
  for (const key of wanted ?? []) if (!TEMPLATE_KEY_RE.test(key)) fail(`--keys: "${key}" is not a template key`);

  const next = [];
  if (opts.releases !== null) {
    const ledger = await readJson(opts.releases).catch((err) => fail(`cannot read ${opts.releases}: ${err instanceof Error ? err.message : String(err)}`));
    const rows = Array.isArray(ledger?.releases) ? ledger.releases : [];
    for (const key of wanted ?? current.templates.map((pin) => pin.key)) {
      const newest = rows.filter((row) => row?.key === key && VERSION_RE.test(String(row.version))).sort((a, b) => compare(a.version, b.version)).at(-1);
      if (newest === undefined) fail(`${key}: ${opts.releases} has no release of it`);
      next.push({ key, version: newest.version, integrity: newest.integrity });
    }
  } else {
    const names = (await readdir(resolve(opts.local))).filter((name) => /^template-.+-\d+\.\d+\.\d+\.tgz$/.test(name)).sort();
    for (const name of names) {
      const match = /^(template-.+)-(\d+\.\d+\.\d+)\.tgz$/.exec(name);
      if (wanted !== null && !wanted.includes(match[1])) continue;
      next.push({ key: match[1], version: match[2], integrity: sriOf(await readFile(join(resolve(opts.local), name))) });
    }
    for (const key of wanted ?? []) if (!next.some((pin) => pin.key === key)) fail(`--keys: ${opts.local} has no package of ${key}`);
  }

  const from = opts.local ?? opts.from;
  const templates = [];
  for (const pin of next) {
    let bytes;
    try {
      bytes = await packageBytes(pin, from);
    } catch (err) {
      fail(`${pin.key} ${pin.version}: ${err instanceof Error ? err.message : String(err)}`);
    }
    let manifest;
    try {
      manifest = manifestOf(bytes);
    } catch (err) {
      fail(`${pin.key} ${pin.version}: ${err instanceof PinError ? err.message : String(err)}`);
    }
    const minAdminiumVersion = String(manifest?.compatibility?.minAdminiumVersion ?? '');
    const before = current.templates.find((one) => one.key === pin.key);
    const listing = opts.listings !== null ? await listingFrom(opts.listings, pin.key).catch((err) => fail(`${pin.key}: its listing: ${err instanceof Error ? err.message : String(err)}`)) : before?.listing;
    if (listing === undefined) fail(`${pin.key}: a new pin needs its words: pass --listings <dir>`);
    const full = { ...pin, minAdminiumVersion, listing };
    const problem = packageProblem(full, bytes);
    if (problem !== null) fail(`${pin.key} ${pin.version}: ${problem}`);
    templates.push(full);
    console.log(`pin  ${pin.key} ${pin.version} (Adminium ${minAdminiumVersion}+)`);
  }

  const doc = { schemaVersion: 1, comment: COMMENT, published: opts.releases !== null, templates };
  try {
    parsePins(doc);
  } catch (err) {
    fail(err instanceof Error ? err.message : String(err));
  }
  await writeFile(resolve(opts.pins), `${JSON.stringify(doc, null, 2)}\n`);
  await writeFile(resolve(opts.compiled), compiled(templates));
  console.log(`\n${String(templates.length)} pin(s), "published": ${String(doc.published)}: ${opts.pins} and ${opts.compiled}`);
}

await main();
