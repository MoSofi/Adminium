// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `adminium skin list --app <key>`: after the catalog's skins, the app's
 * built-in looks (its contract's `looks`, each a start for `skin new --from`),
 * and, inside a project whose database opens, the skin packages installed
 * there for the app, own or catalog. Outside a project nothing is said about
 * installed ones; `--json` carries both lists.
 */
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { manifestsRepo } from '@adminium/meta';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { skinListCommand } from '../src/cli/commands/skin/list.js';
import type { CliRuntime } from '../src/cli/runtime.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';

// The shared fixture, copied with looks added: the file other tests pin is left as it is.
const CONTRACT = JSON.parse(readFileSync(new URL('./fixtures/skin-contract-ecommerce-shop.json', import.meta.url), 'utf8')) as Record<string, unknown>;
const LOOKS = [
  { id: 'workshop', name: 'Workshop', author: 'Adminium' },
  { id: 'editorial', name: 'Editorial', author: 'Adminium' },
];
const IDENTITY = { encrypt: (v: string) => v, decrypt: (v: string) => v };
const SECRET = 'a'.repeat(64);

const skinDocument = (key: string, publisher: { id: string; name: string }, app = 'ecommerce-shop') => ({
  kind: 'add-on', manifestVersion: 1, key, name: key === 'local-fern-skin' ? 'Fern' : 'Harbour', version: '1.0.0', publisher,
  license: 'MIT', description: { key: 'd', fallback: 'A look.' }, categories: ['skin'], compatibility: { minAdminiumVersion: '0.3.0' },
  addOn: { attaches: [{ app }], connect: { kind: 'none' }, skin: { of: { app, contract: '1.3' }, data: 'skin.json', assets: [] } },
});

let dirs: string[] = [];
let handle: MetaHandle | null = null;
beforeEach(() => {
  // The catalog is not open: its skins are not what this is about.
  vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 404 })));
});
afterEach(async () => {
  vi.unstubAllGlobals();
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
  dirs = [];
  await handle?.destroy();
  handle = null;
});

function folder(name: string): string {
  const dir = mkdtempSync(join(tmpdir(), name));
  dirs.push(dir);
  return dir;
}

async function run(cwd: string, argv: string[], openRuntime: () => Promise<CliRuntime>): Promise<{ out: string[]; err: string[] }> {
  const out: string[] = [];
  const err: string[] = [];
  const code = await skinListCommand.run({ io: { out: (line: string) => void out.push(line), err: (line: string) => void err.push(line) } as never, deps: { cwd, env: { ADMINIUM_SECRET: SECRET }, openRuntime } as never, argv });
  expect(code).toBe(0);
  return { out, err };
}

/** A project folder with a database file, whose runtime is a migrated meta holding two skins for the app and one for another. */
async function project(): Promise<{ root: string; openRuntime: () => Promise<CliRuntime> }> {
  const root = folder('skin-list-project-');
  writeFileSync(join(root, 'package.json'), '{"name":"p","private":true,"type":"module"}\n');
  writeFileSync(join(root, 'adminium.config.mjs'), 'export default {};\n');
  mkdirSync(join(root, 'data'));
  writeFileSync(join(root, 'data', 'meta.db'), '');
  handle = await META_ENGINES[0]!.make();
  const meta = handle.meta;
  const repo = manifestsRepo(meta, IDENTITY);
  await repo.install({ manifestKey: 'local-fern-skin', version: '1.0.0', kind: 'add-on', source: 'upload', document: skinDocument('local-fern-skin', { id: 'local', name: 'Fern' }) });
  await repo.install({ manifestKey: 'skin-ecommerce-shop-harbour', version: '1.2.0', kind: 'add-on', source: 'catalog', document: skinDocument('skin-ecommerce-shop-harbour', { id: 'harbour-studio', name: 'Harbour Studio' }) });
  await repo.install({ manifestKey: 'local-other-skin', version: '1.0.0', kind: 'add-on', source: 'upload', document: skinDocument('local-other-skin', { id: 'local', name: 'Other' }, 'maker') });
  const openRuntime = vi.fn(async () => ({ metaStore: { meta }, close: async () => undefined }) as unknown as CliRuntime);
  return { root, openRuntime };
}

describe('adminium skin list', () => {
  it("lists the app's built-in looks, and says nothing of installed ones outside a project", async () => {
    const cwd = folder('skin-list-');
    writeFileSync(join(cwd, 'contract.json'), JSON.stringify({ ...CONTRACT, looks: LOOKS }));
    const openRuntime = vi.fn(async () => {
      throw new Error('no database is opened outside a project');
    });
    const { out, err } = await run(cwd, ['--app', 'ecommerce-shop', '--contract', 'contract.json'], openRuntime);
    expect(out.join('\n')).toBe(
      [
        'The skins catalog is not open yet: no catalog skins for ecommerce-shop. Make one with  adminium skin new ecommerce-shop.',
        '\nBuilt-in looks of ecommerce-shop:',
        '  workshop   Workshop',
        '  editorial  Editorial',
        'Copy with:  adminium skin new ecommerce-shop --from <id>',
      ].join('\n'),
    );
    expect(err).toEqual([]);
    expect(openRuntime).not.toHaveBeenCalled();

    const json = JSON.parse((await run(cwd, ['--app', 'ecommerce-shop', '--contract', 'contract.json', '--json'], openRuntime)).out.join('\n')) as Record<string, unknown>;
    expect(json['looks']).toEqual(LOOKS);
    expect(json).not.toHaveProperty('installed');
  });

  it('lists the skins installed for the app inside a project, own and catalog', async () => {
    const { root, openRuntime } = await project();
    writeFileSync(join(root, 'contract.json'), JSON.stringify({ ...CONTRACT, looks: LOOKS }));
    const { out } = await run(root, ['--app', 'ecommerce-shop', '--contract', 'contract.json'], openRuntime);
    const said = out.join('\n');
    expect(said).toContain('Copy with:  adminium skin new ecommerce-shop --from <id>');
    expect(said).toContain(
      ['\nInstalled here:', '  local-fern-skin 1.0.0              own  "Fern"', '  skin-ecommerce-shop-harbour 1.2.0  catalog  "Harbour"'].join('\n'),
    );
    expect(said).not.toContain('local-other-skin');
    expect(openRuntime).toHaveBeenCalledTimes(1);

    const json = JSON.parse((await run(root, ['--app', 'ecommerce-shop', '--contract', 'contract.json', '--json'], openRuntime)).out.join('\n')) as Record<string, unknown>;
    expect(json['looks']).toEqual(LOOKS);
    expect(json['installed']).toEqual([
      { key: 'local-fern-skin', version: '1.0.0', name: 'Fern', own: true },
      { key: 'skin-ecommerce-shop-harbour', version: '1.2.0', name: 'Harbour', own: false },
    ]);
  });

  it('says so, and lists none, in a project that has no database yet; a contract with no looks lists none', async () => {
    const { root, openRuntime } = await project();
    rmSync(join(root, 'data', 'meta.db'));
    writeFileSync(join(root, 'contract.json'), JSON.stringify(CONTRACT));
    const { out, err } = await run(root, ['--app', 'ecommerce-shop', '--contract', 'contract.json'], openRuntime);
    expect(out.join('\n')).not.toContain('Built-in looks');
    expect(out.join('\n')).not.toContain('Installed here');
    expect(err).toEqual(['(What is installed here is not listed: this project has no database yet.)']);
    expect(openRuntime).not.toHaveBeenCalled();
  });
});
