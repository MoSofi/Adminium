// SPDX-License-Identifier: MIT
/**
 * Make the Docker image's starter store: `<tree>/starter-store/`, the embedded
 * meta store with every migration applied and no row in it. A first start
 * copies it instead of running the migrations (`apps/server/src/meta/starter.ts`).
 *
 * Runs on the deployed tree, after the comments are stripped, so the ledger's
 * checksums are of the very files the image runs.
 *
 *   node scripts/release/make-starter-store.mjs /app
 */
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const root = process.argv[2];
if (root === undefined) {
  console.error('usage: make-starter-store.mjs <deployed tree>');
  process.exit(1);
}
const { writeStarterStore, STARTER_STORE_DIR } = await import(pathToFileURL(join(resolve(root), 'dist', 'meta', 'starter.js')).href);
const { file, migrations } = await writeStarterStore(STARTER_STORE_DIR);
if (migrations === 0) {
  console.error('no migration was applied');
  process.exit(1);
}
console.log(`starter store: ${file}, ${migrations} migrations`);
