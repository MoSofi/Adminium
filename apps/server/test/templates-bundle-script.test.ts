// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE BUILD'S SIDE OF THE BUNDLED SITE TEMPLATES: the pins compiled into the
 * server are the pin file's (`scripts/release/templates-bundle.json`), and the
 * fetch script (`fetch-templates-bundle.mjs`) writes the folder the server
 * reads: each package checked against its pin before it is written, a package
 * not the pinned one refused with nothing written, and a pin of a package not
 * published yet bundles none (said), which a release refuses.
 *
 * What the server does with the folder: `templates-bundled.test.ts`.
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { BUNDLED_TEMPLATE_PINS } from '../src/templates/bundled-pins.js';
import { bundledTemplatesDir, createBundledTemplates, DEFAULT_BUNDLED_TEMPLATES_DIR, type TemplatePin } from '../src/templates/bundled.js';
import { parseTemplatesDocument } from '../src/templates/catalog.js';
import { pizzeriaTarball, TEMPLATE_KEY, TEMPLATE_VERSION } from './template-remix.helpers.js';

const REPO = resolve(import.meta.dirname, '..', '..', '..');
const PIN_FILE = join(REPO, 'scripts', 'release', 'templates-bundle.json');
const FETCH = join(REPO, 'scripts', 'release', 'fetch-templates-bundle.mjs');

const LISTING = {
  name: { en: 'Pizzeria', de: 'Pizzeria' },
  tagline: { en: 'A menu, opening hours and a booking request' },
  author: { name: 'Halden Studio', url: 'https://example.com/halden' },
  languages: ['en', 'de'],
};

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'adminium-templates-script-'));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

/** The pizzeria test template, packed, and a pin file that pins it (unpublished: a local pack). */
async function pinned(published = false): Promise<{ tarball: Uint8Array; integrity: string; pins: string; from: string; pin: TemplatePin }> {
  const { tarball, integrity } = await pizzeriaTarball();
  const from = join(dir, 'packed');
  mkdirSync(from, { recursive: true });
  writeFileSync(join(from, `${TEMPLATE_KEY}-${TEMPLATE_VERSION}.tgz`), tarball);
  const pins = join(dir, 'templates-bundle.json');
  const pin = { key: TEMPLATE_KEY, version: TEMPLATE_VERSION, integrity };
  writeFileSync(pins, JSON.stringify({ schemaVersion: 1, published, templates: [{ ...pin, minAdminiumVersion: '0.3.95', listing: LISTING }] }));
  return { tarball, integrity, pins, from, pin };
}

function fetchBundle(out: string, ...args: string[]): { status: number | null; stdout: string; stderr: string } {
  const run = spawnSync(process.execPath, [FETCH, out, ...args], { encoding: 'utf8', env: { ...process.env, GITHUB_ACTIONS: '' } });
  return { status: run.status, stdout: run.stdout, stderr: run.stderr };
}

/** A bundle folder written by the fetch script from the packed test template, and its pins. */
async function bundle(): Promise<{ folder: string; pin: TemplatePin; tarball: Uint8Array }> {
  const { pins, from, pin, tarball } = await pinned();
  const folder = join(dir, 'templates-bundle');
  const run = fetchBundle(folder, '--pins', pins, '--from', from);
  expect(run.status, run.stderr).toBe(0);
  return { folder, pin, tarball };
}

describe('the pins', () => {
  it('compiled into the server are the pin file’s, key, version and sha512', () => {
    const file = JSON.parse(readFileSync(PIN_FILE, 'utf8')) as { published: boolean; templates: (TemplatePin & { listing: unknown })[] };
    expect(BUNDLED_TEMPLATE_PINS).toEqual(file.templates.map(({ key, version, integrity }) => ({ key, version, integrity })));
    expect(typeof file.published).toBe('boolean');
  });

  it('name a folder of the server’s working folder unless the environment names one', () => {
    expect(bundledTemplatesDir({})).toBe(resolve(DEFAULT_BUNDLED_TEMPLATES_DIR));
    expect(bundledTemplatesDir({ ADMINIUM_BUNDLED_TEMPLATES: '  ' })).toBe(resolve(DEFAULT_BUNDLED_TEMPLATES_DIR));
    expect(bundledTemplatesDir({ ADMINIUM_BUNDLED_TEMPLATES: '/opt/templates' })).toBe('/opt/templates');
  });
});

describe('the fetch script', () => {
  it('writes each pinned package, its fingerprint and the folder’s index, from a folder of local packs', async () => {
    const { folder, pin } = await bundle();
    expect(readdirSync(folder).sort()).toEqual(['catalog.json', `${TEMPLATE_KEY}-${TEMPLATE_VERSION}.tgz`, `${TEMPLATE_KEY}-${TEMPLATE_VERSION}.tgz.integrity`]);
    expect(readFileSync(join(folder, `${TEMPLATE_KEY}-${TEMPLATE_VERSION}.tgz.integrity`), 'utf8').trim()).toBe(pin.integrity);
    // The index is the templates list's own format, as the server reads it.
    const index = parseTemplatesDocument(JSON.parse(readFileSync(join(folder, 'catalog.json'), 'utf8')), 0);
    expect(index?.templates).toEqual([
      expect.objectContaining({ key: TEMPLATE_KEY, version: TEMPLATE_VERSION, name: LISTING.name, author: expect.objectContaining({ name: 'Halden Studio' }) as unknown, integrity: pin.integrity, minAdminiumVersion: '0.3.95' }),
    ]);
    // The server reads what it wrote.
    expect((await createBundledTemplates({ dir: folder, pins: [pin] }).entries()).map((one) => one.key)).toEqual([TEMPLATE_KEY]);
    // Again: what is there and matches is kept.
    expect(fetchBundle(folder, '--pins', join(dir, 'templates-bundle.json'), '--from', join(dir, 'packed')).status).toBe(0);
  });

  it('refuses a package that is not the pinned one, and writes nothing', async () => {
    const { pins, from } = await pinned();
    const packed = join(from, `${TEMPLATE_KEY}-${TEMPLATE_VERSION}.tgz`);
    const bytes = readFileSync(packed);
    bytes.writeUInt8(bytes.readUInt8(bytes.length - 1) ^ 0xff, bytes.length - 1);
    writeFileSync(packed, bytes);
    const folder = join(dir, 'out');
    const run = fetchBundle(folder, '--pins', pins, '--from', from);
    expect(run.status).not.toBe(0);
    expect(existsSync(join(folder, 'catalog.json'))).toBe(false);
    expect(existsSync(join(folder, `${TEMPLATE_KEY}-${TEMPLATE_VERSION}.tgz`))).toBe(false);
  });

  it('bundles none of a package not published yet, and says so; a release refuses it', async () => {
    const { pins } = await pinned(false);
    const folder = join(dir, 'nightly');
    const nightly = fetchBundle(folder, '--pins', pins);
    expect(nightly.status, nightly.stderr).toBe(0);
    expect(`${nightly.stdout}${nightly.stderr}`).toMatch(/not published/i);
    expect(parseTemplatesDocument(JSON.parse(readFileSync(join(folder, 'catalog.json'), 'utf8')), 0)?.templates).toEqual([]);
    const release = fetchBundle(join(dir, 'release'), '--pins', pins, '--require-published');
    expect(release.status).toBe(1);
  });
});
