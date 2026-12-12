// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `adminium new --from <template>`: the new project starts as a remix of a site
 * template (`templates/remix.ts`), on a machine whose sites are on (the default).
 *
 * `<template>` is a template the templates list publishes, as `key@version`, or
 * a template package file (`.tgz`) on this computer. Either way the package is
 * read through the add-on archive reader and reviewed here before anything is
 * written, and the person is shown what the site will do (the Remix card, in
 * the server's words) and asked. A file is nobody's listing: its credit says it
 * was not reviewed by Adminium. A folder is never a template (a folder of HTML
 * is `--from-html`'s).
 *
 * Nothing is written before the yes: the template is read and asked about
 * first, the project made after.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { basename, isAbsolute, resolve } from 'node:path';

import { envSchema } from '../../config/env.js';
import { TEMPLATE_MAX_BYTES } from '../../templates/review.js';
import { readRemix, RemixRefused, writeRemix, type PreparedRemix, type RemixDeps, type ResolveCatalogTemplate } from '../../templates/remix.js';
import { CliError, CliUsageError } from '../exit.js';
import { CliCancelled, type CliIo } from '../io.js';

/** What `--from` named: a listed template by key and version, or a package file. */
export type TemplateFrom = { kind: 'catalog'; key: string; version: string } | { kind: 'file'; path: string };

const KEY = /^[a-z][a-z0-9-]{1,79}$/;
const VERSION = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const PACKAGE_FILE = /\.(tgz|tar\.gz)$/i;

/**
 * Whether sites are on in this environment, as the server reads `ADMINIUM_EXPERIMENTAL_SITES`: on unless it says
 * off (`off`, `false` or `0`). A value the server would refuse counts as unset here.
 */
export function sitesOnIn(env: Readonly<Record<string, string | undefined>>): boolean {
  const parsed = envSchema.shape.ADMINIUM_EXPERIMENTAL_SITES.safeParse(env['ADMINIUM_EXPERIMENTAL_SITES']?.trim().toLowerCase());
  return parsed.success ? parsed.data : true;
}

/** Read `--from`: a package file, a key with its version, or a usage error that says which it should be. */
export function templateFrom(value: string, cwd: string, command: string): TemplateFrom {
  const path = resolve(cwd, value);
  if (PACKAGE_FILE.test(value) || (existsSync(path) && statSync(path).isFile())) {
    if (!existsSync(path)) throw new CliUsageError(`--from: there is no file ${value}.`, command);
    return { kind: 'file', path };
  }
  if (isAbsolute(value) || /[\\/]/.test(value) || value.startsWith('.') || value.startsWith('~') || existsSync(path)) {
    throw new CliUsageError(`--from takes a template, not a folder. For a folder that holds an HTML site, use --from-html ${value}`, command);
  }
  const at = value.lastIndexOf('@');
  const key = at <= 0 ? value : value.slice(0, at);
  const version = at <= 0 ? '' : value.slice(at + 1);
  if (!KEY.test(key)) throw new CliUsageError(`--from: "${value}" is not a template's name.`, command);
  if (!VERSION.test(version)) throw new CliUsageError(`--from: give the template's version too, as the templates list shows it: --from ${key}@1.0.0`, command);
  return { kind: 'catalog', key, version };
}

/** The Remix card, as lines: what the template is and does, in the server's words. */
export function remixCardLines(prepared: PreparedRemix): string[] {
  const { card } = prepared;
  const lines = [`Remix ${card.template.name} ${card.template.version} by ${card.template.author}?`];
  if (card.template.file !== undefined) lines.push(`  From a file (${card.template.file}): not reviewed by Adminium. Remix it only if you trust ${card.template.author}.`);
  const tables = (list: { table: string; columns: string[] }[]): string => list.map((one) => `${one.table} (${one.columns.join(', ')})`).join('; ');
  if (card.shows.length > 0) lines.push(`  Shows anyone: ${tables(card.shows)}`);
  if (card.takes.length > 0) lines.push(`  Takes from anyone: ${tables(card.takes)}`);
  if (card.sends.length > 0) lines.push(`  Sends mail to staff: ${card.sends.map((one) => (one.table === null ? one.rule : `${one.rule} (on ${one.table})`)).join(', ')}`);
  for (const addOn of card.addOns) lines.push(`  Needs the add-on ${addOn.name}${addOn.publisher === null ? '' : ` by ${addOn.publisher}`}: not installed`);
  if (card.sampleRows > 0) lines.push(`  Brings ${String(card.sampleRows)} made-up sample ${card.sampleRows === 1 ? 'row' : 'rows'}`);
  lines.push(`  It becomes apps/${card.appKey}, your own copy, and stays unpublished until you publish it.`);
  return lines;
}

/** A refusal of the template, as the command says it. */
function said(error: unknown): unknown {
  if (!(error instanceof RemixRefused)) return error;
  const findings = error.findings.map((finding) => `  ${finding.code} @ ${finding.where}: ${finding.words}`);
  return new CliError(error.message, findings.length === 0 ? {} : { hint: findings.join('\n') });
}

/**
 * Read the template and ask: the card is printed, then the yes (`--yes` gives it, leaving out any add-on it needs).
 * Nothing is written. `root` is where the project will be.
 */
export async function askRemix(
  from: TemplateFrom,
  opts: { root: string; io: CliIo; yes: boolean; resolveCatalogTemplate?: ResolveCatalogTemplate | undefined },
): Promise<{ prepared: PreparedRemix; addOns: string[]; deps: RemixDeps }> {
  const deps: RemixDeps = { root: opts.root, listedKeys: async () => Promise.resolve([]), ...(opts.resolveCatalogTemplate === undefined ? {} : { resolveCatalogTemplate: opts.resolveCatalogTemplate }) };
  if (from.kind === 'catalog' && opts.resolveCatalogTemplate === undefined) {
    throw new CliError('This Adminium cannot read the templates list.', { hint: 'Give a template package file instead:  adminium new my-site --from ./template.tgz' });
  }
  let prepared: PreparedRemix;
  try {
    if (from.kind === 'file') {
      if (statSync(from.path).size > TEMPLATE_MAX_BYTES) throw new CliError(`${basename(from.path)} is larger than a template may be (${String(TEMPLATE_MAX_BYTES / 1024 / 1024)} MB).`);
      prepared = await readRemix({ kind: 'file', bytes: new Uint8Array(readFileSync(from.path)), label: basename(from.path) }, deps);
    } else {
      prepared = await readRemix({ kind: 'catalog', key: from.key, version: from.version }, deps);
    }
  } catch (error) {
    throw said(error);
  }
  for (const line of remixCardLines(prepared)) opts.io.out(line);
  if (!opts.yes) {
    if (!opts.io.isInteractive) throw new CliError('Remixing a template needs your yes.', { hint: 'Read what it does above, then pass --yes to remix it.' });
    if (!(await opts.io.confirm('Remix it?', true))) throw new CliCancelled();
  }
  const addOns: string[] = [];
  // An add-on runs on this server: asked one by one, and never by --yes.
  if (!opts.yes && opts.io.isInteractive) {
    for (const addOn of prepared.card.addOns) {
      opts.io.out(`  ${addOn.name} runs on this server with the template's site. Install it only if you trust ${addOn.publisher ?? prepared.card.template.author}.`);
      if (await opts.io.confirm(`Install ${addOn.name} too?`, false)) addOns.push(addOn.key);
    }
  }
  return { prepared, addOns, deps };
}

/** Write the remix into the new project, once it exists. The line that says what was made, credit and all. */
export async function writeAskedRemix(asked: Awaited<ReturnType<typeof askRemix>>): Promise<string> {
  const { prepared, addOns, deps } = asked;
  try {
    await writeRemix(prepared, { appKey: prepared.card.appKey, name: prepared.card.name, addOns }, deps);
  } catch (error) {
    throw said(error);
  }
  const { template } = prepared.card;
  const reviewed = template.reviewed ? '' : ' (not reviewed by Adminium)';
  const left = prepared.card.addOns.filter((addOn) => !addOns.includes(addOn.key)).map((addOn) => addOn.name);
  return `  Remixed ${template.name} ${template.version} by ${template.author}${reviewed} into apps/${prepared.card.appKey}/.${left.length === 0 ? '' : ` Left out: ${left.join(', ')}.`}`;
}
