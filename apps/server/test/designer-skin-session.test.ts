// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The Designer's skin sessions: a session of its own kind, with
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
import type { BuiltInLookFrom, DesignerSession } from '../src/designer/session-store.js';
import { createSkills } from '../src/designer/skills.js';
import { createSkinJail } from '../src/designer/skin/jail.js';
import { contractInWords, SKIN_PREAMBLE } from '../src/designer/skin/prompt.js';
import { NEUTRAL_AUTHOR, packSkin, skinAuthor, skinAware, skinFolderFor, skinPipeline, skinState, startSkin } from '../src/designer/skin/session.js';
import { createSkinSources } from '../src/designer/skin/sources.js';
import { copyingLook, lookOf, writeLookCopy } from '../src/designer/skin/copy-look.js';
import { ValidationFailedError } from '../src/errors.js';
import { keepOrigin, offerSkinTool, readOrigins, skinAppOf, skinsThatFit } from '../src/designer/skin/offer.js';
import { answerFor, type DesignerCard } from '../src/designer/cards.js';
import { createSkinTools, SKIN_TOOL_NAMES } from '../src/designer/skin/tools.js';
import { oflFileName, upstreamFile } from '../src/designer/skin/fonts.js';
import { createRenderedReports, filesMark } from '../src/designer/skin/rendered.js';
import { stagedFiles } from '../src/designer/skin/staged.js';
import { patchSkinTokens, skinPairs } from '../src/designer/skin/edit.js';
import { createDesignerTools } from '../src/designer/tools.js';
import type { RunnerDeps } from '../src/designer/runner.js';
import { JailError } from '../src/designer/jail.js';
import { APP_VERSION } from '../src/version.js';
import { tempProject } from './app-project-helpers.js';
import { packStagedTree } from '../src/add-ons/pack.js';
import { fakeWoff2, OFL_TEXT } from '../../../packages/skin-kit/test/fixtures/woff2.js';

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
  const skin = await startSkin(root, { app: CONTRACT.app, name }, contractOf, { name: 'Mo' });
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
    expect(tools.map((tool) => tool.name)).toEqual(SKIN_TOOL_NAMES.filter((name) => name !== 'offer_skin'));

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

    // The browser's half counts once the preview read the files as the turn left them; an older report does not.
    const rendered = createRenderedReports();
    const finding = { level: 'must-fix' as const, code: 'words-hidden', where: 'header', words: 'The brand name is 0 px high.' };
    rendered.put(first.id, { at: 1, mark: 'old', path: '/', rules: false, theme: 'light', lang: 'en', findings: [finding] });
    expect(await skinPipeline(root, first, handle, contractOf, { rendered, waitMs: 0 })).toEqual({ ok: true, version: null });
    rendered.put(first.id, { at: 2, mark: filesMark(stagedFiles(root, 'harbour-blue').files), path: '/', rules: false, theme: 'light', lang: 'en', findings: [finding] });
    const seen = await skinPipeline(root, first, handle, contractOf, { rendered, waitMs: 0 });
    expect(seen.ok).toBe(false);
    expect(seen.warnings?.[0]).toContain('must-fix [words-hidden] the preview, / › header: The brand name is 0 px high.');
    expect(events.at(-1)).toEqual({ kind: 'check', ok: false, findings: [{ file: 'preview /', path: 'header', message: 'words-hidden: The brand name is 0 px high.', level: 'error' }] });
  });

  it('names the person by their display name in AUTHORS.txt, never by their e-mail', async () => {
    await startSkin(root, { app: CONTRACT.app, name: 'Quay' }, contractOf, { id: 'u1', label: 'owner@adminium.localhost' } as never);
    expect(readFileSync(join(root, 'skins', 'quay', 'AUTHORS.txt'), 'utf8')).toBe(`Quay\n${NEUTRAL_AUTHOR}\n`);
    expect(skinAuthor({ name: '  Ana   Ruiz ' })).toBe('Ana Ruiz');
    expect(skinAuthor({ name: 'ana@example.com' })).toBe(NEUTRAL_AUTHOR);
    expect(skinAuthor({ name: '' })).toBe(NEUTRAL_AUTHOR);
    expect(skinAuthor({})).toBe(NEUTRAL_AUTHOR);
  });

  it('is refused for an app whose served build speaks no contract', async () => {
    await expect(startSkin(root, { app: 'repairs', name: 'X' }, contractOf, { name: 'Mo' })).rejects.toThrow(/takes no skin here/);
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

describe('starting from a skin on this server', () => {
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
    await startSkin(root, { app: CONTRACT.app, name: 'Seed' }, contractOf, { name: 'Mo' });
  });

  it('lists the skins installed for the app, the shop’s own marked', async () => {
    expect(await sources().installed(CONTRACT.app)).toEqual([
      { key: 'local-dune-skin', version: '1.2.0', name: 'Dune', author: 'Our shop', own: true, contract: CONTRACT.contract },
      { key: 'skin-ecommerce-shop-tide', version: '1.2.0', name: 'Tide', author: 'Ana Ruiz', own: false, contract: CONTRACT.contract },
    ]);
    expect(await sources().installed('hotel')).toEqual([]);
  });

  it('copies someone’s skin without its manifest, saying whose it was', async () => {
    const skin = await startSkin(root, { app: CONTRACT.app, name: 'Tide Night', from: { kind: 'installed', key: 'skin-ecommerce-shop-tide', version: '1.2.0' } }, contractOf, { name: 'Mo' }, sources());
    expect(skin).toMatchObject({ folder: 'tide-night', from: { kind: 'installed', key: 'skin-ecommerce-shop-tide', version: '1.2.0' } });
    const dir = join(root, 'skins', 'tide-night');
    expect(JSON.parse(readFileSync(join(dir, 'skin.json'), 'utf8'))).toMatchObject({ name: 'Tide Night' });
    expect(readFileSync(join(dir, 'css', 'header.css'), 'utf8')).toContain('var(--fg)');
    expect(readFileSync(join(dir, 'AUTHORS.txt'), 'utf8')).toBe('Tide Night\nMo\nBased on "Tide" by Ana Ruiz (skin-ecommerce-shop-tide 1.2.0).\n');
    expect(existsSync(join(dir, 'manifest.json'))).toBe(false);
    expect(existsSync(join(dir, 'SOURCES.txt'))).toBe(true);
  });

  it('opens a new version of the shop’s own skin with its manifest, and only of its own', async () => {
    await startSkin(root, { app: CONTRACT.app, name: 'Dune', from: { kind: 'own', key: 'local-dune-skin', version: '1.2.0' } }, contractOf, { name: 'Mo' }, sources());
    expect(JSON.parse(readFileSync(join(root, 'skins', 'dune', 'manifest.json'), 'utf8'))).toMatchObject({ key: 'local-dune-skin', version: '1.2.0' });
    await expect(startSkin(root, { app: CONTRACT.app, name: 'Mine', from: { kind: 'own', key: 'skin-ecommerce-shop-tide', version: '1.2.0' } }, contractOf, { name: 'Mo' }, sources())).rejects.toThrow(/not this shop's own/);
    await expect(startSkin(root, { app: CONTRACT.app, name: 'Gone', from: { kind: 'installed', key: 'skin-x', version: '9.9.9' } }, contractOf, { name: 'Mo' }, sources())).rejects.toThrow(/No skin skin-x 9.9.9/);
  });
});

describe('the skin tools', () => {
  const run = async (session: DesignerSession, name: string, input: Record<string, unknown>, extra: Partial<Parameters<typeof createSkinTools>[0]> = {}) => {
    const tool = createSkinTools({ root, skills: createSkills(), contractOf, ...extra }, session).find((one) => one.name === name);
    if (tool === undefined) throw new Error(name);
    return tool.run(input, { session, turn: 1, signal: new AbortController().signal, ask: () => Promise.reject(new Error('no')), handle: {} as never });
  };
  const doc = (session: DesignerSession) => JSON.parse(readFileSync(join(root, 'skins', session.skin?.folder ?? '', 'skin.json'), 'utf8')) as Record<string, any>;

  it('changes tokens, refusing a malformed one and saying which pairs miss their contrast', async () => {
    const session = await skinSession();
    expect((await run(session, 'set_skin_tokens', { light: { '--accent': 'navy' } })).content).toMatch(/Nothing was changed:\n- light --accent: must be a colour written #rrggbb/);
    expect((await run(session, 'set_skin_tokens', { light: { '--made-up': '#000000' } })).isError).toBe(true);
    const low = await run(session, 'set_skin_tokens', { light: { '--accent': '#f0f0f0' } });
    expect(low.isError).toBeUndefined();
    expect(low.content).toMatch(/must be fixed:\n- skin.json › tokens › light: .*--accent/);
    expect(doc(session).tokens.light['--accent']).toBe('#f0f0f0');
    expect((await run(session, 'set_skin_tokens', { light: { '--accent': '#1d3557' }, dark: { '--accent': '#a8c5e6' } })).content).toBe('Changed. Every pair reads.');
  });

  it('draws a slot only when it draws, styles it, and gives it back to the app', async () => {
    const session = await skinSession();
    expect((await run(session, 'write_slot', { slot: 'nowhere', block: { t: 'stack' } })).content).toMatch(/not a slot of ecommerce-shop/);
    const hostless = await run(session, 'write_slot', { slot: 'header', block: { t: 'row', cls: 'bar', c: [{ t: 'heading', level: 1, text: '{brand.name}' }] } });
    expect(hostless.content).toMatch(/header was not written: it would not draw\.\n- skin.json › header: needs the host "basket"/);
    expect(doc(session).slots).toEqual({});
    const header = { t: 'row', cls: 'bar', c: [{ t: 'heading', level: 1, text: '{brand.name}' }, { t: 'host', name: 'basket' }, { t: 'host', name: 'menu' }] };
    expect((await run(session, 'write_slot', { slot: 'header', block: header })).content).toMatch(/header is drawn\. Style it/);
    expect((await run(session, 'write_slot_css', { slot: 'footer', css: '.a{}' })).content).toMatch(/footer is not drawn/);
    expect((await run(session, 'write_slot_css', { slot: 'header', css: '.bar { color: #ff0000; background: url(x.png) }' })).content).toMatch(/no url\(\) .*no a literal colour/);
    await run(session, 'write_slot_css', { slot: 'header', css: '.bar { display: flex; color: var(--fg); background: color-mix(in srgb, var(--accent) 12%, var(--bg)); }' });
    expect(doc(session).styles).toEqual({ header: 'css/header.css' });
    expect(readFileSync(join(root, 'skins', session.skin?.folder ?? '', 'css', 'header.css'), 'utf8')).toContain('color-mix');
    expect((await run(session, 'check_skin', {})).content).toMatch(/^Passes\./);
    await run(session, 'write_slot', { slot: 'header', block: null });
    expect([doc(session).slots, doc(session).styles]).toEqual([{}, {}]);
  });

  it('adds the browser’s look check when the preview has read the skin as it is now', async () => {
    const session = await skinSession();
    const rendered = createRenderedReports();
    expect((await run(session, 'check_skin', {}, { rendered })).content).toMatch(/^Passes\.[\s\S]*look check in the browser has not run/);
    const mark = filesMark(stagedFiles(root, session.skin?.folder ?? '').files);
    const finding = { level: 'must-fix' as const, code: 'words-hidden', where: 'header', words: 'The brand name is 0 px high.' };
    rendered.put(session.id, { at: 1, mark: 'old', path: '/', rules: false, theme: 'light', lang: 'en', findings: [finding] });
    expect((await run(session, 'check_skin', {}, { rendered, renderedWaitMs: 0 })).content).toMatch(/^Passes\.[\s\S]*of an earlier version \(\/\)/);
    rendered.put(session.id, { at: 2, mark, path: '/basket', rules: true, theme: 'dark', lang: 'de', findings: [finding] });
    const checked = await run(session, 'check_skin', {}, { rendered });
    expect(checked.content).toMatch(/^1 must be fixed\./);
    expect(checked.content).toContain('on /basket (dark, de, a rules screen):\n- must-fix [words-hidden] header: The brand name is 0 px high.');
    rendered.put(session.id, { at: 3, mark, path: '/', rules: false, theme: 'light', lang: '', findings: [] });
    expect((await run(session, 'check_skin', {}, { rendered })).content).toContain('The look check in the browser found nothing on / (light).');
  });

  it('waits a moment for the preview to read the skin as it is now, and says the files and the look as one account', async () => {
    const session = await skinSession();
    const rendered = createRenderedReports();
    const folder = session.skin?.folder ?? '';
    const header = { t: 'row', cls: 'bar wide', c: [{ t: 'heading', level: 1, text: '{brand.name}' }, { t: 'host', name: 'basket' }, { t: 'host', name: 'menu' }] };
    rendered.put(session.id, { at: 1, mark: filesMark(stagedFiles(root, folder).files), path: '/', rules: false, theme: 'light', lang: 'en', findings: [] });
    await run(session, 'write_slot', { slot: 'header', block: header });
    await run(session, 'write_slot_css', { slot: 'header', css: '.bar { display: flex; color: var(--fg); }' });
    // The page restages the draft and the frame reports a moment after the step: check_skin waits for it.
    const mark = filesMark(stagedFiles(root, folder).files);
    setTimeout(() => rendered.put(session.id, { at: 2, mark, path: '/basket', rules: true, theme: 'light', lang: 'en', findings: [] }), 30);
    const checked = await run(session, 'check_skin', {}, { rendered, renderedWaitMs: 5000 });
    expect(checked.content).toMatch(/^Passes\.\nThe files, read here on the server[^\n]*:\n[\s\S]*\nThe look, read in the person's preview[^\n]*:\nThe look check in the browser found nothing on \/basket \(light, en, a rules screen\)\./);
    // The kit's own note that no browser read the CSS is not said beside the preview's look check.
    expect(checked.content).not.toContain('css-unchecked');
    // Without a preview it is the kit's account alone, and nothing is waited for.
    expect((await run(session, 'check_skin', {})).content).toContain('css-unchecked');
    // With no preview open the CSS is read in a browser installed here; with a preview, never (the preview reads it).
    let asked = 0;
    const cssBrowsers = () => {
      asked += 1;
      return Promise.resolve([]);
    };
    await run(session, 'check_skin', {}, { cssBrowsers });
    expect(asked).toBe(1);
    await run(session, 'check_skin', {}, { cssBrowsers, rendered, renderedWaitMs: 10 });
    expect(asked).toBe(1);
  });

  it('sets words per language, never empty, and says what a language lacks', async () => {
    const session = await skinSession();
    expect((await run(session, 'set_skin_words', { language: 'en', words: { tagline: '' } })).isError).toBe(true);
    await run(session, 'set_skin_words', { language: 'en', words: { tagline: 'Made by the sea', more: 'More' } });
    expect((await run(session, 'set_skin_words', { language: 'de', words: { tagline: 'Am Meer gemacht' } })).content).toBe('Set 1 words in de. Still missing: de (more).');
    expect(doc(session).words).toEqual({ en: { tagline: 'Made by the sea', more: 'More' }, de: { tagline: 'Am Meer gemacht' } });
  });

  it('brings an OFL font with its licence and source lines, and refuses one the app owns', async () => {
    const session = await skinSession();
    const pkg = join(root, 'font-pkg');
    mkdirSync(join(pkg, 'package', 'files'), { recursive: true });
    writeFileSync(join(pkg, 'package', 'LICENSE'), OFL_TEXT);
    writeFileSync(join(pkg, 'package', 'files', 'lora-latin-400-normal.woff2'), fakeWoff2({ family: 'Lora' }));
    writeFileSync(join(pkg, 'package', 'files', 'lora-latin-700-normal.woff2'), fakeWoff2({ family: 'Lora' }));
    const tarball = Buffer.from((await packStagedTree(pkg)).tarball);
    const upstreamTarball = tarball;
    const asked: string[] = [];
    const fetchFont = async (url: string) => {
      asked.push(url);
      return { body: url.endsWith('/latest') ? Buffer.from(JSON.stringify({ version: '5.3.1', license: 'OFL-1.1', dist: { tarball: 'https://registry.npmjs.org/@fontsource/lora/-/lora-5.3.1.tgz' } })) : tarball };
    };
    expect((await run(session, 'use_font', { family: 'Lora', weights: [400] })).content).toMatch(/fetches nothing from outside/);
    const done = await run(session, 'use_font', { family: 'Lora', weights: [400, 700], use: ['heading', 'display'] }, { fetchFont });
    expect(done.content).toMatch(/^Brought Lora \(400, 700\) from @fontsource\/lora@5.3.1, with its OFL text\. It is now --font-heading, --font-display\./);
    const dir = join(root, 'skins', session.skin?.folder ?? '');
    expect(readFileSync(join(dir, 'fonts', 'OFL-Lora.txt'), 'utf8')).toBe(OFL_TEXT);
    expect(readFileSync(join(dir, 'SOURCES.txt'), 'utf8')).toContain('fonts/lora-700.woff2 https://registry.npmjs.org/@fontsource/lora/-/lora-5.3.1.tgz#package/files/lora-latin-700-normal.woff2');
    // The catalog's comparison reads that file out of the tarball.
    const fetched = await upstreamFile('https://registry.npmjs.org/@fontsource/lora/-/lora-5.3.1.tgz#package/files/lora-latin-700-normal.woff2', async () => new Uint8Array(upstreamTarball));
    expect(Buffer.from(fetched).equals(Buffer.from(fakeWoff2({ family: 'Lora' })))).toBe(true);
    expect(doc(session).faces).toEqual([{ family: 'Lora', file: 'fonts/lora-400.woff2', weight: '400' }, { family: 'Lora', file: 'fonts/lora-700.woff2', weight: '700' }]);
    expect(doc(session).tokens.light['--font-heading']).toBe('"Lora", serif');
    expect(asked[0]).toBe('https://registry.npmjs.org/@fontsource%2Flora/latest');
    const owned = CONTRACT.reservedFaces[0] ?? '';
    expect((await run(session, 'use_font', { family: owned, weights: [400] }, { fetchFont })).content).toMatch(/a face the app owns/);
    expect((await run(session, 'check_skin', {})).content).not.toMatch(/font-not-ofl|font-ofl-text/);
  });

  /** A Fontsource package of one family, as `use_font` fetches it: each Latin file's name table as given. */
  async function fontsource(slug: string, files: Record<string, Uint8Array>) {
    const pkg = join(root, `pkg-${slug}`);
    mkdirSync(join(pkg, 'package', 'files'), { recursive: true });
    writeFileSync(join(pkg, 'package', 'LICENSE'), OFL_TEXT);
    for (const [name, bytes] of Object.entries(files)) writeFileSync(join(pkg, 'package', 'files', name), bytes);
    const tarball = Buffer.from((await packStagedTree(pkg)).tarball);
    return async (url: string) => ({ body: url.endsWith('/latest') ? Buffer.from(JSON.stringify({ version: '5.3.1', license: 'OFL-1.1', dist: { tarball: `https://registry.npmjs.org/@fontsource/${slug}/-/${slug}-5.3.1.tgz` } })) : tarball });
  }

  it('takes a static cut that names itself by its weight, and refuses a file of another family', async () => {
    const session = await skinSession();
    const archivo = await fontsource('archivo', { 'archivo-latin-400-normal.woff2': fakeWoff2({ family: 'Archivo SemiBold' }), 'archivo-latin-700-normal.woff2': fakeWoff2({ family: 'Archivo Bold Italic' }) });
    const done = await run(session, 'use_font', { family: 'Archivo', weights: [400, 700], use: ['text'] }, { fetchFont: archivo });
    expect(done.content).toMatch(/^Brought Archivo \(400, 700\)/);
    expect((await run(session, 'check_skin', {})).content).not.toContain('font-family');
    const typographic = await fontsource('archivo', { 'archivo-latin-400-normal.woff2': fakeWoff2({ family: 'Archivo SemiBold', typographic: 'Archivo' }) });
    expect((await run(session, 'use_font', { family: 'Archivo', weights: [400] }, { fetchFont: typographic })).isError).toBeUndefined();
    const other = await fontsource('archivo', { 'archivo-latin-400-normal.woff2': fakeWoff2({ family: 'Lora' }) });
    expect((await run(session, 'use_font', { family: 'Archivo', weights: [400] }, { fetchFont: other })).content).toBe('The file for "Archivo" names itself "Lora": not taken.');
  });

  it('names an OFL text as the shops’ skins do, and takes out what a replaced font leaves behind', async () => {
    const session = await skinSession();
    const folder = session.skin?.folder ?? '';
    const dir = join(root, 'skins', folder);
    expect(oflFileName('DM Serif Display')).toBe('OFL-DMSerifDisplay.txt');
    // A copy of Fernlight: its own files, and an OFL text an older Designer spelled another way.
    mkdirSync(join(dir, 'fonts'), { recursive: true });
    writeFileSync(join(dir, 'fonts', 'archivo.woff2'), fakeWoff2({ family: 'Archivo' }));
    writeFileSync(join(dir, 'fonts', 'OFL-Archivo.txt'), OFL_TEXT);
    writeFileSync(join(dir, 'fonts', 'dm-serif-display.woff2'), fakeWoff2({ family: 'DM Serif Display' }));
    writeFileSync(join(dir, 'fonts', 'OFL-DMSerifDisplay.txt'), OFL_TEXT);
    writeFileSync(join(dir, 'fonts', 'OFL-DM-Serif-Display.txt'), OFL_TEXT);
    writeFileSync(join(dir, 'SOURCES.txt'), '# header\nfonts/archivo.woff2 https://example.org/archivo.woff2\n');
    const skin = doc(session);
    writeFileSync(
      join(dir, 'skin.json'),
      JSON.stringify({
        ...skin,
        faces: [{ family: 'Archivo', file: 'fonts/archivo.woff2', weight: '100 900' }, { family: 'DM Serif Display', file: 'fonts/dm-serif-display.woff2', weight: '400' }],
        tokens: { ...skin.tokens, light: { ...skin.tokens.light, '--font-text': '"Archivo", sans-serif', '--font-display': '"DM Serif Display", serif', '--font-heading': '"DM Serif Display", serif' } },
      }),
    );

    // DM Serif Display again: its old file and the other spelling of its OFL text go.
    const dm = await fontsource('dm-serif-display', { 'dm-serif-display-latin-400-normal.woff2': fakeWoff2({ family: 'DM Serif Display' }) });
    const again = await run(session, 'use_font', { family: 'DM Serif Display', weights: [400], use: ['display', 'heading'] }, { fetchFont: dm });
    expect(again.content).toContain('Took out what no face uses now: fonts/dm-serif-display.woff2, fonts/OFL-DM-Serif-Display.txt.');
    expect(existsSync(join(dir, 'fonts', 'OFL-DMSerifDisplay.txt'))).toBe(true);
    expect(existsSync(join(dir, 'fonts', 'dm-serif-display-400.woff2'))).toBe(true);

    // Work Sans takes the text face from Archivo: Archivo's face, file, OFL text and source line go with it.
    const workSans = await fontsource('work-sans', { 'work-sans-latin-400-normal.woff2': fakeWoff2({ family: 'Work Sans' }) });
    const replaced = await run(session, 'use_font', { family: 'Work Sans', weights: [400], use: ['text'] }, { fetchFont: workSans });
    expect(replaced.content).toContain('Took out what no face uses now: fonts/archivo.woff2, fonts/OFL-Archivo.txt.');
    expect(doc(session).faces.map((face: { family: string }) => face.family)).toEqual(['DM Serif Display', 'Work Sans']);
    expect(readFileSync(join(dir, 'SOURCES.txt'), 'utf8')).not.toContain('archivo');
    expect((await run(session, 'check_skin', {})).content).not.toMatch(/font-|must be fixed/);
  });

  it('deletes a font file or OFL text no face uses, and refuses one a face still names', async () => {
    const session = await skinSession();
    const folder = session.skin?.folder ?? '';
    const dir = join(root, 'skins', folder);
    const lora = await fontsource('lora', { 'lora-latin-400-normal.woff2': fakeWoff2({ family: 'Lora' }) });
    await run(session, 'use_font', { family: 'Lora', weights: [400], use: ['heading'] }, { fetchFont: lora });
    writeFileSync(join(dir, 'fonts', 'old-face.woff2'), fakeWoff2({ family: 'Old Face' }));
    writeFileSync(join(dir, 'fonts', 'OFL-OldFace.txt'), OFL_TEXT);
    expect((await run(session, 'delete_file', { path: `skins/${folder}/fonts/lora-400.woff2` })).content).toMatch(/is the file of Lora in skin.json's faces/);
    expect((await run(session, 'delete_file', { path: `skins/${folder}/fonts/OFL-Lora.txt` })).content).toMatch(/is the OFL text of Lora, which a face still uses/);
    writeFileSync(join(dir, 'SOURCES.txt'), `${readFileSync(join(dir, 'SOURCES.txt'), 'utf8')}fonts/old-face.woff2 https://example.org/old-face.woff2\n`);
    expect((await run(session, 'delete_file', { path: `skins/${folder}/fonts/old-face.woff2` })).content).toBe(`Deleted skins/${folder}/fonts/old-face.woff2, and its SOURCES.txt line.`);
    expect(readFileSync(join(dir, 'SOURCES.txt'), 'utf8')).not.toContain('old-face');
    expect(readFileSync(join(dir, 'SOURCES.txt'), 'utf8')).toContain('fonts/lora-400.woff2 ');
    expect((await run(session, 'delete_file', { path: `skins/${folder}/fonts/OFL-OldFace.txt` })).isError).toBeUndefined();
    expect([existsSync(join(dir, 'fonts', 'old-face.woff2')), existsSync(join(dir, 'fonts', 'OFL-OldFace.txt'))]).toEqual([false, false]);
    expect((await run(session, 'delete_file', { path: `skins/${folder}/skin.json` })).isError).toBe(true);
    expect((await run(session, 'delete_file', { path: `skins/${folder}/fonts/../skin.json` })).isError).toBe(true);
    expect((await run(session, 'delete_file', { path: 'skins/other/fonts/x.woff2' })).content).toMatch(/outside what this skin session may touch/);
    expect(existsSync(join(dir, 'skin.json'))).toBe(true);
  });
});

describe('a skin’s state and its package', () => {
  it('hands the page every file but the manifest, and the review', async () => {
    const session = await skinSession();
    writeFileSync(join(root, 'skins', 'harbour', 'manifest.json'), '{}');
    const state = await skinState(root, session, contractOf);
    expect(Object.keys(state.files).sort()).toEqual(['AUTHORS.txt', 'SOURCES.txt', 'skin.json']);
    expect(JSON.parse(Buffer.from(state.files['skin.json'] ?? '', 'base64').toString('utf8'))).toMatchObject({ name: 'Harbour' });
    expect(state.slots).toEqual(Object.keys(CONTRACT.slots));
    expect(state.review?.verdict).toBe('pass');
    // Whether the shop's pages can read their data in the preview: said where the server can tell.
    expect(state.publicApi).toBeNull();
    expect((await skinState(root, session, contractOf, { publicApi: async () => 'off' })).publicApi).toBe('off');
    expect((await skinState(root, session, contractOf, { publicApi: () => Promise.reject(new Error('down')) })).publicApi).toBeNull();
    expect((await skinState(root, { ...session, skin: { ...(session.skin as NonNullable<DesignerSession['skin']>), app: 'gone' } }, contractOf)).review).toBeNull();
  });

  it('measures the skin’s colour pairs, each that misses with the value that would make it read', async () => {
    const session = await skinSession();
    const folder = join(root, 'skins', 'harbour');
    const ok = await skinState(root, session, contractOf);
    expect(ok.pairs.length).toBeGreaterThan(0);
    expect(ok.pairs.every((pair) => pair.ratio >= pair.need && pair.fix === null)).toBe(true);
    expect(ok.mark).toBe(filesMark(ok.files));
    const written: string[] = [];
    const write = (content: string) => { written.push(content); writeFileSync(join(folder, 'skin.json'), content); };
    expect(patchSkinTokens(root, 'harbour', CONTRACT, { light: { '--accent': 'navy' }, dark: {} }, write)).toEqual({ refused: [expect.stringMatching(/light --accent: must be a colour/)] });
    expect(patchSkinTokens(root, 'harbour', CONTRACT, { light: {}, dark: {} }, write)).toEqual({ refused: [] });
    expect(written).toEqual([]);
    const low = patchSkinTokens(root, 'harbour', CONTRACT, { light: { '--accent': '#f0f0f0' }, dark: {} }, write);
    expect(low).toMatchObject({ changed: 1 });
    expect('left' in low && low.left.some((problem) => problem.message.includes('--accent'))).toBe(true);
    const missing = (await skinState(root, session, contractOf)).pairs.filter((pair) => pair.ratio < pair.need);
    expect(missing.length).toBeGreaterThan(0);
    const fixable = missing.find((pair) => pair.theme === 'light' && pair.fix?.token === '--accent');
    expect(fixable?.fix?.value).toMatch(/^#[0-9a-f]{6}$/);
    const fixed = patchSkinTokens(root, 'harbour', CONTRACT, { light: { '--accent': fixable?.fix?.value }, dark: {} }, write);
    expect(skinPairs(JSON.parse(readFileSync(join(folder, 'skin.json'), 'utf8')), CONTRACT).filter((pair) => pair.theme === 'light' && pair.fg === fixable?.fg && pair.on === fixable?.on)[0]?.ratio).toBeGreaterThanOrEqual(fixable?.need ?? 99);
    expect(fixed).toMatchObject({ changed: 1 });
  });

  it('packs the shop’s own package with a local key, moving the version on when that one is here', async () => {
    const session = await skinSession();
    const installed: { key: string; version: string }[] = [];
    const sources = { installed: async () => installed.map((one) => ({ ...one, name: 'Harbour', author: 'Mo', own: true, contract: CONTRACT.contract })), read: async () => null };
    const first = await packSkin(root, session, 'private', contractOf, sources);
    expect([first.key, first.version, first.fileName]).toEqual(['local-harbour-skin', '1.0.0', 'local-harbour-skin-1.0.0.tgz']);
    expect(first.integrity).toMatch(/^sha512-/);
    expect(JSON.parse(readFileSync(join(root, 'skins', 'harbour', 'manifest.json'), 'utf8'))).toMatchObject({ key: 'local-harbour-skin', version: '1.0.0', publisher: { id: 'local', name: 'Mo' } });
    installed.push({ key: 'local-harbour-skin', version: '1.0.0' });
    // The state says it before the pack does: "Version 1.0.0 is live… save this as 1.0.1?"
    expect((await skinState(root, session, contractOf, { sources })).local).toEqual({ key: 'local-harbour-skin', version: '1.0.0', next: '1.0.1' });
    expect((await packSkin(root, session, 'private', contractOf, sources)).version).toBe('1.0.1');
  });

  it('refuses a catalog package while the catalog’s check finds something to fix', async () => {
    const session = await skinSession();
    mkdirSync(join(root, 'skins', 'harbour', 'pictures'));
    writeFileSync(join(root, 'skins', 'harbour', 'pictures', 'hero.png'), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]));
    await expect(packSkin(root, session, 'catalog', contractOf, undefined)).rejects.toThrow(/must be fixed first/);
  });
});

describe('skins offered before a new look is made', () => {
  const installed = [
    { key: 'local-dune-skin', version: '1.2.0', name: 'Dune', author: 'Our shop', own: true, contract: CONTRACT.contract },
    { key: 'skin-old', version: '1.0.0', name: 'Old', author: 'Ana', own: false, contract: '9.0' },
  ];
  const entry = (key: string, contract: string, app = CONTRACT.app) => ({
    key, name: { en: key.slice(5) }, tagline: { en: 'Calm and clear' }, app: { key: app, contract }, author: { name: 'Mira' }, license: 'MIT', fonts: [], languages: ['en'], shots: [], page: '',
    version: '1.0.0', integrity: 'sha512-x', minAdminiumVersion: '0.3.93', size: 1,
  });
  const deps = {
    sources: { installed: async (app: string) => (app === CONTRACT.app ? installed : []), read: async () => null },
    catalog: async () => ({ fetchedAt: 1, skins: [entry('skin-ecommerce-shop-tide', CONTRACT.contract), entry('skin-ecommerce-shop-far', '9.0'), entry('skin-maker-glaze', '1.1', 'maker')], withdrawn: [] }) as never,
    contractOf,
  };

  it('lists what fits: installed first, then the catalog’s, never one whose contract the shop doesn’t speak', async () => {
    expect(await skinsThatFit(deps, CONTRACT.app, CONTRACT.app)).toEqual([
      { key: 'local-dune-skin', version: '1.2.0', name: 'Dune', author: 'Our shop', source: 'installed', own: true },
      { key: 'skin-ecommerce-shop-tide', version: '1.0.0', name: 'ecommerce-shop-tide', author: 'Mira', source: 'catalog', line: 'Calm and clear' },
    ]);
    expect(await skinsThatFit(deps, 'hotel', 'hotel')).toEqual([]);
  });

  it('offers a copy the skins of the app it was copied from', () => {
    keepOrigin(root, 'my-shop', { app: CONTRACT.app, version: '0.2.33' });
    expect(readOrigins(root)).toEqual({ 'my-shop': { app: CONTRACT.app, version: '0.2.33' } });
    expect(skinAppOf(root, { appKey: 'my-shop' } as DesignerSession)).toEqual({ app: CONTRACT.app, served: 'my-shop' });
    expect(skinAppOf(root, { appKey: 'repairs' } as DesignerSession)).toEqual({ app: 'repairs', served: 'repairs' });
  });

  it('takes an answer only for a skin it offered, and "start" only from one installed', () => {
    const card = { id: 'c1', type: 'skins', app: CONTRACT.app, skins: [{ key: 'local-dune-skin', version: '1.2.0', name: 'Dune', author: 'x', source: 'installed' }, { key: 'skin-t', version: '1.0.0', name: 'T', author: 'y', source: 'catalog' }] } as DesignerCard;
    expect(answerFor(card, { pick: { key: 'local-dune-skin', action: 'start' } })).toEqual({ type: 'skins', pick: { key: 'local-dune-skin', action: 'start' } });
    expect(answerFor(card, { pick: { key: 'skin-t', action: 'use' } })).toEqual({ type: 'skins', pick: { key: 'skin-t', action: 'use' } });
    expect(answerFor(card, { pick: { key: 'skin-t', action: 'start' } })).toBeNull();
    expect(answerFor(card, { pick: { key: 'skin-nope', action: 'use' } })).toBeNull();
    expect(answerFor(card, { pick: null })).toEqual({ type: 'skins', pick: null });
  });

  it('asks once, and tells the model what the person chose', async () => {
    const session = await skinSession();
    let offered = false;
    const asked: unknown[] = [];
    const tool = offerSkinTool({ root, ...deps, allowed: async () => true, offered: () => offered });
    const ctx = (answer: unknown) => ({ session, turn: 1, signal: new AbortController().signal, handle: { by: { id: 'u1', label: 'Mo' } } as never, ask: async (card: unknown) => { asked.push(card); return answer as never; } });
    const chose = await tool.run({}, ctx({ type: 'skins', pick: { key: 'skin-ecommerce-shop-tide', action: 'use' } }));
    expect(chose.content).toMatch(/^The person chose ecommerce-shop-tide by Mira\. Studio › Add-ons › Skins is open/);
    expect(asked[0]).toMatchObject({ type: 'skins', app: CONTRACT.app });
    expect((await tool.run({}, ctx({ type: 'skins', pick: null }))).content).toMatch(/new look of their own/);
    offered = true;
    expect((await tool.run({}, ctx({ type: 'skins', pick: null }))).isError).toBe(true);
    // A person who may not install skins is offered none.
    const closed = offerSkinTool({ root, ...deps, allowed: async () => false, offered: () => false });
    expect((await closed.run({}, ctx(null))).label).toBe('No skins offered');
  });

  it('is said in a blank skin session’s prompt, and not once the skin was started from a copy', async () => {
    const session = await skinSession();
    const prompt = createPrompt({ root, version: APP_VERSION, skills: createSkills(), providerOf: async () => 'ollama', skinContractOf: contractOf });
    const said = async (s: DesignerSession) => (await prompt(s, [{ role: 'user', content: [{ type: 'text', text: 'Hi' }] }])).system;
    expect(await said(session)).toContain('call offer_skin first');
    expect(await said({ ...session, skin: { ...(session.skin as NonNullable<DesignerSession['skin']>), from: { kind: 'installed', key: 'k', version: '1.0.0' } } })).not.toContain('call offer_skin first');
  });
});

describe('starting from one of the app’s built-in looks', () => {
  const LOOKED: SkinContract = { ...CONTRACT, looks: [{ id: 'poster', name: 'Poster', author: 'the Demo Shop authors' }] };
  const looksOf = async (key: string): Promise<SkinContract | null> => (key === LOOKED.app ? LOOKED : null);
  const owned = CONTRACT.reservedFaces[0] ?? 'Manrope';
  const b64 = (bytes: Uint8Array | string) => Buffer.from(bytes).toString('base64');

  async function lookSession(): Promise<DesignerSession & { skin: NonNullable<DesignerSession['skin']> }> {
    const skin = await startSkin(root, { app: LOOKED.app, name: 'Harbour', from: { kind: 'look', id: 'poster' } }, looksOf, { name: 'Mo' });
    return { id: 'ds_000000000000000000000003', kind: 'skin', skin, appKey: LOOKED.app, title: 'Harbour', target: 'web', connectionId: 'env:ollama', model: 'm', createdAt: 0, updatedAt: 0, turns: 0, version: null, createdApp: false, tokens: { in: 0, out: 0 } };
  }
  const folderOf = (session: DesignerSession) => join(root, 'skins', session.skin?.folder ?? '');
  /** The copy as the frame's `readBuiltInSkin` posts it: the blank's colours, a face of Lora, a face the app owns. */
  function copyOf(session: DesignerSession, over: { skin?: Record<string, unknown>; files?: Record<string, string>; look?: string } = {}) {
    const blank = JSON.parse(readFileSync(join(folderOf(session), 'skin.json'), 'utf8')) as { tokens: { light: Record<string, string>; dark: Record<string, string> } };
    const skin = {
      kit: LOOKED.kit,
      of: { app: LOOKED.app, contract: LOOKED.contract },
      name: 'Poster copy',
      defaultLanguage: 'en',
      tokens: { light: { ...blank.tokens.light, '--font-heading': "'Lora', serif", '--font-text': `'${owned}', sans-serif` }, dark: blank.tokens.dark },
      faces: [{ family: 'Lora', file: 'fonts/lora-400.woff2', weight: '400' }],
      slots: {},
      ...over.skin,
    };
    const files = {
      'fonts/lora-400.woff2': b64(fakeWoff2({ family: 'Lora' })),
      'fonts/OFL-Lora.txt': b64(OFL_TEXT),
      'AUTHORS.txt': b64('Poster copy\nBased on "Poster" by someone (its colours and faces, read from https://preview.test/).\n'),
      'SOURCES.txt': b64('# header\n# fonts/lora-400.woff2: copied from https://preview.test/apps/shop/customer/fonts/lora.woff2; replace this line\n'),
      ...over.files,
    };
    return { look: over.look ?? 'poster', skin, files, losses: ['Light --font-display named "nowhere", which the copy doesn\'t carry: the stack goes on without it.'] };
  }

  it('is offered only for a look the contract lists, and starts as a blank until the preview reads it', async () => {
    const session = await lookSession();
    expect(session.skin.from).toEqual({ kind: 'built-in', look: 'poster', name: 'Poster', author: 'the Demo Shop authors', copied: false });
    expect(existsSync(join(folderOf(session), 'skin.json'))).toBe(true);
    await expect(startSkin(root, { app: LOOKED.app, name: 'Nope', from: { kind: 'look', id: 'gallery' } }, looksOf, { name: 'Mo' })).rejects.toMatchObject({ statusCode: 422, details: { reason: 'NO_SUCH_LOOK', looks: ['poster'] } });
    // An app whose contract lists no looks has none to copy.
    await expect(startSkin(root, { app: CONTRACT.app, name: 'Nope', from: { kind: 'look', id: 'poster' } }, contractOf, { name: 'Mo' })).rejects.toMatchObject({ statusCode: 422 });
    // The model is told the copy is still being read, then what it could not take.
    const prompt = createPrompt({ root, version: APP_VERSION, skills: createSkills(), providerOf: async () => 'ollama', skinContractOf: looksOf });
    const said = async (s: DesignerSession) => (await prompt(s, [{ role: 'user', content: [{ type: 'text', text: 'Hi' }] }])).system;
    expect(await said(session)).toContain('is to start as a copy of the app\'s built-in look "Poster"');
    expect(await said({ ...session, skin: { ...session.skin, from: { ...session.skin.from, copied: true, losses: ['A loss.'] } as never } })).toContain('What the copy could not take:\n  - A loss.');
  });

  it('writes the copy the preview read: its colours, its OFL faces with their texts, whose look it was', async () => {
    const session = await lookSession();
    const target = session.skin as Parameters<typeof writeLookCopy>[1];
    const look = lookOf(LOOKED, 'poster')!;
    const from = writeLookCopy(root, target, look, LOOKED, copyOf(session), { author: 'Mo' });
    expect(from).toMatchObject({ kind: 'built-in', look: 'poster', name: 'Poster', author: 'the Demo Shop authors', copied: true });
    expect(from.losses?.[0]).toMatch(/named "nowhere"/);
    const dir = folderOf(session);
    const written = JSON.parse(readFileSync(join(dir, 'skin.json'), 'utf8')) as Record<string, any>;
    // The name it was started with; the face; the app's own face kept by name; no slot drawn.
    expect(written['name']).toBe('Harbour');
    expect(written['faces']).toEqual([{ family: 'Lora', file: 'fonts/lora-400.woff2', weight: '400' }]);
    expect(written['tokens'].light['--font-heading']).toBe("'Lora', serif");
    expect(written['tokens'].light['--font-text']).toBe(`'${owned}', sans-serif`);
    expect(written['slots']).toEqual({});
    expect(readFileSync(join(dir, 'fonts', 'OFL-Lora.txt'), 'utf8')).toBe(OFL_TEXT);
    expect(readFileSync(join(dir, 'AUTHORS.txt'), 'utf8')).toBe(`Harbour\nMo\nBased on "Poster" by the Demo Shop authors (a built-in look of ${LOOKED.app}: its colours and faces).\n`);
    expect(readFileSync(join(dir, 'SOURCES.txt'), 'utf8')).toContain('# fonts/lora-400.woff2: copied from https://preview.test/apps/shop/customer/fonts/lora.woff2; replace this line with');
    const review = (await skinState(root, { ...session, skin: { ...session.skin, from } }, looksOf)).review;
    expect(review?.findings.filter((finding) => finding.level === 'must-fix')).toEqual([]);
  });

  it('drops a face it can’t take as use_font would, and names it', async () => {
    const session = await lookSession();
    const target = session.skin as Parameters<typeof writeLookCopy>[1];
    const look = lookOf(LOOKED, 'poster')!;
    const copy = copyOf(session, {
      skin: { faces: [{ family: 'Lora', file: 'fonts/lora-400.woff2', weight: '400' }, { family: 'Oddity', file: 'fonts/oddity.woff2' }, { family: owned, file: 'fonts/own.woff2' }] },
      files: { 'fonts/oddity.woff2': b64(fakeWoff2({ family: 'Oddity', license: 'All rights reserved.' })), 'fonts/OFL-Oddity.txt': b64(OFL_TEXT), 'fonts/own.woff2': b64(fakeWoff2({ family: owned })) },
    });
    (copy.skin as { tokens: { light: Record<string, string> } }).tokens.light['--font-display'] = "'Oddity', serif";
    const from = writeLookCopy(root, target, look, LOOKED, copy, { author: 'Mo' });
    const said = (from.losses ?? []).join('\n');
    expect(said).toMatch(/The face "Oddity" \(fonts\/oddity.woff2\) was left out: .*SIL Open Font License/);
    expect(said).toMatch(new RegExp(`The face "${owned}" .* a face the app owns`));
    expect(said).toMatch(/Light --font-display named "oddity", which was left out/);
    const dir = folderOf(session);
    const written = JSON.parse(readFileSync(join(dir, 'skin.json'), 'utf8')) as Record<string, any>;
    expect(written['faces'].map((face: { family: string }) => face.family)).toEqual(['Lora']);
    expect(written['tokens'].light['--font-display']).toBe('serif');
    expect(existsSync(join(dir, 'fonts', 'oddity.woff2'))).toBe(false);
    expect(existsSync(join(dir, 'fonts', 'own.woff2'))).toBe(false);
    // A face whose OFL text didn't come along is left out too.
    const bare = await lookSession();
    const noText = copyOf(bare, { files: { 'fonts/OFL-Lora.txt': b64('Just a note.') } });
    const left = writeLookCopy(root, bare.skin as Parameters<typeof writeLookCopy>[1], look, LOOKED, noText, { author: 'Mo' });
    expect((left.losses ?? []).join('\n')).toMatch(/"Lora" .* no OFL text came with it/);
    expect(existsSync(join(folderOf(bare), 'fonts', 'lora-400.woff2'))).toBe(false);
  });

  it('refuses what is not a copy of this look for this contract, and writes nothing', async () => {
    const session = await lookSession();
    const target = session.skin as Parameters<typeof writeLookCopy>[1];
    const look = lookOf(LOOKED, 'poster')!;
    const before = readFileSync(join(folderOf(session), 'skin.json'), 'utf8');
    const refused = (copy: ReturnType<typeof copyOf>) => {
      expect(() => writeLookCopy(root, target, look, LOOKED, copy, { author: 'Mo' })).toThrow(ValidationFailedError);
    };
    refused(copyOf(session, { look: 'gallery' }));
    refused(copyOf(session, { skin: { slots: { header: { t: 'row', c: [] } } } }));
    refused(copyOf(session, { skin: { of: { app: 'other', contract: LOOKED.contract } } }));
    refused(copyOf(session, { skin: { styles: { x: 'y' } } }));
    refused(copyOf(session, { files: { 'css/header.css': b64('.a{}') } }));
    refused(copyOf(session, { files: { 'fonts/../skin.json': b64('{}') } }));
    refused(copyOf(session, { files: { 'fonts/big.woff2': b64(new Uint8Array(3 * 1024 * 1024)) } }));
    refused(copyOf(session, { files: { 'fonts/lora-400.woff2': 'not base64!' } }));
    expect(readFileSync(join(folderOf(session), 'skin.json'), 'utf8')).toBe(before);
    // A copy is written once; a session that is not copying a look is not one.
    expect(copyingLook(session.skin)).toBe(true);
    expect(copyingLook({ ...session.skin, from: { ...(session.skin.from as BuiltInLookFrom), copied: true } })).toBe(false);
    expect(copyingLook({ ...session.skin, from: { kind: 'blank' } })).toBe(false);
  });
});
