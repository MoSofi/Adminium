// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `adminium new --from <template>` where sites are on: the project starts as
 * a remix of a site template, a listed one (`key@version`) or a package file.
 * The card is printed and the yes asked before anything is written; a file's
 * credit says it was not reviewed by Adminium; a package the review here
 * refuses is never written; a folder is never a template.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { packStagedTree } from '../src/add-ons/pack.js';
import { runCli } from '../src/cli/run.js';
import { fakeDeps, fakeIo } from './cli-helpers.js';
import { catalogOf, json, pizzeria, pizzeriaTarball, TEMPLATE_KEY, TEMPLATE_MANIFEST, TEMPLATE_VERSION } from './template-remix.helpers.js';

const SITES = { ADMINIUM_EXPERIMENTAL_SITES: 'on' };
const AT = `${TEMPLATE_KEY}@${TEMPLATE_VERSION}`;
const FLAGS = ['--no-install', '--no-git'];

let dir: string;
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'adminium-new-from-'));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

const appJson = (project: string, key: string): Record<string, unknown> => JSON.parse(readFileSync(join(dir, project, 'apps', key, 'manifest', 'app.json'), 'utf8')) as Record<string, unknown>;

describe('adminium new --from a template', () => {
  it('from a file: the card first, the yes, then the project with the remix, credited as not reviewed by Adminium', async () => {
    writeFileSync(join(dir, 'pizzeria.tgz'), (await pizzeriaTarball()).tarball);
    const io = fakeIo({ interactive: true, answers: ['y'] });
    const code = await runCli(['new', 'my-site', ...FLAGS, '--from', './pizzeria.tgz'], { io, deps: fakeDeps({ cwd: dir, env: SITES }) });
    expect(code, io.stderr()).toBe(0);
    expect(io.questions()).toContain('Remix it?');
    const out = io.stdout();
    expect(out).toContain('Remix Pizzeria 1.2.0 by Halden Studio?');
    expect(out).toContain('From a file (pizzeria.tgz): not reviewed by Adminium.');
    expect(out).toContain('Shows anyone: dishes (id, name, price)');
    expect(out).toContain('Brings 3 made-up sample rows');
    expect(out).toContain('Remixed Pizzeria 1.2.0 by Halden Studio (not reviewed by Adminium) into apps/pizzeria/.');
    expect(appJson('my-site', 'pizzeria')).toMatchObject({ key: 'pizzeria', publisher: { id: 'local' }, remix: { from: { key: TEMPLATE_KEY, version: TEMPLATE_VERSION, reviewed: false } } });
    expect(existsSync(join(dir, 'my-site', 'apps', 'pizzeria', 'site', '.published'))).toBe(false);
  });

  it('a listed one, by key and version: asked of the templates list, and reviewed', async () => {
    const packed = await pizzeriaTarball();
    const catalog = catalogOf({ [AT]: { name: 'Pizzeria', author: 'Halden Studio', tarball: packed.tarball, integrity: packed.integrity } }, []);
    const io = fakeIo({ interactive: false });
    const code = await runCli(['new', 'my-site', '--yes', ...FLAGS, '--from', AT], { io, deps: { ...fakeDeps({ cwd: dir, env: SITES }), resolveCatalogTemplate: catalog.resolveCatalogTemplate } });
    expect(code, io.stderr()).toBe(0);
    expect(catalog.asked).toEqual([AT]);
    expect(io.stdout()).toContain('Remixed Pizzeria 1.2.0 by Halden Studio into apps/pizzeria/.');
    expect(appJson('my-site', 'pizzeria')).toMatchObject({ remix: { from: { key: TEMPLATE_KEY, reviewed: true } } });
  });

  it('writes nothing without the yes, or for a package the review here refuses', async () => {
    writeFileSync(join(dir, 'pizzeria.tgz'), (await pizzeriaTarball()).tarball);
    const quiet = fakeIo({ interactive: false });
    expect(await runCli(['new', 'my-site', ...FLAGS, '--from', 'pizzeria.tgz'], { io: quiet, deps: fakeDeps({ cwd: dir, env: SITES }) })).not.toBe(0);
    expect(quiet.stderr()).toContain('Remixing a template needs your yes.');
    expect(existsSync(join(dir, 'my-site'))).toBe(false);

    const no = fakeIo({ interactive: true, answers: ['n'] });
    expect(await runCli(['new', 'my-site', ...FLAGS, '--from', 'pizzeria.tgz'], { io: no, deps: fakeDeps({ cwd: dir, env: SITES }) })).not.toBe(0);
    expect(existsSync(join(dir, 'my-site'))).toBe(false);

    // A stranger's package with code in it, packed past the packer's own review.
    const staging = join(dir, 'staging');
    for (const [path, bytes] of [...pizzeria().files, ['manifest.json', json(TEMPLATE_MANIFEST)] as const, ['hooks/on-create.ts', new TextEncoder().encode('export default () => 1')] as const]) {
      mkdirSync(dirname(join(staging, path)), { recursive: true });
      writeFileSync(join(staging, path), bytes);
    }
    writeFileSync(join(dir, 'bad.tgz'), (await packStagedTree(staging)).tarball);
    const bad = fakeIo({ interactive: false });
    expect(await runCli(['new', 'my-site', '--yes', ...FLAGS, '--from', 'bad.tgz'], { io: bad, deps: fakeDeps({ cwd: dir, env: SITES }) })).not.toBe(0);
    expect(bad.stderr()).toContain('must be fixed by its author first');
    expect(bad.stderr()).toContain('code @ hooks/on-create.ts');
    expect(existsSync(join(dir, 'my-site'))).toBe(false);
  });

  it('says what --from takes: never a folder, a listed one with its version, and only where the list can be read', async () => {
    mkdirSync(join(dir, 'harbor'));
    const cases: [string, string][] = [
      ['./harbor', '--from takes a template, not a folder. For a folder that holds an HTML site, use --from-html ./harbor'],
      [TEMPLATE_KEY, `give the template's version too, as the templates list shows it: --from ${TEMPLATE_KEY}@1.0.0`],
      ['./missing.tgz', '--from: there is no file ./missing.tgz.'],
      [AT, 'This Adminium cannot read the templates list.'],
    ];
    for (const [given, words] of cases) {
      const io = fakeIo({ interactive: false });
      expect(await runCli(['new', 'my-site', '--yes', ...FLAGS, '--from', given], { io, deps: fakeDeps({ cwd: dir, env: SITES }) })).not.toBe(0);
      expect(io.stderr(), given).toContain(words);
    }
    // Where sites are switched off there are no templates.
    const off = fakeIo({ interactive: false });
    expect(await runCli(['new', 'my-site', '--yes', ...FLAGS, '--from', AT], { io: off, deps: fakeDeps({ cwd: dir, env: { ADMINIUM_EXPERIMENTAL_SITES: 'off' } }) })).not.toBe(0);
    expect(off.stderr()).toContain(`There is no template named ${AT}.`);
    expect(existsSync(join(dir, 'my-site'))).toBe(false);
  });
});
