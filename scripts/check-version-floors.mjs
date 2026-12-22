#!/usr/bin/env node
// SPDX-License-Identifier: MIT
/**
 * A release is never older than the words it reads.
 *
 * A manifest word that only a newer Adminium reads names that version (its
 * floor, `packages/manifest/src/words.ts`). A floor is written before the
 * release exists, so it is a guess at its number. When the work then goes out
 * under a LOWER number, the release refuses every manifest that uses the
 * word, and says the reader needs a version nobody can get. The tests do not
 * notice: they set the version to the floor.
 *
 * So: while a changeset waits, a floor may be ahead of the package's version.
 * Once the version is cut (the changesets are used up), none may.
 *
 *   node scripts/check-version-floors.mjs [--self-test]
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

/** -1, 0 or 1. A pre-release comes before its release: 0.4.0-rc.9 < 0.4.0-rc.10 < 0.4.0. */
function compare(a, b) {
  const [left, right] = [a, b].map((version) => {
    const [, major, minor, patch, rc] = /^(\d+)\.(\d+)\.(\d+)(?:-rc\.(\d+))?$/.exec(version);
    return [Number(major), Number(minor), Number(patch), rc === undefined ? Number.POSITIVE_INFINITY : Number(rc)];
  });
  for (let i = 0; i < left.length; i += 1) if (left[i] !== right[i]) return left[i] < right[i] ? -1 : 1;
  return 0;
}

/** Every version written as a value in a source file, with its line. Comments are not values. */
function versionsIn(text) {
  return text.split('\n').flatMap((line, index) => {
    if (/^\s*(\*|\/\/|\/\*)/.test(line)) return [];
    return [...line.matchAll(/'(\d+\.\d+\.\d+(?:-rc\.\d+)?)'/g)].map((match) => ({ version: match[1], line: index + 1 }));
  });
}

/** What is wrong: the floors past `current`, unless a changeset waits. */
const ahead = (floors, current, waiting) => (waiting ? [] : floors.filter((floor) => compare(floor.version, current) > 0));

if (process.argv.includes('--self-test')) {
  const floors = versionsIn("/** From 9.9.9. */\n * '9.9.9'\nexport const A = '0.4.12';\nexport const B = '0.4.0-rc.17';");
  const cases = [
    ['reads values, not comments', floors.length === 2],
    ['refuses a release below a floor', ahead(floors, '0.4.11', false).map((floor) => floor.version).join() === '0.4.12'],
    ['takes the release itself, and a later one', ahead(floors, '0.4.12', false).length === 0 && ahead(floors, '0.5.0', false).length === 0],
    ['lets work in progress name its release', ahead(floors, '0.4.10', true).length === 0],
    ['orders pre-releases', compare('0.4.0-rc.9', '0.4.0-rc.10') === -1 && compare('0.4.0-rc.10', '0.4.0') === -1 && compare('0.4.2', '0.4.10') === -1],
  ];
  const failed = cases.filter(([, passed]) => !passed);
  for (const [name] of failed) console.error(`version floors self-test failed: ${name}`);
  if (failed.length > 0) process.exit(1);
  console.log(`version floors self-test: ${String(cases.length)} cases pass`);
  process.exit(0);
}

const from = join(root, 'packages/manifest/src');
const floors = readdirSync(from)
  .filter((file) => file.endsWith('.ts'))
  .flatMap((file) => versionsIn(readFileSync(join(from, file), 'utf8')).map((floor) => ({ ...floor, file: `packages/manifest/src/${file}` })));
const current = JSON.parse(readFileSync(join(root, 'packages/manifest/package.json'), 'utf8')).version;
const waiting = readdirSync(join(root, '.changeset')).some((file) => file.endsWith('.md') && file !== 'README.md');
if (floors.length < 100) {
  console.error(`Only ${String(floors.length)} floors were found in packages/manifest/src: the scan no longer reads them.`);
  process.exit(1);
}
const wrong = ahead(floors, current, waiting);
if (wrong.length > 0) {
  console.error(`This release is ${current}, and it reads words that name a later one, so it would refuse every manifest that uses them:`);
  for (const floor of wrong) console.error(`  ${floor.file}:${String(floor.line)}  ${floor.version}`);
  console.error('Release under that number or a later one, or set the floors (and the guides that name them) to this one.');
  process.exit(1);
}
const highest = floors.reduce((top, floor) => (compare(floor.version, top) > 0 ? floor.version : top), '0.0.0');
console.log(`version floors: ${String(floors.length)} read, the highest ${highest}, the version ${current}${waiting ? ' with changesets waiting' : ''}`);
