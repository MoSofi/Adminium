// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `adminium skin new <app> --from <look id>`: one of the app's built-in looks
 * (its contract's `looks`), read off the released app wearing it, written as a
 * skin folder with a local manifest, and what the copy could not take printed.
 *
 * The throwaway server and Chromium are stood in for by a fake page
 * (`deps.openLookPage`): it answers the kit's reads as a page wearing the look
 * would. An id that is no look says which looks the app has, and writes nothing.
 */
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import type { ReadPage } from '@adminium/skin-kit/testing';
import { afterEach, describe, expect, it } from 'vitest';

import { skinNewCommand } from '../src/cli/commands/skin/new.js';
import type { OpenLookPage } from '../src/project/skins/review-pages.js';
import { packageTarball } from './app-bundle-helpers.js';

// The shared fixture, copied with looks added: the file other tests pin is left as it is.
const CONTRACT = JSON.parse(readFileSync(new URL('./fixtures/skin-contract-ecommerce-shop.json', import.meta.url), 'utf8')) as Record<string, unknown>;
const LOOKS = [
  { id: 'workshop', name: 'Workshop', author: 'Adminium' },
  { id: 'editorial', name: 'Editorial', author: 'Adminium' },
];

const THEME = (fg: string) => ({
  '--bg': '#ffffff', '--surface': '#ffffff', '--surface-2': '#fafafa', '--surface-3': '#f4f4f4',
  '--border': '#dddddd', '--border-strong': '#bbbbbb', '--border-control': '#767676',
  '--fg': fg, '--fg-muted': '#444444', '--fg-subtle': '#555555',
  '--accent': '#1f4b36', '--accent-fg': '#ffffff', '--accent-2': '#d8c299', '--accent-2-fg': '#1a2a20',
  '--pos': '#1c6a43', '--warn': '#7a4a00', '--danger': '#b0281e', '--info': '#235a8c',
  '--shadow-color': 'rgba(0, 0, 0, .2)',
});

/** A page wearing a look, as the kit reads one: its tokens per theme, no faces of its own. */
function fakePage(): ReadPage & { asked: string[] } {
  const asked: string[] = [];
  return {
    asked,
    url: () => 'http://127.0.0.1:4999/apps/ecommerce-shop/customer/',
    async evaluate<R, A>(_fn: (arg: A) => R | Promise<R>, arg: A): Promise<R> {
      const a = arg as unknown;
      if (a !== null && typeof a === 'object' && 'theme' in a) {
        asked.push(`theme:${String((a as { theme: string }).theme)}`);
        return THEME((a as { theme: string }).theme === 'dark' ? '#000000' : '#111111') as R;
      }
      if (a === undefined) return [] as R; // the page's @font-face rules
      return null as R; // the theme attribute before, its restore, a file fetch
    },
  };
}

let dirs: string[] = [];
afterEach(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true });
  dirs = [];
});

function workspace(contract: Record<string, unknown>): { cwd: string; pkg: string } {
  const cwd = mkdtempSync(join(tmpdir(), 'skin-new-look-'));
  dirs.push(cwd);
  const pkg = join(cwd, 'ecommerce-shop-0.2.40.tgz');
  writeFileSync(pkg, packageTarball({ 'package.json': '{"name":"ecommerce-shop","version":"0.2.40"}', 'customer/skin-contract.json': JSON.stringify(contract) }));
  return { cwd, pkg };
}

async function run(cwd: string, argv: string[], openLookPage: OpenLookPage): Promise<{ out: string[]; code: unknown }> {
  const out: string[] = [];
  const code = await skinNewCommand.run({ io: { out: (line: string) => void out.push(line), err: () => undefined } as never, deps: { cwd, env: {}, openLookPage } as never, argv });
  return { out, code };
}

describe('adminium skin new --from <look>', () => {
  it('reads the look off the released app wearing it, writes the folder and a manifest, and prints the losses', async () => {
    const { cwd, pkg } = workspace({ ...CONTRACT, looks: LOOKS });
    const page = fakePage();
    const opened: { look: string; app: string; version: string }[] = [];
    let closed = 0;
    const open: OpenLookPage = async (opts) => {
      opened.push({ look: opts.look, app: opts.app.key, version: opts.app.version });
      return { page, close: async () => void (closed += 1) };
    };
    const { out, code } = await run(cwd, ['ecommerce-shop', '--from', 'editorial', '--package', pkg, '--author', 'Fern & Kiln'], open);
    expect(code).toBe(0);
    expect(opened).toEqual([{ look: 'editorial', app: 'ecommerce-shop', version: '0.2.40' }]);
    expect(closed).toBe(1);
    expect(page.asked).toEqual(['theme:light', 'theme:dark']);

    const folder = join(cwd, 'ecommerce-shop-skin');
    const skin = JSON.parse(readFileSync(join(folder, 'skin.json'), 'utf8')) as { name: string; of: unknown; tokens: { light: Record<string, string>; dark: Record<string, string> }; slots: object };
    expect(skin.name).toBe('Editorial copy');
    expect(skin.of).toEqual({ app: 'ecommerce-shop', contract: '1.5' });
    expect(skin.tokens.light['--fg']).toBe('#111111');
    expect(skin.tokens.dark['--fg']).toBe('#000000');
    expect(skin.slots).toEqual({});
    expect(readFileSync(join(folder, 'AUTHORS.txt'), 'utf8')).toBe('Editorial copy\nFern & Kiln\nBased on "Editorial" by Adminium (a built-in look of ecommerce-shop 0.2.40: its colours and faces).\n');
    expect(existsSync(join(folder, 'SOURCES.txt'))).toBe(true);
    const manifest = JSON.parse(readFileSync(join(folder, 'manifest.json'), 'utf8')) as { key: string; name: string; publisher: { name: string } };
    expect(manifest).toMatchObject({ key: 'local-editorial-copy-skin', name: 'Editorial copy', publisher: { name: 'Fern & Kiln' } });

    const said = out.join('\n');
    expect(said).toContain('What the copy could not take:');
    expect(said).toContain("Editorial's own drawings of the page");
    expect(said).toContain(`✓ ${folder}`);
  });

  it("tells the page which look is the app's own, the first listed, which a page may wear unmarked", async () => {
    const { cwd, pkg } = workspace({ ...CONTRACT, looks: LOOKS });
    const own: Record<string, boolean | undefined> = {};
    const open: OpenLookPage = async (opts) => {
      own[opts.look] = opts.own;
      return { page: fakePage(), close: async () => undefined };
    };
    expect((await run(cwd, ['ecommerce-shop', 'first', '--from', 'workshop', '--package', pkg], open)).code).toBe(0);
    expect((await run(cwd, ['ecommerce-shop', 'second', '--from', 'editorial', '--package', pkg], open)).code).toBe(0);
    expect(own).toEqual({ workshop: true, editorial: false });
  });

  it('takes --name for the copy', async () => {
    const { cwd, pkg } = workspace({ ...CONTRACT, looks: LOOKS });
    const { code } = await run(cwd, ['ecommerce-shop', 'mine', '--from', 'workshop', '--package', pkg, '--name', 'Bench'], async () => ({ page: fakePage(), close: async () => undefined }));
    expect(code).toBe(0);
    expect(JSON.parse(readFileSync(join(cwd, 'mine', 'skin.json'), 'utf8')).name).toBe('Bench');
    expect(readFileSync(join(cwd, 'mine', 'AUTHORS.txt'), 'utf8')).toContain('Based on "Workshop" by Adminium');
  });

  it('says which looks the app has for an id that is none, and writes nothing', async () => {
    const { cwd, pkg } = workspace({ ...CONTRACT, looks: LOOKS });
    let opened = false;
    const open: OpenLookPage = async () => {
      opened = true;
      return { page: fakePage(), close: async () => undefined };
    };
    await expect(run(cwd, ['ecommerce-shop', '--from', 'poster', '--package', pkg], open)).rejects.toThrow('Its looks: workshop (Workshop), editorial (Editorial).');
    expect(opened).toBe(false);
    expect(existsSync(join(cwd, 'ecommerce-shop-skin'))).toBe(false);

    const bare = workspace(CONTRACT);
    await expect(run(bare.cwd, ['ecommerce-shop', '--from', 'poster', '--package', bare.pkg], open)).rejects.toThrow('ecommerce-shop 0.2.40 lists no built-in looks.');
  });

  it('reads a folder of that name first', async () => {
    const { cwd, pkg } = workspace({ ...CONTRACT, looks: LOOKS });
    const source = join(cwd, 'editorial');
    rmSync(source, { recursive: true, force: true });
    await import('node:fs/promises').then((fs) => fs.mkdir(source));
    writeFileSync(join(source, 'skin.json'), JSON.stringify({ kit: '1.0', of: { app: 'ecommerce-shop', contract: '1.3' }, name: 'Folder', tokens: { light: {}, dark: {} }, slots: {} }));
    const { code } = await run(cwd, ['ecommerce-shop', '--from', 'editorial', '--package', pkg], async () => {
      throw new Error('no look is opened for a folder');
    });
    expect(code).toBe(0);
    expect(readFileSync(join(cwd, 'ecommerce-shop-skin', 'AUTHORS.txt'), 'utf8')).toContain('Based on "Folder" (editorial).');
  });

  it('leaves no half-written folder when the page cannot be read', async () => {
    const { cwd, pkg } = workspace({ ...CONTRACT, looks: LOOKS });
    await expect(run(cwd, ['ecommerce-shop', '--from', 'editorial', '--package', pkg], async () => {
      throw new Error('The shop never said it wears "editorial"');
    })).rejects.toThrow('never said it wears');
    expect(readdirSync(cwd).sort()).toEqual(['ecommerce-shop-0.2.40.tgz']);
  });
});
