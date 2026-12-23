// SPDX-License-Identifier: MIT
/**
 * THE FOLDER CHECK OF AN APP'S POINTS TO CHECK (`adminium app check`, build and
 * pack, the Designer's check): a place that names a word names one of the
 * app's own (`translations/`), and is told at the file and the place it is
 * written in. Installing refuses the same (`points-to-check.test.ts`).
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { splitManifest } from '@adminium/manifest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { checkAppWithFiles } from '../src/project/apps/check-app.js';

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'check-app-points-'));
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

const text = (words: string) => ({ 'en-US': words });
const points = (where: string[]) => ({ list: [{ key: 'early-start', rev: 1, ask: 'lawyer', where, title: text('Starting early'), does: text('It asks.'), why: text('The law differs.'), choice: text('We ask once.') }] });

/** An app folder with one page over one table; `split` writes its manifest as parts, the points in their own. */
function app(where: string[], opts: { split?: boolean; words?: boolean } = {}): void {
  const manifest = {
    kind: 'app',
    manifestVersion: 1,
    key: 'shop',
    name: 'Shop',
    version: '0.1.0',
    publisher: { id: 'local', name: 'Local' },
    license: 'UNLICENSED',
    description: { key: 'shop.description', fallback: 'A shop.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: '0.4.13' },
    frontends: [{ side: 'staff', kind: 'none' }],
    requiredSchema: { prefixed: true, tables: [{ ref: 'parts', columns: [{ ref: 'id', type: 'int', role: 'pk' }, { ref: 'name', type: 'text', maxLength: 80, nullable: true }] }] },
    pages: [{ ref: 'shop-parts', template: 'page-crud', title: { key: 'shop.parts', fallback: 'Parts' }, nav: { group: 'manifest:shop', icon: 'box', order: 1 }, bindings: { main: 'parts' } }],
    points: points(where),
  };
  const files: Record<string, string> = Object.fromEntries(
    opts.split === true ? splitManifest(manifest).map((part) => [`manifest/${part.path}`, part.text]) : [['manifest.json', `${JSON.stringify(manifest, null, 2)}\n`]],
  );
  if (opts.words !== false) {
    files['translations/index.json'] = JSON.stringify({ format: 'adminium-translations/1', english: 'en-US', languages: ['en-US'], parts: ['customer'], plural: 'pipe' });
    files['translations/customer/en-US.json'] = JSON.stringify({ 'early.ask': 'May we start early?' });
  }
  rmSync(join(root, 'apps'), { recursive: true, force: true });
  for (const [path, body] of Object.entries(files)) {
    const file = join(root, 'apps/shop', path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, body);
  }
}
/** What the check says of the points, as `file: path: message`. */
const said = async (): Promise<string[]> => (await checkAppWithFiles(root, 'shop', { version: '0.4.13' })).findings.filter((one) => JSON.stringify(one).includes('early')).map((one) => `${one.file}: ${one.path ?? ''}: ${one.message}`);

describe('a point that names a word', () => {
  it('names one the app has', async () => {
    app(['words:customer:early.ask']);
    expect(await said()).toEqual([]);
    app(['words:customer:early.answer']);
    expect(await said()).toEqual(['apps/shop/manifest.json: points.list.0.where.0: "words:customer:early.answer" is no word of this package: translations/customer/en-US.json has no "early.answer"']);
  });

  it('is told at the points’ own part file, and when the app has no words at all', async () => {
    app(['words:staff:early.ask'], { split: true, words: false });
    expect(await said()).toEqual(['apps/shop/manifest/points.json: list.0.where.0: "words:staff:early.ask" is no word of this package: the package has no translations/index.json']);
  });
});
