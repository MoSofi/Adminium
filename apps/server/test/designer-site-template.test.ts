// SPDX-License-Identifier: AGPL-3.0-only
/**
 * "Publish as template" in a site session (`designer/site/publish-template.ts`): what Describe starts from, the
 * check over the working copy, the pack, and `templates.json`, so the next one says "New version of".
 */
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { writeBlankSite } from '../src/designer/site/blank.js';
import { checkAppTemplate, nextVersion, packAppTemplate, readTemplateMarks, templateDraft, templateKeyOf, templateManifest, TEMPLATES_FILE } from '../src/designer/site/publish-template.js';
import { readTemplateTarball } from '../src/templates/pack.js';
import { APP_VERSION } from '../src/version.js';
import { tempProject } from './app-project-helpers.js';

const KEY = 'rosa-flowers';
let root: string;

beforeEach(() => {
  root = tempProject('adminium-site-template-');
  writeBlankSite(root, { key: KEY, name: 'Rosa', version: APP_VERSION });
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

describe('publish as template', () => {
  it('starts from the app’s name and 1.0.0, and keys the template from the app', () => {
    expect(templateDraft(root, KEY)).toEqual({ again: null, description: { name: 'Rosa', description: '', version: '1.0.0', categories: [] } });
    expect(templateKeyOf(KEY)).toBe('template-rosa-flowers');
    expect(templateKeyOf('template-rosa')).toBe('template-rosa');
    expect(nextVersion('1.2.9')).toBe('1.2.10');
    expect(nextVersion('one')).toBe('1.0.0');
  });

  it('files the template under `template` alone, with what the folder has', () => {
    const manifest = templateManifest(KEY, { name: 'Rosa', description: ' Flowers. ', version: '1.0.0', categories: ['shops'] }, '0.3.95-rc.1', { seeds: false, pictures: true });
    expect(manifest).toMatchObject({
      key: 'template-rosa-flowers',
      categories: ['template'],
      description: { key: 'description', fallback: 'Flowers.' },
      compatibility: { minAdminiumVersion: '0.3.95' },
      addOn: { template: { app: 'app', site: 'site', pictures: 'assets/pictures' } },
    });
  });

  it('checks the working copy, packs it, and marks the app so the next one is a new version', async () => {
    const draft = templateDraft(root, KEY).description;
    const checked = await checkAppTemplate(root, KEY, draft, 'private', APP_VERSION);
    expect(checked.verdict, JSON.stringify(checked.findings.filter((one) => one.level === 'must-fix'))).toBe('pass');

    const packed = await packAppTemplate(root, KEY, { ...draft, description: 'A flower shop.', categories: ['shops'] }, 'private', APP_VERSION);
    expect(packed).toMatchObject({ key: 'template-rosa-flowers', version: '1.0.0', fileName: 'template-rosa-flowers-1.0.0.tgz' });
    expect(packed.integrity).toMatch(/^sha512-/);
    const back = readTemplateTarball(Buffer.from(packed.tarball, 'base64'));
    expect([...back.files.keys()]).toContain('site/site.json');
    // The working copy only: never the published one, never the project's own files.
    expect([...back.files.keys()].some((path) => path.includes('.published') || path.startsWith('.adminium'))).toBe(false);

    expect(readTemplateMarks(root)).toEqual({ [KEY]: { template: 'template-rosa-flowers', version: '1.0.0', name: 'Rosa', description: 'A flower shop.', categories: ['shops'] } });
    expect(templateDraft(root, KEY)).toEqual({
      again: { template: 'template-rosa-flowers', version: '1.0.0', name: 'Rosa', description: 'A flower shop.', categories: ['shops'] },
      description: { name: 'Rosa', description: 'A flower shop.', version: '1.0.1', categories: ['shops'] },
    });
  });

  it('refuses a pack the review does not pass, and writes nothing', async () => {
    // A name that reads as Adminium's own is a must-fix.
    const refused = await packAppTemplate(root, KEY, { name: 'Adminium Flowers', description: '', version: '1.0.0', categories: [] }, 'catalog', APP_VERSION).catch((error: unknown) => error);
    expect(refused).toBeInstanceOf(Error);
    expect(readTemplateMarks(root)).toEqual({});
  });

  it('reads a broken templates.json as no marks', () => {
    mkdirSync(dirname(join(root, TEMPLATES_FILE)), { recursive: true });
    writeFileSync(join(root, TEMPLATES_FILE), '{ not json');
    expect(readTemplateMarks(root)).toEqual({});
  });
});
