// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A site's files where its app is served from and in its package: the
 * published copy always, the working copy in a build only, its faces and its
 * pictures; never a link or a hidden file; what was there before is replaced.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { copySiteFiles, siteFilesOf } from '../src/project/apps/site-files.js';

let scratch: string;
let app: string;

beforeEach(() => {
  scratch = mkdtempSync(join(tmpdir(), 'site-files-'));
  app = join(scratch, 'apps', 'bakery');
  mkdirSync(join(app, 'site', '.published'), { recursive: true });
  mkdirSync(join(app, 'site', 'fonts'), { recursive: true });
  mkdirSync(join(app, 'assets', 'pictures', 'menu'), { recursive: true });
  writeFileSync(join(app, 'site', 'site.json'), '{"working":true}');
  writeFileSync(join(app, 'site', '.published', 'site.json'), '{"published":true}');
  writeFileSync(join(app, 'site', 'fonts', 'lora-400.woff2'), 'wOF2');
  writeFileSync(join(app, 'site', 'fonts', 'OFL-Lora.txt'), 'OFL');
  writeFileSync(join(app, 'site', 'notes.md'), 'not a site file');
  writeFileSync(join(app, 'assets', 'pictures', 'spots.json'), '{}');
  writeFileSync(join(app, 'assets', 'pictures', 'menu', 'rye.png'), 'png');
  writeFileSync(join(app, 'assets', 'pictures', '.DS_Store'), 'x');
  writeFileSync(join(scratch, 'secret.txt'), 'secret');
  symlinkSync(join(scratch, 'secret.txt'), join(app, 'assets', 'pictures', 'linked.png'));
});

afterEach(() => rmSync(scratch, { recursive: true, force: true }));

describe('a site\'s files', () => {
  it('lists the published copy, faces and pictures; the working copy only for a build', () => {
    const packed = ['assets/pictures/menu/rye.png', 'assets/pictures/spots.json', 'site/.published/site.json', 'site/fonts/OFL-Lora.txt', 'site/fonts/lora-400.woff2'];
    expect(siteFilesOf(app, { working: false }).sort()).toEqual(packed);
    expect(siteFilesOf(app, { working: true }).sort()).toEqual([...packed, 'site/site.json'].sort());
    expect(siteFilesOf(join(scratch, 'none'), { working: true })).toEqual([]);
  });

  it('replaces what a build held: a picture taken out and a site unpublished are gone', () => {
    const out = join(scratch, 'build');
    copySiteFiles(app, out, { working: true });
    expect(readFileSync(join(out, 'site', '.published', 'site.json'), 'utf8')).toBe('{"published":true}');
    expect(existsSync(join(out, 'assets', 'pictures', 'linked.png'))).toBe(false);
    expect(existsSync(join(out, 'site', 'notes.md'))).toBe(false);
    rmSync(join(app, 'assets', 'pictures', 'menu', 'rye.png'));
    rmSync(join(app, 'site', '.published', 'site.json'));
    copySiteFiles(app, out, { working: true });
    expect(existsSync(join(out, 'assets', 'pictures', 'menu', 'rye.png'))).toBe(false);
    expect(existsSync(join(out, 'site', '.published', 'site.json'))).toBe(false);
    expect(existsSync(join(out, 'site', 'site.json'))).toBe(true);
  });
});
