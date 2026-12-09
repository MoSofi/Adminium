// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A SKIN session's tools: its own list, never the app session's.
 *
 * Every file tool is held to the skin jail (`skins/<folder>/`, `jail.ts`).
 * `check_skin` is the kit's review (`reviewSkin`) against the contract
 * the app's served build speaks: what must be fixed, what should, and what is
 * only a note. The CSS is read in the person's browser, by the preview.
 */
import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { familyKey, type SkinContract } from '@adminium/skin-kit';
import { faceList, readFontFile, reviewSkin, type BrowserName, type ReviewFinding } from '@adminium/skin-kit/testing';

import { readSkinFolder } from '../../project/skins/skin-folder.js';
import { JailError } from '../jail.js';
import type { Skills } from '../skills.js';
import type { DesignerSession } from '../session-store.js';
import type { DesignerTool, ToolOutcome } from '../tool-types.js';
import { cssFileOf, cssRefusals, folderAssets, patchSkinTokens, problemLines, problemsOf, problemsUnder, readSkinDoc, wordGaps, type SkinDoc } from './edit.js';
import { fetchFont, FontError, isOflFileOf, oflFileName, type FontFetcher } from './fonts.js';
import { createSkinJail, SKINS_DIR } from './jail.js';
import { filesMark, RENDERED_WAIT_MS, renderedInWords, type RenderedReports } from './rendered.js';
import { stagedFiles } from './staged.js';

/** The names of a skin session's tools, in the order the model is told them. */
export const SKIN_TOOL_NAMES = ['offer_skin', 'read_file', 'write_file', 'edit_file', 'delete_file', 'set_skin_tokens', 'use_font', 'write_slot', 'write_slot_css', 'set_skin_words', 'check_skin', 'read_reference', 'ask_person'] as const;

/** The most of a file one read gives. */
const MAX_READ_BYTES = 65_536;
/** The most findings one check names, must-fix first. */
const FINDINGS_SHOWN = 40;

export interface SkinToolsDeps {
  root: string;
  skills: Skills;
  /** The contract the app's served customer build speaks, or null. */
  contractOf(appKey: string): Promise<SkinContract | null>;
  /** How a font's package is fetched; absent (or refusing) where this server calls nothing outside. */
  fetchFont?: FontFetcher;
  /** `offer_skin` (`offer.ts`): the skins that already fit, before the blank is changed. */
  offer?: DesignerTool;
  /** The look check the person's preview ran in the browser (`rendered.ts`); absent, `check_skin` reads the files only. */
  rendered?: RenderedReports;
  /** How long `check_skin` waits for the preview to read the files as they are now ({@link RENDERED_WAIT_MS}). */
  renderedWaitMs?: number;
  /**
   * The browsers installed here that can read the skin's CSS (Playwright's), for a check with no preview open: what
   * a shopper's browser leaves out is then listed. Absent, or none, the check says plainly the CSS was not read.
   */
  cssBrowsers?: () => Promise<BrowserName[]>;
}

const text = (content: string, label: string, extra: Partial<ToolOutcome> = {}): ToolOutcome => ({ content, label, ...extra });
const refused = (content: string, label: string): ToolOutcome => ({ content, label, isError: true });
const str = (input: Record<string, unknown>, key: string): string | null => (typeof input[key] === 'string' ? input[key] : null);
const shown = (path: string): string => path.slice(0, 120);

/** What the review found, in lines the model reads: must-fix first. */
export function findingsInWords(findings: readonly ReviewFinding[]): string {
  const order = { 'must-fix': 0, 'should-fix': 1, note: 2 } as const;
  const sorted = [...findings].sort((a, b) => order[a.level] - order[b.level]);
  const lines = sorted.slice(0, FINDINGS_SHOWN).map((finding) => `- ${finding.level} [${finding.code}] ${finding.where}: ${finding.words}`);
  if (sorted.length > FINDINGS_SHOWN) lines.push(`- … and ${String(sorted.length - FINDINGS_SHOWN)} more.`);
  return lines.join('\n');
}

/** The tools of a skin session. */
export function createSkinTools(deps: SkinToolsDeps, session: DesignerSession): DesignerTool[] {
  const target = session.skin;
  if (session.kind !== 'skin' || target === undefined) return [];
  const jail = createSkinJail(deps.root, target.folder);
  const jailed = async (label: string, step: () => ToolOutcome | Promise<ToolOutcome>): Promise<ToolOutcome> => {
    try {
      return await step();
    } catch (error) {
      if (error instanceof JailError) return refused(error.message, label);
      throw error;
    }
  };
  /** A JSON file's problem, as the model can fix it; null when it reads. */
  const jsonProblem = (path: string, content: string): string | null => {
    if (!path.endsWith('.json')) return null;
    try {
      JSON.parse(content);
      return null;
    } catch (error) {
      return error instanceof Error ? error.message : String(error);
    }
  };

  const writeDoc = (doc: SkinDoc): void => {
    jail.write(`${jail.root}/skin.json`, `${JSON.stringify(doc, null, 2)}\n`);
  };
  /** A step that needs the contract and a readable skin.json: said plainly when either is missing. */
  const withContract = async (label: string, step: (contract: SkinContract) => Promise<ToolOutcome>): Promise<ToolOutcome> => {
    const contract = await deps.contractOf(target.app).catch(() => null);
    if (contract === null) return refused(`${target.app} serves no skin contract on this server now. Tell the person.`, label);
    try {
      return await step(contract);
    } catch (error) {
      if (error instanceof JailError) return refused(error.message, label);
      if (error instanceof SyntaxError) return refused(`skin.json is not readable JSON (${error.message}): write it again whole with write_file.`, label);
      throw error;
    }
  };
  const record = (value: unknown): Record<string, unknown> => (typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {});

  const sourcesPath = join(deps.root, SKINS_DIR, target.folder, 'SOURCES.txt');
  /** SOURCES.txt without the lines of these font files. */
  const dropSources = (files: readonly string[]): boolean => {
    if (files.length === 0 || !existsSync(sourcesPath)) return false;
    const lines = readFileSync(sourcesPath, 'utf8').split('\n');
    const kept = lines.filter((line) => !files.some((file) => line.startsWith(`${file} `)));
    if (kept.length === lines.length) return false;
    jail.write(`${jail.root}/SOURCES.txt`, kept.join('\n'));
    return true;
  };
  /** The plain files of the skin's `fonts/` folder (`fonts/<name>`); none when there is no such folder. */
  const fontFolder = (): string[] => {
    const dir = join(deps.root, SKINS_DIR, target.folder, 'fonts');
    if (!existsSync(dir) || !lstatSync(dir).isDirectory()) return [];
    return readdirSync(dir, { withFileTypes: true })
      .flatMap((entry) => (entry.isFile() ? [`fonts/${entry.name}`] : []))
      .sort();
  };
  /** The families a font file names itself by (empty when it can't be read). */
  const familiesOf = (file: string): string[] => {
    try {
      const report = readFontFile(readFileSync(join(deps.root, SKINS_DIR, target.folder, ...file.split('/'))));
      return [...(report.typographic === null ? [] : [report.typographic]), ...report.families];
    } catch {
      return [];
    }
  };
  /**
   * After a font came in: the font files no face names any more go, with their SOURCES.txt lines, and the OFL texts
   * of the families they were (or a second spelling of a family's OFL text). What a face still uses stays.
   */
  const sweepFonts = (before: SkinDoc, after: SkinDoc): string[] => {
    const faces = after.faces ?? [];
    const used = new Set(faces.map((face) => face.file));
    const families = [...new Set(faces.map((face) => String(face.family)))];
    const gone = new Set((before.faces ?? []).map((face) => String(face.family)).filter((family) => !families.includes(family)));
    const files = fontFolder();
    const removed: string[] = [];
    const remove = (file: string): void => {
      try {
        jail.delete(`${jail.root}/${file}`);
        removed.push(file);
      } catch (error) {
        if (!(error instanceof JailError)) throw error;
      }
    };
    for (const file of files.filter((one) => one.endsWith('.woff2') && !used.has(one))) {
      for (const family of familiesOf(file)) gone.add(family);
      remove(file);
    }
    for (const file of files.filter((one) => /^fonts\/OFL-.+\.txt$/i.test(one))) {
      const of = families.find((family) => isOflFileOf(file, family));
      if (of !== undefined) {
        if (file !== `fonts/${oflFileName(of)}` && files.includes(`fonts/${oflFileName(of)}`)) remove(file);
      } else if ([...gone].some((family) => isOflFileOf(file, family))) {
        remove(file);
      }
    }
    dropSources(removed.filter((file) => file.endsWith('.woff2')));
    return removed;
  };

  return [
    ...(deps.offer === undefined ? [] : [deps.offer]),
    {
      name: 'read_file',
      description: `Read a file of the skin: ${jail.root}/skin.json, a css/<slot>.css, AUTHORS.txt, SOURCES.txt.`,
      inputSchema: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'], additionalProperties: false },
      running: (input) => `Reading ${shown(String(input['path'] ?? ''))}`,
      run: async (input) => {
        const path = str(input, 'path');
        if (path === null) return refused('Give the "path" of the file to read.', 'Read nothing');
        return jailed(`Could not read ${shown(path)}`, () => {
          const all = readFileSync(jail.resolve(path, 'read'), 'utf8');
          const body = Buffer.byteLength(all, 'utf8') > MAX_READ_BYTES ? `${Buffer.from(all, 'utf8').subarray(0, MAX_READ_BYTES).toString('utf8')}\n… cut here.` : all;
          return text(body, `Read ${shown(path)}`);
        });
      },
    },
    {
      name: 'write_file',
      description: `Write a whole file of the skin (made if it does not exist): ${jail.root}/skin.json, ${jail.root}/css/<slot>.css, AUTHORS.txt or SOURCES.txt.`,
      inputSchema: { type: 'object', properties: { path: { type: 'string' }, content: { type: 'string' } }, required: ['path', 'content'], additionalProperties: false },
      running: (input) => `Writing ${shown(String(input['path'] ?? ''))}`,
      run: async (input) => {
        const path = str(input, 'path');
        const content = str(input, 'content');
        if (path === null || content === null) return refused('Give "path" and "content".', 'Wrote nothing');
        return jailed(`Could not write ${shown(path)}`, () => {
          const unread = jsonProblem(path, content);
          if (unread !== null) return refused(`That is not valid JSON, and nothing was written: ${unread}. Send the whole file again, corrected.`, `Could not write ${shown(path)}`);
          const existed = existsSync(jail.resolve(path, 'write'));
          jail.write(path, content);
          return text(`${existed ? 'Replaced' : 'Made'} ${jail.root}/${jail.inner(path)} (${String(Buffer.byteLength(content, 'utf8'))} bytes).`, `Wrote ${shown(path)}`);
        });
      },
    },
    {
      name: 'edit_file',
      description: 'Replace one exact piece of a file of the skin with another. "old" must appear exactly once.',
      inputSchema: { type: 'object', properties: { path: { type: 'string' }, old: { type: 'string' }, new: { type: 'string' } }, required: ['path', 'old', 'new'], additionalProperties: false },
      running: (input) => `Editing ${shown(String(input['path'] ?? ''))}`,
      run: async (input) => {
        const path = str(input, 'path');
        const before = str(input, 'old');
        const after = str(input, 'new');
        if (path === null || before === null || after === null || before.length === 0) return refused('Give "path", a non-empty "old", and "new".', 'Edited nothing');
        return jailed(`Could not edit ${shown(path)}`, () => {
          const current = readFileSync(jail.resolve(path, 'read'), 'utf8');
          const count = current.split(before).length - 1;
          if (count !== 1) return refused(count === 0 ? `"old" is not in ${path}. Read the file and copy the piece exactly.` : `"old" is in ${path} ${String(count)} times. Give more of it, so it is there once.`, `Could not edit ${shown(path)}`);
          if (before === after) return refused('"old" and "new" are the same: nothing changed.', 'Edited nothing');
          const next = current.replace(before, () => after);
          const unread = jsonProblem(path, next);
          if (unread !== null) return refused(`With that change the file is not valid JSON, so it was left as it was: ${unread}. Mind the commas around what you add.`, `Could not edit ${shown(path)}`);
          jail.write(path, next);
          return text(`Edited ${jail.root}/${jail.inner(path)}.`, `Edited ${shown(path)}`);
        });
      },
    },
    {
      name: 'delete_file',
      description: 'Delete one file of the skin: a css/ file (a slot you no longer style), or a font file or OFL text under fonts/ that no face uses (a font you replaced). skin.json is never deleted.',
      inputSchema: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'], additionalProperties: false },
      running: (input) => `Deleting ${shown(String(input['path'] ?? ''))}`,
      run: async (input) => {
        const path = str(input, 'path');
        if (path === null) return refused('Give the "path" to delete.', 'Deleted nothing');
        return jailed(`Could not delete ${shown(path)}`, () => {
          const inner = jail.inner(path);
          if (!/^(css|fonts)\//.test(inner)) return refused('Only a css/ file or a fonts/ file of the skin is deleted here.', `Kept ${shown(path)}`);
          if (inner.startsWith('fonts/')) {
            let doc: SkinDoc;
            try {
              doc = readSkinDoc(deps.root, target.folder);
            } catch (error) {
              if (error instanceof SyntaxError) return refused(`skin.json is not readable JSON (${error.message}), so which faces use ${inner} can't be told: write skin.json again whole first.`, `Kept ${shown(path)}`);
              throw error;
            }
            const faces = doc.faces ?? [];
            const naming = faces.filter((face) => face.file === inner);
            if (naming.length > 0) return refused(`${inner} is the file of ${naming[0]?.family ?? 'a face'} in skin.json's faces: take that face out of faces first (or bring another font with use_font, which replaces it).`, `Kept ${shown(path)}`);
            if (inner.endsWith('.txt')) {
              const others = fontFolder().filter((file) => file !== inner && file.endsWith('.txt'));
              const of = faces.find((face) => isOflFileOf(inner, String(face.family)));
              const stillNeeded = of !== undefined ? !others.some((file) => isOflFileOf(file, String(of.family))) : faces.length > 0 && others.length === 0;
              if (stillNeeded) return refused(`${inner} is the OFL text of ${of?.family ?? 'the skin’s fonts'}, which a face still uses: it stays while that font does.`, `Kept ${shown(path)}`);
            }
          }
          jail.delete(path);
          const sourced = inner.endsWith('.woff2') && dropSources([inner]);
          return text(`Deleted ${jail.root}/${inner}${sourced ? ', and its SOURCES.txt line' : ''}.`, `Deleted ${shown(path)}`);
        });
      },
    },
    {
      name: 'set_skin_tokens',
      description:
        'Change some of the skin’s tokens: "light" and "dark" each map a token to its value (colours #rrggbb in both themes; corners, shadows, faces and --scrim-photo once, in light). Only what is given changes. Says which colour pairs miss their contrast: fix those before you finish.',
      inputSchema: {
        type: 'object',
        properties: { light: { type: 'object', additionalProperties: { type: 'string' } }, dark: { type: 'object', additionalProperties: { type: 'string' } } },
        additionalProperties: false,
      },
      running: () => 'Changing the colours',
      run: async (input) =>
        withContract('Could not change the colours', async (contract) => {
          const patches = { light: record(input['light']), dark: record(input['dark']) };
          const done = patchSkinTokens(deps.root, target.folder, contract, patches, (content) => jail.write(`${jail.root}/skin.json`, content));
          if ('refused' in done) {
            return done.refused.length > 0 ? refused(`Nothing was changed:\n${done.refused.map((line) => `- ${line}`).join('\n')}`, 'Could not change the colours') : refused('Give "light", "dark" or both: the tokens to change.', 'Changed nothing');
          }
          return text(done.left.length === 0 ? 'Changed. Every pair reads.' : `Changed, and these must be fixed:\n${problemLines(done.left)}`, `Changed ${String(done.changed)} tokens`, { facts: { count: done.left.length } });
        }),
    },
    {
      name: 'use_font',
      description:
        'Bring an OFL font of Google’s catalogue into the skin (fetched from Fontsource, the Latin faces): "family" as Google Fonts writes it, "weights" (e.g. [400, 700]), "italic" to bring the italics too, and "use": the face tokens it becomes (display, heading, text). The files, their OFL text and SOURCES.txt lines are written for you.',
      inputSchema: {
        type: 'object',
        properties: {
          family: { type: 'string' },
          weights: { type: 'array', items: { type: 'integer', enum: [100, 200, 300, 400, 500, 600, 700, 800, 900] }, minItems: 1, maxItems: 4 },
          italic: { type: 'boolean' },
          use: { type: 'array', items: { type: 'string', enum: ['display', 'heading', 'text'] }, maxItems: 3 },
        },
        required: ['family', 'weights'],
        additionalProperties: false,
      },
      running: (input) => `Bringing the font ${String(input['family'] ?? '').slice(0, 40)}`,
      run: async (input, ctx) =>
        withContract('Font not added', async (contract) => {
          if (deps.fetchFont === undefined) return refused('This server fetches nothing from outside, so no font can be brought in: the skin keeps the app’s faces. Tell the person.', 'Font not added');
          const family = str(input, 'family') ?? '';
          const weights = Array.isArray(input['weights']) ? (input['weights'] as unknown[]).filter((w): w is number => typeof w === 'number') : [];
          let font;
          try {
            font = await fetchFont({ family, weights, italic: input['italic'] === true, reserved: contract.reservedFaces }, deps.fetchFont, ctx.signal);
          } catch (error) {
            if (error instanceof FontError) return refused(error.message, 'Font not added');
            throw error;
          }
          const doc = readSkinDoc(deps.root, target.folder);
          const uses = Array.isArray(input['use']) ? (input['use'] as unknown[]).filter((u): u is string => u === 'display' || u === 'heading' || u === 'text') : [];
          const generic = /mono/i.test(font.family) ? 'monospace' : /serif|lora|garamond|playfair|merriweather|baskerville|caslon/i.test(font.family) && !/sans/i.test(font.family) ? 'serif' : 'sans-serif';
          const light = { ...(doc.tokens?.light ?? {}) };
          const dark = { ...(doc.tokens?.dark ?? {}) };
          // The families the face tokens it takes over named: one no face token names after this is replaced, and goes.
          const replaced = new Set(uses.flatMap((use) => [...faceList(light[`--font-${use}`] ?? ''), ...faceList(dark[`--font-${use}`] ?? '')]));
          for (const use of uses) light[`--font-${use}`] = `"${font.family}", ${generic}`;
          const named = new Set([light, dark].flatMap((theme) => Object.entries(theme).flatMap(([token, value]) => (token.startsWith('--font-') && typeof value === 'string' ? faceList(value) : []))));
          const others = (doc.faces ?? []).filter((face) => familyKey(String(face.family)) !== familyKey(font.family) && !(replaced.has(familyKey(String(face.family))) && !named.has(familyKey(String(face.family)))));
          if (others.length + font.faces.length > 8) return refused(`A skin carries at most 8 faces, and this would make ${String(others.length + font.faces.length)}. Bring fewer weights, or drop a font.`, 'Font not added');
          for (const face of font.faces) jail.writeBytes(face.file, face.bytes);
          jail.writeBytes(`fonts/${oflFileName(font.family)}`, Buffer.from(font.license, 'utf8'));
          const kept = existsSync(sourcesPath) ? readFileSync(sourcesPath, 'utf8').split('\n').filter((line) => !font.faces.some((face) => line.startsWith(`${face.file} `))) : [];
          jail.write(`${jail.root}/SOURCES.txt`, `${[...kept.filter((line) => line !== ''), ...font.faces.map((face) => `${face.file} ${face.source}`)].join('\n')}\n`);
          const next: SkinDoc = {
            ...doc,
            faces: [...others, ...font.faces.map((face) => ({ family: face.family, file: face.file, weight: String(face.weight), ...(face.style === 'italic' ? { style: 'italic' as const } : {}) }))],
            tokens: { light, dark },
          };
          writeDoc(next);
          // The files of a family this font replaced, that no face uses now, go: never left for the person to delete.
          const swept = sweepFonts(doc, next);
          const left = problemsUnder(problemsOf(next, contract, folderAssets(deps.root, target.folder)), 'faces', 'tokens');
          return text(
            `Brought ${font.family} (${font.faces.map((face) => `${String(face.weight)}${face.style === 'italic' ? ' italic' : ''}`).join(', ')}) from ${font.from}, with its OFL text.${uses.length === 0 ? ' It is no face token yet: set --font-display, --font-heading or --font-text to it with set_skin_tokens.' : ` It is now ${uses.map((use) => `--font-${use}`).join(', ')}.`}${swept.length === 0 ? '' : ` Took out what no face uses now: ${swept.join(', ')}.`}${left.length === 0 ? '' : `\nTo fix:\n${problemLines(left)}`}`,
            `Added the font ${font.family}`,
          );
        }),
    },
    {
      name: 'write_slot',
      description:
        'Draw one slot the app opens to skins: "slot" (its id in the contract) and "block", the layout (see skin.json’s blocks). The slot is checked against the contract first and written only when it draws; null takes the slot out, and the app draws it again.',
      inputSchema: { type: 'object', properties: { slot: { type: 'string' }, block: { type: ['object', 'null'] } }, required: ['slot', 'block'], additionalProperties: false },
      running: (input) => `Drawing ${String(input['slot'] ?? 'a part')}`,
      run: async (input) =>
        withContract('Could not draw it', async (contract) => {
          const slot = str(input, 'slot') ?? '';
          if (contract.slots[slot] === undefined) return refused(`"${slot}" is not a slot of ${contract.app}: ${Object.keys(contract.slots).join(', ')}.`, 'Could not draw it');
          const doc = readSkinDoc(deps.root, target.folder);
          const slots = { ...(doc.slots ?? {}) };
          const styles = { ...(doc.styles ?? {}) };
          if (input['block'] === null) {
            delete slots[slot];
            delete styles[slot];
            writeDoc({ ...doc, slots, styles });
            return text(`${slot} is the app’s own again.`, `Took out ${slot}`);
          }
          slots[slot] = input['block'];
          const next: SkinDoc = { ...doc, slots };
          const broken = problemsUnder(problemsOf(next, contract, folderAssets(deps.root, target.folder)), slot);
          if (broken.length > 0) return refused(`${slot} was not written: it would not draw.\n${problemLines(broken)}`, `Could not draw ${slot}`);
          writeDoc(next);
          return text(`${slot} is drawn.${styles[slot] === undefined ? ` Style it with write_slot_css.` : ''}`, `Drew ${slot}`);
        }),
    },
    {
      name: 'write_slot_css',
      description:
        'Write one slot’s CSS (its own classes, inside the slot; colours only var(--token) and color-mix() of tokens; "@container <name>" for narrow screens). The slot must be drawn first. The preview reads it in the browser and says what it dropped.',
      inputSchema: { type: 'object', properties: { slot: { type: 'string' }, css: { type: 'string' } }, required: ['slot', 'css'], additionalProperties: false },
      running: (input) => `Styling ${String(input['slot'] ?? 'a part')}`,
      run: async (input) =>
        withContract('Could not style it', async () => {
          const slot = str(input, 'slot') ?? '';
          const css = str(input, 'css') ?? '';
          const doc = readSkinDoc(deps.root, target.folder);
          if ((doc.slots ?? {})[slot] === undefined) return refused(`${slot} is not drawn by the skin: draw it with write_slot first.`, 'Could not style it');
          if (Buffer.byteLength(css, 'utf8') > 64 * 1024) return refused('A slot’s CSS is at most 64 KB.', 'Could not style it');
          const refusals = cssRefusals(css);
          if (refusals.length > 0) return refused(`Nothing was written: a skin’s CSS has no ${refusals.join(', no ')}.`, `Could not style ${slot}`);
          const file = cssFileOf(slot);
          jail.write(`${jail.root}/${file}`, css);
          writeDoc({ ...doc, styles: { ...(doc.styles ?? {}), [slot]: file } });
          return text(`${slot} is styled by ${file}.`, `Styled ${slot}`);
        }),
    },
    {
      name: 'set_skin_words',
      description:
        'Set the skin’s own words in one language ("language": "en", "de", "ar"…; "words": key → text). The default language’s keys are the words a slot reads as {w.<key>}; every other language must have all of them. Says what each language still lacks.',
      inputSchema: {
        type: 'object',
        properties: { language: { type: 'string' }, words: { type: 'object', additionalProperties: { type: 'string' } } },
        required: ['language', 'words'],
        additionalProperties: false,
      },
      running: (input) => `Writing the words in ${String(input['language'] ?? '')}`,
      run: async (input) =>
        withContract('Could not set the words', async (contract) => {
          const language = str(input, 'language') ?? '';
          const given = record(input['words']);
          if (Object.values(given).some((value) => typeof value !== 'string' || value.trim() === '')) return refused('Every word is text, never empty.', 'Could not set the words');
          const doc = readSkinDoc(deps.root, target.folder);
          const words = { ...(doc.words ?? {}), [language]: { ...(doc.words?.[language] ?? {}), ...(given as Record<string, string>) } };
          const next: SkinDoc = { ...doc, words, defaultLanguage: doc.defaultLanguage ?? 'en' };
          const broken = problemsUnder(problemsOf(next, contract, folderAssets(deps.root, target.folder)), 'words', 'defaultLanguage');
          if (broken.length > 0) return refused(`Not written:\n${problemLines(broken)}`, 'Could not set the words');
          writeDoc(next);
          const gaps = wordGaps(next);
          return text(`Set ${String(Object.keys(given).length)} words in ${language}.${gaps.length === 0 ? '' : ` Still missing: ${gaps.map((gap) => `${gap.language} (${gap.missing.slice(0, 10).join(', ')})`).join('; ')}.`}`, `Words in ${language}`);
        }),
    },
    {
      name: 'check_skin',
      description:
        'Check the skin as Adminium will before any shop wears it: skin.json against the app’s contract, the colours’ contrast, the fonts and their licences, the words in every language. "catalog": true holds it to the Skins catalog’s rules too. Fix every must-fix before you finish.',
      inputSchema: { type: 'object', properties: { catalog: { type: 'boolean' } }, additionalProperties: false },
      running: () => 'Checking the skin',
      run: async (input, ctx) => {
        const contract = await deps.contractOf(target.app).catch(() => null);
        if (contract === null) return refused(`${target.app} serves no skin contract on this server now, so the skin cannot be checked. Tell the person.`, 'Could not check the skin');
        let folder;
        try {
          folder = readSkinFolder(join(deps.root, SKINS_DIR, target.folder));
        } catch (error) {
          return refused(error instanceof Error ? error.message : String(error), 'Could not check the skin');
        }
        // With no preview open, the CSS is read in a browser installed here, when there is one.
        const browsers = deps.rendered?.get(session.id) == null ? ((await deps.cssBrowsers?.().catch(() => [])) ?? []) : [];
        const review = await reviewSkin(contract, folder, { profile: input['catalog'] === true ? 'catalog' : 'private', ...(browsers.length === 0 ? {} : { browsers }) });
        // The browser's half: what the person's preview read on the page, once it has read the skin as it is now (the
        // page stages each change a moment after it is written, and the frame reloads).
        const mark = filesMark(stagedFiles(deps.root, target.folder).files);
        const browser = deps.rendered === undefined ? null : renderedInWords(await deps.rendered.fresh(session.id, mark, deps.renderedWaitMs ?? RENDERED_WAIT_MS, ctx.signal), mark);
        // With a preview, the CSS is read in the person's browser: the kit's line that no browser read it here is not the account.
        const files = browser === null ? review.findings : review.findings.filter((finding) => finding.code !== 'css-unchecked');
        const must = files.filter((finding) => finding.level === 'must-fix').length + (browser?.must ?? 0);
        const words = files.length === 0 ? 'Nothing to fix in the files.' : findingsInWords(files);
        const languages = `Languages it speaks: ${review.languages.join(', ') || 'none'}${review.incomplete.length === 0 ? '' : `; missing words in ${review.incomplete.map((gap) => `${gap.language} (${gap.missing.slice(0, 8).join(', ')}${gap.missing.length > 8 ? '…' : ''})`).join(', ')}`}.`;
        const passes = must === 0;
        const account =
          browser === null
            ? words
            : `The files, read here on the server (skin.json, the contrast, the fonts, the words):\n${words}\nThe look, read in the person's preview, in their browser (the CSS as it draws, words hidden or too faint):\n${browser.words}`;
        return text(`${passes ? 'Passes' : `${String(must)} must be fixed`}.\n${account}\n${languages}`, passes ? 'The skin passes' : `${String(must)} to fix`, {
          facts: { count: must },
          ...(files.length === 0 ? {} : { detail: findingsInWords(files.slice(0, 5)) }),
        });
      },
    },
    {
      name: 'read_reference',
      description: 'Read one guide about skins by its name, as the References list gives it: e.g. "adminium-skin/references/guides/shop-skins--a-skin-is-data.md".',
      inputSchema: { type: 'object', properties: { name: { type: 'string' } }, required: ['name'], additionalProperties: false },
      running: (input) => `Reading ${String(input['name'] ?? '')}`,
      run: async (input) => {
        const asked = (str(input, 'name') ?? '').replace(/^skills\//, '');
        const name = asked.startsWith('adminium-skin/') ? asked : `adminium-skin/${asked.replace(/^\//, '')}`;
        const found = deps.skills.read(name);
        if (found === null) return { ...refused(`There is no guide "${asked}". The References list in what you were told names them.`, 'No such reference'), miss: true };
        return text(found, `Read ${name}`);
      },
    },
    {
      name: 'ask_person',
      description: 'Ask the person a question, only when the answer changes the look. Give "choices" when there are a few clear ones.',
      inputSchema: {
        type: 'object',
        properties: { question: { type: 'string' }, choices: { type: 'array', items: { type: 'string' }, maxItems: 6 } },
        required: ['question'],
        additionalProperties: false,
      },
      running: () => 'Asking you',
      run: async (input, ctx) => {
        const question = (str(input, 'question') ?? '').trim();
        if (question.length === 0 || question.length > 500) return refused('Ask a question of 1 to 500 characters.', 'Asked nothing');
        const choices = Array.isArray(input['choices']) ? (input['choices'] as unknown[]).filter((c): c is string => typeof c === 'string' && c.trim() !== '').slice(0, 6) : [];
        const answer = await ctx.ask({ type: 'question', question, choices });
        return text(answer.type === 'question' ? `The person answered: ${answer.text}` : 'No answer.', 'You answered');
      },
    },
  ];
}
