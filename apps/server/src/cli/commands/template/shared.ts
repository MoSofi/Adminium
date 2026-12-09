// SPDX-License-Identifier: AGPL-3.0-only
/** What the template commands share: finding the folder, reading it, and saying what a review found. */

import { existsSync } from 'node:fs';
import { basename, join, relative, resolve } from 'node:path';

import { upstreamFile } from '../../../designer/skin/fonts.js';
import { findProject } from '../../../project/locate.js';
import { isTemplateFolder, TEMPLATES_DIR } from '../../../project/templates/template-folder.js';
import { TEMPLATE_PICTURES, type TemplateFiles, type TemplateFinding, type TemplateReview, type TemplateReviewOptions } from '../../../templates/review.js';
import type { CommandContext } from '../../command.js';
import { CliUsageError } from '../../exit.js';

/**
 * The template folder a command was given: a path, or the name of one under the project's `templates/`; the
 * working folder when none is given.
 */
export function templateFolder(ctx: Pick<CommandContext, 'deps'>, named: string | undefined, command: string): string {
  const { cwd, env } = ctx.deps;
  const direct = resolve(cwd, named ?? '.');
  if (isTemplateFolder(direct)) return direct;
  const project = named === undefined || named.includes('/') ? null : findProject(cwd, env);
  const inProject = project === null ? null : join(project.root, TEMPLATES_DIR, named as string);
  if (inProject !== null && isTemplateFolder(inProject)) return inProject;
  // A site app's folder is not a template's: say how one is made from it.
  const hint = existsSync(join(direct, 'site', 'site.json')) ? ` It is a site app's folder: make a template of it with  adminium template new ${basename(direct)}` : ' Make one with  adminium template new <app>';
  throw new CliUsageError(`${direct} holds no template (no manifest.json).${hint}`, command);
}

/** The flag that confirms the pictures marked `own`, for the commands that review for the catalog. */
export const CONFIRM_OWN_FLAG = {
  type: 'boolean',
  describe: 'With --catalog: you confirm every picture marked own is one you took or made yourself, not with AI, and may share under the template\'s licence',
} as const;

/**
 * The review's options for a profile: with `--catalog`, fonts are compared with their upstream files, and a picture
 * marked `own` is flagged until `confirmOwn` (the Designer's "I confirm", for every such picture at once).
 */
export function reviewOptions(catalog: boolean, pkg?: TemplateFiles, confirmOwn = false): TemplateReviewOptions {
  if (!catalog) return { profile: 'private' };
  return {
    profile: 'catalog',
    fetchUpstream: (url: string) => upstreamFile(url, async (one) => new Uint8Array(await (await fetch(one, { redirect: 'error' })).arrayBuffer())),
    ...(confirmOwn && pkg !== undefined ? { confirmedOwn: [...pkg.files.keys()].filter((path) => path.startsWith(`${TEMPLATE_PICTURES}/`)) } : {}),
  };
}

const MARK: Record<TemplateFinding['level'], string> = { 'must-fix': '✗', 'should-fix': '!', note: '·' };

/** What a package leaves out of the folder, said once. */
export function printLeft(io: CommandContext['io'], left: readonly string[]): void {
  if (left.length > 0) io.out(`· Left out (hidden files and links never go into a template): ${left.join(', ')}`);
}

/** A review in plain words: each finding, the languages, then whether anything must be fixed. */
export function printReview(io: CommandContext['io'], review: TemplateReview): void {
  for (const f of review.findings) io.out(`${MARK[f.level]} ${f.where}: ${f.words}`);
  const count = (level: TemplateFinding['level']) => review.findings.filter((f) => f.level === level).length;
  if (review.findings.length > 0) io.out('');
  io.out(`Languages: ${review.languages.length === 0 ? 'none complete' : review.languages.join(', ')}${review.incomplete.length === 0 ? '' : ` (missing words: ${review.incomplete.map((i) => i.language).join(', ')})`}`);
  io.out(`Pictures: ${String(review.pictures.length)}, fonts: ${String(review.fonts.length)}`);
  io.out(
    review.verdict === 'pass'
      ? `✓ Nothing must be fixed (${String(count('should-fix'))} should-fix, ${String(count('note'))} note(s)).`
      : `${String(count('must-fix'))} must-fix, ${String(count('should-fix'))} should-fix: fix what must be fixed, then check again.`,
  );
}

/** A path to show: under the working folder when it is, else as it is. */
export function shown(cwd: string, path: string): string {
  const rel = relative(cwd, path);
  return rel === '' ? '.' : rel.startsWith('..') ? path : rel;
}
