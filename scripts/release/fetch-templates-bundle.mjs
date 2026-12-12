#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Fetch the bundled launch templates.
 *
 *   node scripts/release/fetch-templates-bundle.mjs <outDir> [--pins <file>] [--from <dir>] [--require-published]
 *
 * Writes, for each pin of scripts/release/templates-bundle.json, the pair the
 * server reads (`apps/server/src/templates/bundled.ts`) into a FLAT folder,
 * and the folder's index:
 *
 *   <outDir>/<key>-<version>.tgz
 *   <outDir>/<key>-<version>.tgz.integrity   (the `sha512-<base64>` SRI string)
 *   <outDir>/catalog.json                    (`adminium-templates/1`, one entry per pin)
 *
 * so "Start from a template" lists them, and a remix reads them, when the
 * templates list on adminium.dev can't be reached. Two call sites, both at
 * build time: the Docker `build` stage parks the set at /app/templates-bundle
 * (the server's working-folder default), and desktop-release.yml parks it in
 * apps/desktop/resources/ for the packaged app.
 *
 * The packages come from downloads.adminium.dev (the address the server
 * itself downloads a template from), or with `--from <dir>` from a folder of
 * `<key>-<version>.tgz` files (packed locally, before they are published).
 * Every package is checked against its pin before it is written: its sha512
 * in constant time, and its manifest's key, version and engine floor. The
 * server checks the sha512 again, against its own compiled copy of the pins,
 * before a remix reads a byte. The index is written from the pins' own words;
 * the server reads only the entries whose key, version and sha512 it pins.
 *
 * While the pin file says `"published": false` (pins of packages that are not
 * on the download host yet), a run without `--from` writes an empty index and
 * says so: the nightly image builds before the release round. With
 * `--require-published` (a release) it refuses instead.
 *
 * Idempotent: a package already on disk that matches its pin is kept.
 * Redirects are refused and every body is read under a size cap.
 *
 * Zero dependencies, Node >= 20.
 */

import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

import { INDEX_FILE, MAX_TARBALL_BYTES, PinError, downloadUrl, indexOf, loadPins, packageProblem, TEMPLATES_FORMAT } from './templates-pins.mjs';

/** The only host this script downloads from: the release files' download folder. */
const DOWNLOAD_BASE = 'https://downloads.adminium.dev';
const DEFAULT_PINS = fileURLToPath(new URL('./templates-bundle.json', import.meta.url));
const USAGE = 'usage: node scripts/release/fetch-templates-bundle.mjs <outDir> [--pins <file>] [--from <dir>] [--require-published]';

function fail(message) {
  console.error(`fetch-templates-bundle: ${message}`);
  process.exit(1);
}

function parseArgs(argv) {
  let outDir;
  let pinsPath = DEFAULT_PINS;
  let from = null;
  let requirePublished = false;
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--pins' || arg === '--from') {
      const value = argv[i + 1];
      if (value === undefined) fail(`${arg} needs a path`);
      if (arg === '--pins') pinsPath = value;
      else from = value;
      i += 1;
    } else if (arg === '--require-published') {
      requirePublished = true;
    } else if (arg.startsWith('-')) {
      fail(`unknown option "${arg}" (${USAGE})`);
    } else if (outDir === undefined) {
      outDir = arg;
    } else {
      fail(`unexpected argument "${arg}": exactly one output folder, please`);
    }
  }
  if (outDir === undefined) fail(USAGE);
  return { outDir: resolve(outDir), pinsPath: resolve(pinsPath), from: from === null ? null : resolve(from), requirePublished };
}

async function download(pin) {
  const url = downloadUrl(DOWNLOAD_BASE, pin);
  const response = await fetch(url, { redirect: 'error', headers: { 'user-agent': 'Adminium-build/fetch-templates-bundle' } });
  if (!response.ok || response.body === null) throw new Error(`GET ${url} → ${response.status}`);
  const chunks = [];
  let total = 0;
  for await (const chunk of response.body) {
    total += chunk.byteLength;
    if (total > MAX_TARBALL_BYTES) throw new Error(`GET ${url} exceeded the ${String(MAX_TARBALL_BYTES)}-byte cap`);
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

async function packageFor(pin, from) {
  if (from === null) return download(pin);
  const bytes = await readFile(join(from, `${pin.key}-${pin.version}.tgz`));
  if (bytes.byteLength > MAX_TARBALL_BYTES) throw new Error(`${pin.key}-${pin.version}.tgz is over the ${String(MAX_TARBALL_BYTES)}-byte cap`);
  return bytes;
}

/** Write a file whole or not at all: beside it first, then moved in. */
async function writeWhole(target, bytes) {
  const temp = `${target}.partial`;
  try {
    await writeFile(temp, bytes);
    await rename(temp, target);
  } catch (err) {
    await rm(temp, { force: true });
    throw err;
  }
}

async function main() {
  const { outDir, pinsPath, from, requirePublished } = parseArgs(process.argv.slice(2));
  let doc;
  try {
    doc = await loadPins(pinsPath);
  } catch (err) {
    fail(err instanceof Error ? err.message : String(err));
  }
  await mkdir(outDir, { recursive: true });

  let pins = doc.templates;
  if (!doc.published && from === null && pins.length > 0) {
    if (requirePublished) {
      fail(
        `${pinsPath} pins ${String(pins.length)} template(s) that are not on ${DOWNLOAD_BASE} yet ("published": false). ` +
          'Publish them and update the pins (update-templates-pins.mjs --releases), or empty the list to bundle none.',
      );
    }
    console.log(`::warning::the template pins are not published yet ("published": false): no template is bundled`);
    pins = [];
  }

  for (const pin of pins) {
    const fileName = `${pin.key}-${pin.version}.tgz`;
    const target = join(outDir, fileName);
    const existing = await readFile(target).catch(() => null);
    let status = 'kept (verified)';
    let bytes = existing;
    if (existing === null || packageProblem(pin, existing) !== null) {
      try {
        bytes = await packageFor(pin, from);
      } catch (err) {
        const cause = err instanceof Error && err.cause instanceof Error ? ` (${err.cause.message})` : '';
        fail(`${pin.key}: ${from === null ? 'download' : 'read'} failed: ${err instanceof Error ? err.message : String(err)}${cause}`);
      }
      let problem;
      try {
        problem = packageProblem(pin, bytes);
      } catch (err) {
        problem = err instanceof PinError ? err.message : String(err);
      }
      if (problem !== null) fail(`${pin.key}: ${problem}. Refusing to write it.`);
      try {
        await writeWhole(target, bytes);
      } catch (err) {
        fail(`${pin.key}: could not write ${target}: ${err instanceof Error ? err.message : String(err)}`);
      }
      status = from === null ? 'downloaded' : 'copied';
    }
    await writeFile(`${target}.integrity`, `${pin.integrity}\n`);
    console.log(`ok   ${fileName} (${String(bytes.byteLength)} bytes) ${status}, hash and manifest verified`);
  }

  // The index last: a folder whose packages did not all arrive has none, so the server bundles nothing from it.
  await writeWhole(join(outDir, INDEX_FILE), `${JSON.stringify(indexOf(pins, new Date().toISOString()), null, 2)}\n`);
  console.log(`\n${String(pins.length)} template(s) in ${outDir} (${INDEX_FILE}, ${TEMPLATES_FORMAT})`);
}

await main();
