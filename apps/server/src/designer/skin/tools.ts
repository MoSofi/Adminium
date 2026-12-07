// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A SKIN session's tools: its own list, never the app session's.
 *
 * Every file tool is held to the skin jail (`skins/<folder>/`, `jail.ts`).
 * `check_skin` is the kit's review (`reviewSkin`, K1a) against the contract
 * the app's served build speaks: what must be fixed, what should, and what is
 * only a note. The CSS is read in the person's browser, by the preview.
 */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import type { SkinContract } from '@adminium/skin-kit';
import { reviewSkin, type ReviewFinding } from '@adminium/skin-kit/testing';

import { readSkinFolder } from '../../project/skins/skin-folder.js';
import { JailError } from '../jail.js';
import type { Skills } from '../skills.js';
import type { DesignerSession } from '../session-store.js';
import type { DesignerTool, ToolOutcome } from '../tool-types.js';
import { createSkinJail, SKINS_DIR } from './jail.js';

/** The names of a skin session's tools, in the order the model is told them. */
export const SKIN_TOOL_NAMES = ['read_file', 'write_file', 'edit_file', 'delete_file', 'check_skin', 'read_reference', 'ask_person'] as const;

/** The most of a file one read gives. */
const MAX_READ_BYTES = 65_536;
/** The most findings one check names, must-fix first. */
const FINDINGS_SHOWN = 40;

export interface SkinToolsDeps {
  root: string;
  skills: Skills;
  /** The contract the app's served customer build speaks, or null. */
  contractOf(appKey: string): Promise<SkinContract | null>;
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

  return [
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
      description: 'Delete one CSS file of the skin (a slot you no longer style). skin.json is never deleted.',
      inputSchema: { type: 'object', properties: { path: { type: 'string' } }, required: ['path'], additionalProperties: false },
      running: (input) => `Deleting ${shown(String(input['path'] ?? ''))}`,
      run: async (input) => {
        const path = str(input, 'path');
        if (path === null) return refused('Give the "path" to delete.', 'Deleted nothing');
        return jailed(`Could not delete ${shown(path)}`, () => {
          if (!/^css\//.test(jail.inner(path))) return refused('Only a css/ file of the skin is deleted here.', `Kept ${shown(path)}`);
          jail.delete(path);
          return text(`Deleted ${jail.root}/${jail.inner(path)}.`, `Deleted ${shown(path)}`);
        });
      },
    },
    {
      name: 'check_skin',
      description:
        'Check the skin as Adminium will before any shop wears it: skin.json against the app’s contract, the colours’ contrast, the fonts and their licences, the words in every language. "catalog": true holds it to the Skins catalog’s rules too. Fix every must-fix before you finish.',
      inputSchema: { type: 'object', properties: { catalog: { type: 'boolean' } }, additionalProperties: false },
      running: () => 'Checking the skin',
      run: async (input) => {
        const contract = await deps.contractOf(target.app).catch(() => null);
        if (contract === null) return refused(`${target.app} serves no skin contract on this server now, so the skin cannot be checked. Tell the person.`, 'Could not check the skin');
        let folder;
        try {
          folder = readSkinFolder(join(deps.root, SKINS_DIR, target.folder));
        } catch (error) {
          return refused(error instanceof Error ? error.message : String(error), 'Could not check the skin');
        }
        const review = await reviewSkin(contract, folder, { profile: input['catalog'] === true ? 'catalog' : 'private' });
        const must = review.findings.filter((finding) => finding.level === 'must-fix').length;
        const words = review.findings.length === 0 ? 'Nothing to fix.' : findingsInWords(review.findings);
        const languages = `Languages it speaks: ${review.languages.join(', ') || 'none'}${review.incomplete.length === 0 ? '' : `; missing words in ${review.incomplete.map((gap) => `${gap.language} (${gap.missing.slice(0, 8).join(', ')}${gap.missing.length > 8 ? '…' : ''})`).join(', ')}`}.`;
        return text(`${review.verdict === 'pass' ? 'Passes' : `${String(must)} must be fixed`}.\n${words}\n${languages}`, review.verdict === 'pass' ? 'The skin passes' : `${String(must)} to fix`, {
          facts: { count: must },
          ...(review.findings.length === 0 ? {} : { detail: findingsInWords(review.findings.slice(0, 5)) }),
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
