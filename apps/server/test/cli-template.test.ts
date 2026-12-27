// SPDX-License-Identifier: MIT
/**
 * `adminium template …` through the CLI, on a site app in a temp project:
 * a template folder made from it (files only, what it left said), checked in
 * plain words (exit 2 when something must be fixed), packed only when nothing
 * must be, listed with the Designer's and the catalog's; `--from` waits on the
 * remix and says so, and runs through the one handed in; the preview runs
 * only with sites on, and only for a template that passes.
 */
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { gunzipSync } from 'node:zlib';

import { readTarEntries } from '../src/add-ons/archive.js';
import { runCli } from '../src/cli/run.js';
import type { FetchTemplates, RemixTemplate, TemplateSource } from '../src/cli/commands/template/seams.js';
import type { CliDeps } from '../src/cli/runtime.js';
import { writeBlankSite } from '../src/designer/site/blank.js';
import { readTemplateTarball } from '../src/templates/pack.js';
import { floorOf } from '@adminium/manifest';
import { APP_VERSION } from '../src/version.js';
import { fakeDeps, fakeIo } from './cli-helpers.js';
import { png } from './picture-images.js';

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'adminium-cli-template-'));
  writeFileSync(join(root, 'adminium.config.ts'), 'export default {};\n');
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

function write(files: Record<string, string | Uint8Array>): void {
  for (const [path, value] of Object.entries(files)) {
    const file = join(root, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, value);
  }
}

/** A site app with a picture on a spot (carrying camera data), and what a template never takes. */
function siteApp(key = 'pizza-place'): void {
  writeBlankSite(root, { key, name: 'Pizza place', version: APP_VERSION });
  write({
    [`apps/${key}/assets/pictures/hero.png`]: png({ exif: true }).bytes,
    [`apps/${key}/assets/pictures/spots.json`]: JSON.stringify({ hero: { label: 'Hero', shape: 'wide', shows: 'the oven', search: 'oven', file: 'hero.png', alt: 'A wood-fired oven', decorative: false } }),
    [`apps/${key}/assets/pictures/CREDITS.json`]: JSON.stringify([{ file: 'assets/pictures/hero.png', title: 'Oven', creator: 'Ana', creatorUrl: '', licence: 'Own picture', licenceUrl: '', source: 'Upload', page: '', licenceCode: 'own' }]),
    [`apps/${key}/hooks/on-create.ts`]: 'export default () => {};\n',
    [`apps/${key}/site/.published/site.json`]: '{}\n',
    [`apps/${key}/.env`]: 'KEY=x\n',
  });
}

async function run(argv: string[], deps: Partial<CliDeps> = {}, cwd = root) {
  const io = fakeIo({ interactive: false });
  const code = await runCli(['template', ...argv], { io, deps: { ...fakeDeps({ cwd, env: {} }), ...deps } });
  return { code, out: io.stdout(), err: io.stderr() };
}

const manifestOf = (folder: string) => JSON.parse(readFileSync(join(root, folder, 'manifest.json'), 'utf8')) as Record<string, unknown>;

describe('adminium template', () => {
  it('lists its commands, gives each its help, and is listed in the root help', async () => {
    const bare = await run([]);
    expect(bare.code).toBe(0);
    for (const name of ['list', 'new', 'check', 'preview', 'pack']) expect(bare.out).toContain(`  ${name}`);
    const help = await run(['pack', '--help']);
    expect(help.out).toContain('Usage: adminium template pack');
    const unknown = await run(['frobnicate']);
    expect(unknown.code).toBe(1);
    expect(unknown.err).toContain('Unknown template command "frobnicate"');
    const io = fakeIo({ interactive: false });
    await runCli(['--help'], { io, deps: fakeDeps({ cwd: root, env: {} }) });
    expect(io.stdout()).toMatch(/^\s+template\s/m);
  });
});

describe('adminium template new', () => {
  it("makes a template folder from a site app: its files only, the template's manifest, what it left said", async () => {
    siteApp();
    const made = await run(['new', 'pizza-place', '--author', 'Ana']);
    expect(made.code, made.err).toBe(0);
    expect(made.out).toContain('templates/pizza-place: the template template-pizza-place 1.0.0');
    expect(made.out).toContain('Not copied (a template never carries them): .env, hooks');
    expect(made.out).toContain('Nothing must be fixed');
    const files = readdirSync(join(root, 'templates', 'pizza-place'), { recursive: true }).map(String).sort();
    expect(files).toContain('app/app.json');
    expect(files).toContain('site/site.json');
    expect(files).toContain('assets/pictures/hero.png');
    expect(files.some((f) => f.includes('hooks') || f.includes('.published') || f.includes('.env'))).toBe(false);
    const manifest = manifestOf('templates/pizza-place');
    expect(manifest).toMatchObject({
      kind: 'add-on',
      key: 'template-pizza-place',
      name: 'Pizza place',
      version: '1.0.0',
      publisher: { id: 'local', name: 'Ana' },
      license: 'MIT',
      categories: ['template'],
      // A new app's floor is this build, a candidate's tail kept; the template keeps it.
      compatibility: { minAdminiumVersion: floorOf(APP_VERSION) },
      addOn: { template: { app: 'app', site: 'site', pictures: 'assets/pictures' } },
    });
    expect((manifest['addOn'] as { template: Record<string, unknown> }).template['seeds']).toBeUndefined();

    const again = await run(['new', 'pizza-place']);
    expect(again.code).toBe(1);
    expect(again.err).toContain('is not empty');
  });

  it('makes Adminium’s own as Adminium publishes, and refuses a name that only looks like it, before writing', async () => {
    siteApp();
    const ours = await run(['new', 'pizza-place', 'ours', '--author', 'Adminium']);
    expect(ours.code, ours.err).toBe(0);
    expect(manifestOf('ours')['publisher']).toEqual({ id: 'adminium', name: 'Adminium' });
    // The check agrees with what it wrote.
    const checked = await run(['check', 'ours', '--catalog', '--json']);
    expect((JSON.parse(checked.out) as { findings: { code: string }[] }).findings.map((one) => one.code)).not.toContain('text-adminium');
    for (const name of ['Adminium Team', 'ADMINIUM']) {
      const refused = await run(['new', 'pizza-place', `x-${name.length}`, '--author', name]);
      expect(refused.code).toBe(1);
      expect(refused.err).toContain("reads as Adminium's own name");
      expect(existsSync(join(root, `x-${name.length}`))).toBe(false);
    }
  });

  it('takes a key, a name, a version and a folder of its own', async () => {
    siteApp();
    const made = await run(['new', 'pizza-place', 'elsewhere', '--key', 'template-oven', '--name', 'Oven', '--version', '2.1.0']);
    expect(made.code, made.err).toBe(0);
    expect(manifestOf('elsewhere')).toMatchObject({ key: 'template-oven', name: 'Oven', version: '2.1.0' });
    expect((await run(['new', 'pizza-place', 'x', '--version', 'two'])).err).toContain('--version takes x.y.z');
    expect((await run(['new', 'pizza-place', 'y', '--key', 'Bad Key'])).err).toContain("can't be a template's key");
  });

  it('refuses what is not a site app written as parts, and outside a project', async () => {
    write({ 'apps/plain/manifest/app.json': '{}' });
    expect((await run(['new', 'plain'])).err).toContain('is not a site');
    write({ 'apps/single/manifest.json': '{}', 'apps/single/site/site.json': '{}' });
    const single = await run(['new', 'single']);
    expect(single.err).toContain('keeps its manifest in one manifest.json');
    expect(single.err).toContain('adminium app check single --split');
    expect((await run(['new', 'missing'])).err).toContain('There is no app "missing"');
    expect((await run(['new'])).err).toContain('Which site app?');
    const outside = mkdtempSync(join(tmpdir(), 'adminium-no-project-'));
    try {
      expect((await run(['new', 'pizza-place'], {}, outside)).err).toContain('runs inside a project');
    } finally {
      rmSync(outside, { recursive: true, force: true });
    }
  });

  it('says plainly that starting from a template waits on the remix, and writes nothing', async () => {
    const result = await run(['new', 'pizza', '--from', 'template-bakery@1.0.0', '--yes']);
    expect(result.code).toBe(1);
    expect(result.err).toContain('needs the remix, which is not on this server yet');
    expect(existsSync(join(root, 'apps'))).toBe(false);
    expect(existsSync(join(root, 'templates'))).toBe(false);
  });

  describe('--from, through the remix handed in', () => {
    const card = {
      template: { key: 'template-bakery', version: '1.2.0', name: 'Bakery', author: 'Bo', reviewed: true },
      name: 'Bakery',
      appKey: 'bakery',
      shows: [{ table: 'breads', columns: ['name', 'price'] }],
      takes: [{ table: 'messages', columns: ['name', 'email', 'message'] }],
      sends: [{ rule: 'new-message', table: 'messages' }],
      addOns: [{ key: 'maps', name: 'Maps', publisher: 'adminium' }],
      sampleRows: 6,
    };
    function remix(): { fn: RemixTemplate; sources: TemplateSource[]; writes: unknown[] } {
      const sources: TemplateSource[] = [];
      const writes: unknown[] = [];
      const fn: RemixTemplate = async (source) => {
        sources.push(source);
        return Promise.resolve({
          card,
          write: async (input) => {
            writes.push(input);
            writeBlankSite(root, { key: input.appKey, name: input.name, version: APP_VERSION });
            return Promise.resolve(['manifest/app.json']);
          },
        });
      };
      return { fn, sources, writes };
    }

    it('shows the card, remixes on --yes, and makes the template folder from the new app', async () => {
      const r = remix();
      const result = await run(['new', '--from', 'template-bakery@1.2.0', '--yes'], { remixTemplate: r.fn });
      expect(result.code, result.err).toBe(0);
      expect(r.sources).toEqual([{ kind: 'catalog', key: 'template-bakery', version: '1.2.0' }]);
      expect(result.out).toContain('Bakery 1.2.0 by Bo, reviewed by Adminium');
      expect(result.out).toContain('shows anyone: breads (name, price)');
      expect(result.out).toContain('takes in: messages (name, email, message)');
      expect(result.out).toContain('mails your staff from: new-message');
      expect(result.out).toContain('needs: Maps (maps)');
      expect(result.out).toContain('brings 6 made-up sample row(s)');
      expect(r.writes).toEqual([{ appKey: 'bakery', name: 'Bakery', addOns: ['maps'] }]);
      expect(result.out).toContain('The remix is your app bakery');
      expect(manifestOf('templates/bakery')).toMatchObject({ key: 'template-bakery' });
    });

    it('takes a file, names the app as asked, and asks the catalog which version a bare key is', async () => {
      const r = remix();
      write({ 'bakery.tgz': new Uint8Array([1, 2, 3]) });
      const file = await run(['new', 'my-bakery', '--from', 'bakery.tgz', '--yes'], { remixTemplate: r.fn });
      expect(file.code, file.err).toBe(0);
      expect(r.sources[0]).toEqual({ kind: 'file', bytes: new Uint8Array([1, 2, 3]), label: 'bakery.tgz' });
      expect(r.writes[0]).toMatchObject({ appKey: 'my-bakery' });
      expect(existsSync(join(root, 'templates', 'my-bakery', 'manifest.json'))).toBe(true);

      const fetchTemplates: FetchTemplates = () => Promise.resolve({ open: true, templates: [{ key: 'template-bakery', version: '1.4.0', name: 'Bakery', author: 'Bo' }] });
      const bare = await run(['new', 'other', '--from', 'template-bakery', '--yes'], { remixTemplate: r.fn, fetchTemplates });
      expect(bare.code, bare.err).toBe(0);
      expect(r.sources[1]).toEqual({ kind: 'catalog', key: 'template-bakery', version: '1.4.0' });
      expect((await run(['new', 'xx', '--from', 'template-nope', '--yes'], { remixTemplate: r.fn, fetchTemplates })).err).toContain('lists no "template-nope"');
      expect((await run(['new', 'xx', '--from', 'template-nope', '--yes'], { remixTemplate: r.fn })).err).toContain('not open on this server yet');
      expect((await run(['new', 'xx', '--from', 'missing/file.tgz'], { remixTemplate: r.fn })).err).toContain('There is no template file');
      expect((await run(['new', 'xx', '--from', 'Not A Key'], { remixTemplate: r.fn })).err).toContain('--from takes a catalog key');
    });

    it('writes nothing without a yes, and says why a template is refused', async () => {
      const r = remix();
      const asked = await run(['new', '--from', 'template-bakery@1.2.0'], { remixTemplate: r.fn });
      expect(asked.code).toBe(1);
      expect(asked.err).toContain('pass --yes');
      expect(r.writes).toEqual([]);

      const io = fakeIo({ interactive: true, answers: ['n'] });
      const no = await runCli(['template', 'new', '--from', 'template-bakery@1.2.0'], { io, deps: { ...fakeDeps({ cwd: root, env: {} }), remixTemplate: r.fn } });
      expect(no).toBe(0);
      expect(io.stdout()).toContain('Nothing was written.');
      expect(r.writes).toEqual([]);

      const refused: RemixTemplate = () => Promise.reject(Object.assign(new Error('The template is not one Adminium can remix.'), { findings: [{ level: 'must-fix', where: 'app/hooks', words: 'is code' }] }));
      const result = await run(['new', '--from', 'template-bakery@1.2.0', '--yes'], { remixTemplate: refused });
      expect(result.code).toBe(1);
      expect(result.err).toContain('The template is not one Adminium can remix.');
      expect(result.err).toContain('✗ app/hooks: is code');
    });
  });
});

describe('adminium template check', () => {
  it('passes a clean folder, by its path or its name in the project, and exits 2 on what must be fixed', async () => {
    siteApp();
    await run(['new', 'pizza-place']);
    const byName = await run(['check', 'pizza-place']);
    expect(byName.code, byName.out).toBe(0);
    expect(byName.out).toContain('Checked templates/pizza-place as your own template.');
    expect(byName.out).toContain('Languages: en');
    expect(byName.out).toContain('✓ Nothing must be fixed');
    const byPath = await run(['check'], {}, join(root, 'templates', 'pizza-place'));
    expect(byPath.code).toBe(0);

    write({ 'templates/pizza-place/hooks/on-create.ts': 'export default () => {};\n', 'templates/pizza-place/.notes': 'x' });
    const refused = await run(['check', 'templates/pizza-place']);
    expect(refused.code).toBe(2);
    expect(refused.out).toContain('✗ hooks/on-create.ts: is code (hooks)');
    expect(refused.out).toContain('Left out (hidden files and links never go into a template): .notes');
    expect(refused.out).toMatch(/1 must-fix, \d+ should-fix: fix what must be fixed/);

    const json = await run(['check', 'pizza-place', '--json']);
    const report = JSON.parse(json.out) as { verdict: string; findings: unknown[]; left: string[]; app?: unknown };
    expect(report.verdict).toBe('changes');
    expect(report.left).toEqual(['.notes']);
    expect(report.app).toBeUndefined();
  });

  it('holds it to the catalog with --catalog: the camera data in a picture must go', async () => {
    siteApp();
    await run(['new', 'pizza-place']);
    const own = await run(['check', 'pizza-place']);
    expect(own.code).toBe(0);
    const catalog = await run(['check', 'pizza-place', '--catalog']);
    expect(catalog.code).toBe(2);
    expect(catalog.out).toContain('as a catalog template');
    expect(catalog.out).toContain('assets/pictures/hero.png');
  });

  it("says a site app's folder is not a template's, and how to make one", async () => {
    siteApp();
    const result = await run(['check', 'apps/pizza-place']);
    expect(result.code).toBe(1);
    expect(result.err).toContain('holds no template');
    expect(result.err).toContain('adminium template new pizza-place');
    expect((await run(['check', 'nothing-here'])).err).toContain('Make one with  adminium template new <app>');
  });
});

describe('adminium template check --catalog', () => {
  it('asks for the word on each picture marked own, as the Designer does, until --confirm-own gives it', async () => {
    siteApp();
    await run(['new', 'pizza-place']);
    const asked = await run(['check', 'pizza-place', '--catalog']);
    expect(asked.out).toContain('! assets/pictures/hero.png: is marked Your own (you took or made it yourself, not with AI)');
    const confirmed = await run(['check', 'pizza-place', '--catalog', '--confirm-own']);
    expect(confirmed.out).not.toContain('is marked Your own');
    // Should-fix only: it never blocks a pack.
    expect((await run(['pack', 'pizza-place', '--catalog', '--out', 'dist'])).code).toBe(0);
  });
});

describe('adminium template pack', () => {
  it('cleans the pictures and writes the file and its fingerprint, which read back as the folder', async () => {
    siteApp();
    await run(['new', 'pizza-place']);
    const packed = await run(['pack', 'pizza-place', '--catalog', '--out', 'dist']);
    expect(packed.code, packed.out + packed.err).toBe(0);
    expect(packed.out).toContain('Cleaned 1 picture(s) of what a camera wrote: assets/pictures/hero.png');
    expect(packed.out).toContain('dist/template-pizza-place-1.0.0.tgz');
    expect(packed.out).toContain('https://adminium.dev/templates/submit/');
    const tarball = readFileSync(join(root, 'dist', 'template-pizza-place-1.0.0.tgz'));
    expect(readFileSync(join(root, 'dist', 'template-pizza-place-1.0.0.tgz.integrity'), 'utf8')).toMatch(/^sha512-/);
    const back = readTemplateTarball(tarball);
    expect(back.manifest).toEqual(manifestOf('templates/pizza-place'));
    expect(Buffer.from(back.files.get('assets/pictures/hero.png') ?? []).equals(png({ exif: true }).clean)).toBe(true);

    const own = await run(['pack', 'pizza-place']);
    expect(own.code).toBe(0);
    expect(existsSync(join(root, 'templates', 'template-pizza-place-1.0.0.tgz'))).toBe(true);
    expect(own.out).toContain('adminium template new --from <file>');
  });

  it('packs nothing the review refuses', async () => {
    siteApp();
    await run(['new', 'pizza-place']);
    write({ 'templates/pizza-place/app/roles.json': '[]' });
    const refused = await run(['pack', 'pizza-place', '--out', 'dist']);
    expect(refused.code).toBe(2);
    expect(refused.out).toContain('✗ app/roles.json: is refused');
    expect(refused.err).toContain('Not packed: 1 things must be fixed first.');
    expect(existsSync(join(root, 'dist'))).toBe(false);
  });
});

describe('adminium template list', () => {
  it("lists the project's folders, the Designer's templates and the catalog's", async () => {
    siteApp();
    await run(['new', 'pizza-place']);
    write({ '.adminium/designer/templates.json': JSON.stringify({ cafe: { template: 'template-cafe', version: '1.1.0' }, broken: { template: 3 } }) });
    const listed = await run(['list']);
    expect(listed.code).toBe(0);
    expect(listed.out).toContain('templates/pizza-place  template-pizza-place 1.0.0  "Pizza place", from the app pizza-place');
    expect(listed.out).toContain('cafe  as template-cafe 1.1.0');
    expect(listed.out).not.toContain('broken');
    expect(listed.out).toContain('The templates catalog is not open on this server yet.');

    const fetchTemplates = vi.fn<FetchTemplates>(() => Promise.resolve({ open: true, templates: [{ key: 'template-bakery', version: '1.4.0', name: 'Bakery', author: 'Bo' }] }));
    const withCatalog = await run(['list'], { fetchTemplates });
    expect(withCatalog.out).toContain('template-bakery 1.4.0  "Bakery" by Bo');
    expect(withCatalog.out).toContain('adminium template new --from <key>');
    const json = JSON.parse((await run(['list', '--json'], { fetchTemplates })).out) as { folders: unknown[]; designer: unknown[]; catalog: { open: boolean } };
    expect(json.folders).toHaveLength(1);
    expect(json.designer).toEqual([{ app: 'cafe', template: 'template-cafe', version: '1.1.0' }]);
    expect(json.catalog.open).toBe(true);

    const empty = await run(['list'], { fetchTemplates: () => Promise.resolve({ open: true, templates: [] }) }, mkdtempSync(join(tmpdir(), 'adminium-no-project-')));
    expect(empty.out).toContain('Not in a project');
    expect(empty.out).toContain('lists none yet');
    const down = await run(['list'], { fetchTemplates: () => Promise.reject(new Error('offline')) });
    expect(down.out).toContain('The templates catalog did not answer: offline');
    // Where the list can't be read, the ones that came with this Adminium, said so.
    const bundled = await run(['list'], { fetchTemplates: () => Promise.resolve({ open: true, templates: [{ key: 'template-bakery', version: '1.0.0', name: 'Bakery', author: 'Adminium', bundled: true }], unread: 'this server makes no calls to the internet' }) });
    expect(bundled.out).toContain("The templates catalog can't be read (this server makes no calls to the internet). These came with this Adminium:");
    expect(bundled.out).toContain('template-bakery 1.0.0  "Bakery" by Adminium');
  });

  it('says how to make the first one', async () => {
    expect((await run(['list'])).out).toContain('No templates in this project yet.');
  });
});

describe('adminium template preview', () => {
  it('runs only with sites on, and only for a template that passes its review', async () => {
    siteApp();
    await run(['new', 'pizza-place']);
    const off = await run(['preview', 'pizza-place'], { env: { ADMINIUM_EXPERIMENTAL_SITES: 'off' } });
    expect(off.code).toBe(1);
    expect(off.err).toContain('Sites are switched off here');
    expect(off.err).toContain('ADMINIUM_EXPERIMENTAL_SITES=off');

    write({ 'templates/pizza-place/app/roles.json': '[]' });
    const on = { env: {} };
    const refused = await run(['preview', 'pizza-place'], on);
    expect(refused.code).toBe(2);
    expect(refused.err).toContain('Not shown');
    expect((await run(['preview', 'pizza-place', '--port', 'x'], on)).err).toContain('--port is a port number');
  });
});

describe('adminium template pack --app', () => {
  it('packs the site as an app, published, and not together with --catalog', async () => {
    siteApp();
    await run(['new', 'pizza-place']);
    const packed = await run(['pack', 'pizza-place', '--app', '--out', 'out']);
    expect(packed.code, packed.out + packed.err).toBe(0);
    const name = /out\/(pizza-place-[\d.]+\.tgz)/.exec(packed.out)?.[1];
    expect(name).toBeDefined();
    const files = new Map(readTarEntries(gunzipSync(readFileSync(join(root, 'out', name!)))).map((entry) => [entry.path, Buffer.from(entry.bytes).toString()]));
    expect(JSON.parse(files.get('manifest.json')!)).toMatchObject({ key: 'pizza-place' });
    expect(files.has('site/.published/site.json')).toBe(true);
    const both = await run(['pack', 'pizza-place', '--app', '--catalog']);
    expect(both.code).toBe(1);
    expect(both.err).toContain('give one of them');
  });
});
