// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A TEMPLATE AS A FILE: read from a site app's folder (files only, the
 * working copy, nothing that runs), its pictures cleaned of what a camera
 * wrote, reviewed, and packed only when the review passes, in the one archive
 * shape the server's reader takes back.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterAll, describe, expect, it } from 'vitest';

import { packStagedTree } from '../src/add-ons/pack.js';
import { writeBlankSite } from '../src/designer/site/blank.js';
import { appDir } from '../src/project/apps/read-app.js';
import { packTemplate, readTemplateFolder, readTemplateTarball, stripPictures, TemplateRefused } from '../src/templates/pack.js';
import { reviewTemplate, type TemplateFiles } from '../src/templates/review.js';
import { png } from './picture-images.js';

const MANIFEST = {
  kind: 'add-on',
  manifestVersion: 1,
  key: 'template-pizza-place',
  name: 'Pizza place',
  version: '1.0.0',
  publisher: { id: 'local', name: 'Ana' },
  license: 'MIT',
  description: { key: 'description', fallback: 'A pizza place, with a contact form.' },
  categories: ['template'],
  compatibility: { minAdminiumVersion: '0.3.95' },
  addOn: { attaches: [{ app: '*' }], connect: { kind: 'none' }, template: { app: 'app', site: 'site', seeds: 'seeds', pictures: 'assets/pictures' } },
};

const roots: string[] = [];
afterAll(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true });
});

const json = (value: unknown): string => `${JSON.stringify(value, null, 2)}\n`;
const sha256 = (bytes: Uint8Array): string => createHash('sha256').update(bytes).digest('hex');

/** A blank site in a project folder, with a picture on a spot and a sample row that adds a picture: both carry camera data. */
function siteFolder(): string {
  const root = mkdtempSync(join(tmpdir(), 'adminium-template-'));
  roots.push(root);
  writeBlankSite(root, { key: 'pizza-place', name: 'Pizza place', version: '0.3.95' });
  const dir = appDir(root, 'pizza-place');
  const hero = png({ exif: true });
  const oven = png({ exif: true, fill: 7 });
  mkdirSync(join(dir, 'assets', 'pictures'), { recursive: true });
  writeFileSync(join(dir, 'assets', 'pictures', 'hero.png'), hero.bytes);
  writeFileSync(join(dir, 'assets', 'pictures', 'spots.json'), json({ hero: { label: 'Hero', shape: 'wide', shows: 'the oven', search: 'oven', file: 'hero.png', alt: 'A wood-fired oven', decorative: false } }));
  writeFileSync(
    join(dir, 'assets', 'pictures', 'CREDITS.json'),
    json([
      { file: 'assets/pictures/hero.png', title: 'Oven', creator: 'Ana', creatorUrl: '', licence: 'Own picture', licenceUrl: '', source: 'Upload', page: '', licenceCode: 'own' },
      { file: 'seeds/oven.png', title: 'Oven', creator: 'Ana', creatorUrl: '', licence: 'CC0 1.0', licenceUrl: '', source: 'Upload', page: '', licenceCode: 'cc0' },
    ]),
  );
  mkdirSync(join(dir, 'seeds'));
  writeFileSync(join(dir, 'seeds', 'oven.png'), oven.bytes);
  writeFileSync(join(dir, 'seeds', 'sample.json'), json({ format: 'adminium.sample/1', app: 'pizza-place', assets: { oven: { file: 'seeds/oven.png', sha256: sha256(oven.bytes) } }, tables: [{ ref: 'messages', rows: [{ name: 'Dana', email: 'dana@example.com', message: 'Hello' }] }] }));
  writeFileSync(join(dir, 'manifest', 'sample.json'), json({ sampleData: { file: 'seeds/sample.json' } }));
  // What a template never takes.
  mkdirSync(join(dir, 'hooks'));
  writeFileSync(join(dir, 'hooks', 'on-create.ts'), 'export default () => {};\n');
  writeFileSync(join(dir, 'build.json'), '{}\n');
  mkdirSync(join(dir, 'site', '.published'), { recursive: true });
  writeFileSync(join(dir, 'site', '.published', 'site.json'), '{}\n');
  writeFileSync(join(dir, 'site', 'notes.md'), 'draft\n');
  writeFileSync(join(dir, '.env'), 'KEY=x\n');
  mkdirSync(join(dir, 'assets', 'icons'));
  writeFileSync(join(dir, 'assets', 'icons', 'logo.svg'), '<svg/>');
  symlinkSync(join(root, '..'), join(dir, 'seeds', 'outside'));
  return dir;
}

describe('a site app\'s folder as a template', () => {
  it('takes its parts, its working copy, its sample rows and pictures, and says what it left', () => {
    const { pkg, left } = readTemplateFolder(siteFolder(), MANIFEST);
    expect([...pkg.files.keys()].sort()).toEqual([
      'app/access.json',
      'app/app.json',
      'app/pages/pizza-place-messages.json',
      'app/sample.json',
      'app/tables/messages.json',
      'assets/pictures/CREDITS.json',
      'assets/pictures/hero.png',
      'assets/pictures/spots.json',
      'seeds/oven.png',
      'seeds/sample.json',
      'site/site.json',
    ]);
    expect(left).toEqual(['.env', 'assets/icons', 'build.json', 'hooks', 'seeds/outside', 'site/notes.md']);
    expect(pkg.manifest).toBe(MANIFEST);
  });
});

describe('packing a template', () => {
  it('cleans its pictures, moves a sample\'s hash with its picture, and reads back as it was packed', async () => {
    const { pkg } = readTemplateFolder(siteFolder(), MANIFEST);
    // As it is, the catalog refuses what the camera wrote.
    expect((await reviewTemplate(pkg, { profile: 'catalog' })).verdict).toBe('changes');
    const packed = await packTemplate(pkg, { profile: 'catalog' });
    expect(packed.stripped).toEqual(['assets/pictures/hero.png', 'seeds/oven.png']);
    expect(packed.review.verdict).toBe('pass');
    expect(packed.fileName).toBe('template-pizza-place-1.0.0.tgz');
    expect(packed.integrity).toMatch(/^sha512-/);
    expect(packed.fileCount).toBe(12);

    const back = readTemplateTarball(packed.tarball);
    expect(back.manifest).toEqual(MANIFEST);
    expect(Buffer.from(back.files.get('assets/pictures/hero.png') ?? []).equals(png({ exif: true }).clean)).toBe(true);
    const oven = back.files.get('seeds/oven.png') ?? new Uint8Array();
    expect(Buffer.from(oven).equals(png({ exif: true, fill: 7 }).clean)).toBe(true);
    const sample = JSON.parse(new TextDecoder().decode(back.files.get('seeds/sample.json'))) as { assets: { oven: { sha256: string } } };
    expect(sample.assets.oven.sha256).toBe(sha256(oven));
    expect((await reviewTemplate(back, { profile: 'catalog' })).verdict).toBe('pass');
  });

  it('leaves a clean picture, and one that is no picture, as they are', () => {
    const files = new Map<string, Uint8Array>([
      ['assets/pictures/clean.png', png().bytes],
      ['assets/pictures/not.png', new TextEncoder().encode('text')],
      ['assets/pictures/broken.png', png({ exif: true }).bytes.subarray(0, 40)],
      ['site/site.json', new TextEncoder().encode('{}')],
    ]);
    const { pkg, stripped } = stripPictures({ manifest: MANIFEST, files });
    expect(stripped).toEqual([]);
    for (const [path, bytes] of files) expect(pkg.files.get(path)).toBe(bytes);
  });

  it('packs nothing the review refuses', async () => {
    const pkg: TemplateFiles = { manifest: MANIFEST, files: new Map([['hooks/on-create.ts', new TextEncoder().encode('')]]) };
    const refused = await packTemplate(pkg, { profile: 'private' }).catch((error: unknown) => error);
    expect(refused).toBeInstanceOf(TemplateRefused);
    expect((refused as TemplateRefused).review.verdict).toBe('changes');
    expect((refused as TemplateRefused).message).toMatch(/must be fixed first/);
  });

  it('reads back a package whose manifest does not read, and the review says so', async () => {
    const staging = mkdtempSync(join(tmpdir(), 'adminium-template-bad-'));
    roots.push(staging);
    writeFileSync(join(staging, 'manifest.json'), '{ not json');
    mkdirSync(join(staging, 'site'));
    writeFileSync(join(staging, 'site', 'site.json'), '{}');
    const back = readTemplateTarball((await packStagedTree(staging)).tarball);
    expect(back.manifest).toBe('{ not json');
    const review = await reviewTemplate(back, { profile: 'private' });
    expect(review.findings.some((f) => f.code === 'manifest' && f.level === 'must-fix')).toBe(true);
  });
});
