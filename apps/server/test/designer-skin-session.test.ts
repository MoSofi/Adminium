// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The Designer's skin sessions (plan 86 S1): a session of its own kind, with
 * its own prompt and tools, writing only `skins/<folder>/`.
 *
 * What is held here: an app session is told nothing about skins and a skin
 * session nothing about apps; both fit the smallest window with room to talk;
 * the skin jail lets the model write the skin's data and CSS and nothing else;
 * a skin starts as a blank that passes the kit's review, and only for an app
 * whose served build speaks a contract.
 */
import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { ASSISTANT_INPUT_TOKEN_LIMIT, estimateTokens } from '@adminium/llm';
import type { SkinContract } from '@adminium/skin-kit';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { createPrompt, toolTokens } from '../src/designer/prompt.js';
import type { DesignerSession } from '../src/designer/session-store.js';
import { createSkills } from '../src/designer/skills.js';
import { createSkinJail } from '../src/designer/skin/jail.js';
import { contractInWords, SKIN_PREAMBLE } from '../src/designer/skin/prompt.js';
import { skinAware, skinFolderFor, skinPipeline, startSkin } from '../src/designer/skin/session.js';
import { createSkinSources } from '../src/designer/skin/sources.js';
import { createSkinTools, SKIN_TOOL_NAMES } from '../src/designer/skin/tools.js';
import { createDesignerTools } from '../src/designer/tools.js';
import type { RunnerDeps } from '../src/designer/runner.js';
import { JailError } from '../src/designer/jail.js';
import { APP_VERSION } from '../src/version.js';
import { tempProject } from './app-project-helpers.js';

const CONTRACT = JSON.parse(readFileSync(new URL('./fixtures/skin-contract-ecommerce-shop.json', import.meta.url), 'utf8')) as SkinContract;
const contractOf = async (key: string): Promise<SkinContract | null> => (key === CONTRACT.app ? CONTRACT : null);
/** The least a request leaves for the conversation itself, on the smallest window. */
const CONVERSATION_FLOOR = 2000;

let root: string;
beforeEach(() => {
  root = tempProject('adminium-designer-skin-');
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

async function skinSession(name = 'Harbour'): Promise<DesignerSession> {
  const skin = await startSkin(root, { app: CONTRACT.app, name }, contractOf, { label: 'Mo' });
  return { id: 'ds_000000000000000000000001', kind: 'skin', skin, appKey: CONTRACT.app, title: name, target: 'web', connectionId: 'env:ollama', model: 'm', createdAt: 0, updatedAt: 0, turns: 0, version: null, createdApp: false, tokens: { in: 0, out: 0 } };
}

describe('a skin session is told its own words', () => {
  it('carries the skin preamble, the contract in short and the skin now, and none of the app skills', async () => {
    const session = await skinSession();
    const prompt = createPrompt({ root, version: APP_VERSION, skills: createSkills(), providerOf: async () => 'ollama', skinContractOf: contractOf });
    const tools = createSkinTools({ root, skills: createSkills(), contractOf }, session);
    const { system } = await prompt(session, [{ role: 'user', content: [{ type: 'text', text: 'A calm harbour look, navy and sand.' }] }], { tools });
    expect(system).toContain('making a SKIN');
    expect(system).toContain('- header: props brand{name, logo?(image), tagline?}');
    expect(system).toContain(`skins/${session.skin?.folder ?? ''}/skin.json`);
    expect(system).toContain('- adminium-skin/references/guides/shop-skins--a-skin-is-data.md');
    expect(system).not.toContain('for-an-app');
    // Nothing of the app session's: not its preamble, not its skills.
    expect(system).not.toContain('You build an app on Adminium');
    expect(system).not.toContain('===== adminium-app/SKILL.md');
    expect(tools.map((tool) => tool.name)).toEqual([...SKIN_TOOL_NAMES]);

    // What goes with every request is the system prompt and the tools: on the smallest window they leave room to talk.
    const sent = estimateTokens(system) + toolTokens(tools);
    expect(sent).toBeLessThanOrEqual(ASSISTANT_INPUT_TOKEN_LIMIT.ollama - 2000 - CONVERSATION_FLOOR);
  });

  it('leaves an app session as it was: no skin words, no skin tools', async () => {
    mkdirSync(join(root, 'apps', 'repairs', 'manifest'), { recursive: true });
    writeFileSync(join(root, 'apps', 'repairs', 'manifest', 'app.json'), JSON.stringify({ kind: 'app', key: 'repairs', name: 'Repairs', version: '0.1.0' }));
    const session = { id: 'ds_000000000000000000000002', appKey: 'repairs', target: 'auto', connectionId: 'env:ollama', model: 'm' } as DesignerSession;
    const prompt = createPrompt({ root, version: APP_VERSION, skills: createSkills(), providerOf: async () => 'ollama', skinContractOf: contractOf });
    const { system } = await prompt(session, [{ role: 'user', content: [{ type: 'text', text: 'Track repairs.' }] }]);
    expect(system).not.toContain(SKIN_PREAMBLE.slice(0, 60));
    expect(createSkinTools({ root, skills: createSkills(), contractOf }, session)).toEqual([]);
    const appTools = createDesignerTools({ root, version: APP_VERSION, designer: () => ({ store: { messages: () => [] } }) as never, skills: createSkills(), listAddOns: async () => [], mode: 'live' }, 'repairs');
    expect(appTools.map((tool) => tool.name)).not.toContain('check_skin');
  });

  it('says a contract in a line a slot, with the hosts it must place', () => {
    const words = contractInWords(CONTRACT);
    expect(words.split('\n')[0]).toBe(`${CONTRACT.app}, skin contract ${CONTRACT.contract} (kit ${CONTRACT.kit}).`);
    expect(words).toMatch(/- header: .*must place basket; search or menu; nav or menu/);
    expect(words).toContain('Routes a link may name:');
  });
});

describe('the skin jail', () => {
  it('writes the skin’s data, CSS and texts, and nothing else', async () => {
    const session = await skinSession();
    const folder = session.skin?.folder ?? '';
    const jail = createSkinJail(root, folder);
    jail.write(`skins/${folder}/css/header.css`, '.bar { color: var(--fg); }');
    expect(readFileSync(join(root, 'skins', folder, 'css', 'header.css'), 'utf8')).toContain('var(--fg)');
    for (const [path, why] of [
      [`skins/${folder}/manifest.json`, /made when the skin is packed/],
      [`skins/${folder}/fonts/x.woff2`, /Fonts come in through use_font/],
      [`skins/${folder}/OFL-Inter.txt`, /writes skin.json/],
      [`skins/${folder}/css/../skin.json`, /not a plain path/],
      [`skins/${folder}/.hidden.css`, /starting with "\."/],
      ['skins/other/skin.json', /outside what this skin session may touch/],
      ['apps/repairs/manifest/app.json', /outside what this skin session may touch/],
      [`skins/${folder}/pictures/hero.png`, /writes skin.json/],
    ] as const) {
      expect(() => jail.write(path, '{}'), path).toThrow(why);
    }
    // The server's own font write lands where a face's file points.
    jail.writeBytes('fonts/inter-400.woff2', new Uint8Array([0x77, 0x4f, 0x46, 0x32]));
    expect(existsSync(join(root, 'skins', folder, 'fonts', 'inter-400.woff2'))).toBe(true);
    expect(() => jail.writeBytes('css/x.css', new Uint8Array([1]))).toThrow(JailError);
  });

  it('never follows a link out of the folder', async () => {
    const session = await skinSession();
    const folder = session.skin?.folder ?? '';
    mkdirSync(join(root, 'elsewhere'));
    symlinkSync(join(root, 'elsewhere'), join(root, 'skins', folder, 'css', 'linked'));
    expect(() => createSkinJail(root, folder).write(`skins/${folder}/css/linked/a.css`, '')).toThrow(JailError);
    rmSync(join(root, 'skins', folder, 'css', 'linked'));
    symlinkSync(join(root, 'elsewhere', 'x.css'), join(root, 'skins', folder, 'css', 'x.css'));
    expect(() => createSkinJail(root, folder).write(`skins/${folder}/css/x.css`, '')).toThrow(/link/);
  });
});

describe('starting a skin', () => {
  it('writes a blank that passes the review, in a folder of its own name', async () => {
    const first = await skinSession('Harbour Blue');
    const second = await skinSession('Harbour Blue');
    expect(first.skin).toMatchObject({ folder: 'harbour-blue', app: CONTRACT.app, contract: CONTRACT.contract, address: null, from: { kind: 'blank' } });
    expect(second.skin?.folder).toBe('harbour-blue-2');
    expect(readFileSync(join(root, 'skins', 'harbour-blue', 'AUTHORS.txt'), 'utf8')).toBe('Harbour Blue\nMo\n');
    const events: unknown[] = [];
    const handle = { turn: 1, by: { id: null, label: 'Mo' }, signal: new AbortController().signal, ask: () => Promise.reject(new Error('no')), events: { emit: (_turn: number, body: unknown) => events.push(body) } } as never;
    expect(await skinPipeline(root, first, handle, contractOf)).toEqual({ ok: true, version: null });
    expect(events).toEqual([{ kind: 'check', ok: true, findings: [] }]);
  });

  it('is refused for an app whose served build speaks no contract', async () => {
    await expect(startSkin(root, { app: 'repairs', name: 'X' }, contractOf, { label: 'Mo' })).rejects.toThrow(/takes no skin here/);
    expect(existsSync(join(root, 'skins'))).toBe(false);
  });

  it('names a folder from any name', () => {
    expect(skinFolderFor(root, '  Café — Nuit ')).toBe('cafe-nuit');
    expect(skinFolderFor(root, '2026')).toBe('skin-2026');
    expect(skinFolderFor(root, '!!!')).toBe('skin');
  });
});

describe('a skin session’s turn', () => {
  it('ends with the kit’s review, and none of the app session’s checks, advice, sights or cards', async () => {
    const calls: string[] = [];
    const deps = {
      pipeline: async () => {
        calls.push('app pipeline');
        return { ok: true, version: null };
      },
      problems: () => ['app problem'],
      advice: () => ['app advice'],
      design: () => ['app design'],
      sight: async () => ({ text: 'app sight' }),
      opening: async () => {
        calls.push('app opening');
      },
      closing: () => ['app closing'],
      afterApplied: () => [{ kind: 'pictures-note', note: 'still-empty', count: 1 }],
      beforeLaterTurn: async () => {
        calls.push('app before');
      },
      operatorScope: async () => null,
    } as unknown as RunnerDeps;
    const aware = skinAware(deps, { pipeline: async () => ({ ok: false, version: null }) });
    const skin = await skinSession();
    const app = { appKey: 'repairs' } as DesignerSession;
    expect(await aware.pipeline(skin, {} as never)).toEqual({ ok: false, version: null });
    expect([aware.problems?.(skin), aware.advice?.(skin), await aware.design?.(skin), aware.closing?.(skin), aware.afterApplied?.(skin, { turn: 1, tools: new Set() })]).toEqual([[], [], [], [], []]);
    expect(await aware.sight?.(skin, { since: 0, signal: new AbortController().signal, again: false })).toBeNull();
    await aware.opening?.(skin, {} as never);
    await aware.beforeLaterTurn?.(skin);
    expect(calls).toEqual([]);
    // An app session goes on to the app's own.
    await aware.pipeline(app, {} as never);
    expect(aware.problems?.(app)).toEqual(['app problem']);
    expect(calls).toEqual(['app pipeline']);
  });
});

describe('starting from a skin on this server (S2)', () => {
  /** Two skins of the shop installed here: someone's, and the shop's own. */
  function sources() {
    const skinJson = (name: string) => JSON.stringify({ ...JSON.parse(readFileSync(join(root, 'skins', 'seed', 'skin.json'), 'utf8')), name });
    const manifest = (key: string, name: string, publisher: { id: string; name: string }) => ({
      kind: 'add-on',
      key,
      name,
      version: '1.2.0',
      publisher,
      addOn: { skin: { of: { app: CONTRACT.app, contract: CONTRACT.contract }, data: 'skin.json', assets: ['css/header.css', 'AUTHORS.txt'] } },
    });
    const docs = {
      'skin-ecommerce-shop-tide': manifest('skin-ecommerce-shop-tide', 'Tide', { id: 'adminium', name: 'Ana Ruiz' }),
      'local-dune-skin': manifest('local-dune-skin', 'Dune', { id: 'local', name: 'Our shop' }),
    } as Record<string, ReturnType<typeof manifest>>;
    const files: Record<string, string> = { 'skin.json': '', 'css/header.css': '.bar { color: var(--fg); }', 'AUTHORS.txt': 'Tide\nAna Ruiz\n' };
    return createSkinSources({
      addOns: async () => [
        ...Object.values(docs).map((document) => ({ row: { key: document.key, version: document.version, status: 'installed' }, document })),
        { row: { key: 'invoices', version: '1.0.0', status: 'installed' }, document: { kind: 'add-on', key: 'invoices', addOn: {} } },
      ],
      readFile: async (key, _version, path) => {
        if (path === 'manifest.json') return Buffer.from(JSON.stringify(docs[key]));
        if (path === 'skin.json') return Buffer.from(skinJson(docs[key]?.name ?? ''));
        return Buffer.from(files[path] ?? '');
      },
    });
  }

  beforeEach(async () => {
    await startSkin(root, { app: CONTRACT.app, name: 'Seed' }, contractOf, { label: 'Mo' });
  });

  it('lists the skins installed for the app, the shop’s own marked', async () => {
    expect(await sources().installed(CONTRACT.app)).toEqual([
      { key: 'local-dune-skin', version: '1.2.0', name: 'Dune', author: 'Our shop', own: true, contract: CONTRACT.contract },
      { key: 'skin-ecommerce-shop-tide', version: '1.2.0', name: 'Tide', author: 'Ana Ruiz', own: false, contract: CONTRACT.contract },
    ]);
    expect(await sources().installed('hotel')).toEqual([]);
  });

  it('copies someone’s skin without its manifest, saying whose it was', async () => {
    const skin = await startSkin(root, { app: CONTRACT.app, name: 'Tide Night', from: { kind: 'installed', key: 'skin-ecommerce-shop-tide', version: '1.2.0' } }, contractOf, { label: 'Mo' }, sources());
    expect(skin).toMatchObject({ folder: 'tide-night', from: { kind: 'installed', key: 'skin-ecommerce-shop-tide', version: '1.2.0' } });
    const dir = join(root, 'skins', 'tide-night');
    expect(JSON.parse(readFileSync(join(dir, 'skin.json'), 'utf8'))).toMatchObject({ name: 'Tide Night' });
    expect(readFileSync(join(dir, 'css', 'header.css'), 'utf8')).toContain('var(--fg)');
    expect(readFileSync(join(dir, 'AUTHORS.txt'), 'utf8')).toBe('Tide Night\nMo\nBased on "Tide" by Ana Ruiz (skin-ecommerce-shop-tide 1.2.0).\n');
    expect(existsSync(join(dir, 'manifest.json'))).toBe(false);
    expect(existsSync(join(dir, 'SOURCES.txt'))).toBe(true);
  });

  it('opens a new version of the shop’s own skin with its manifest, and only of its own', async () => {
    await startSkin(root, { app: CONTRACT.app, name: 'Dune', from: { kind: 'own', key: 'local-dune-skin', version: '1.2.0' } }, contractOf, { label: 'Mo' }, sources());
    expect(JSON.parse(readFileSync(join(root, 'skins', 'dune', 'manifest.json'), 'utf8'))).toMatchObject({ key: 'local-dune-skin', version: '1.2.0' });
    await expect(startSkin(root, { app: CONTRACT.app, name: 'Mine', from: { kind: 'own', key: 'skin-ecommerce-shop-tide', version: '1.2.0' } }, contractOf, { label: 'Mo' }, sources())).rejects.toThrow(/not this shop's own/);
    await expect(startSkin(root, { app: CONTRACT.app, name: 'Gone', from: { kind: 'installed', key: 'skin-x', version: '9.9.9' } }, contractOf, { label: 'Mo' }, sources())).rejects.toThrow(/No skin skin-x 9.9.9/);
  });
});
