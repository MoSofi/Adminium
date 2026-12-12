// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `adminium template new <app> [folder]`: a template folder made from a site
 * app of the project (`templates/<app>/` by default). The app's parts, its
 * site's working copy and faces, its sample rows and its pictures are copied
 * as files (never a row of a database, nothing that runs, not the published
 * copy), beside the template's own manifest: an add-on in the `template`
 * category, the author's own, MIT. What was left out is said, and the folder
 * is reviewed once.
 *
 * `--from <template>` starts from another template: a catalog key
 * (`<key>@<version>`, or the version the catalog lists), or a template file.
 * It is remixed into a new site app of the project first, after the person's
 * yes to what it will show, take in and send, and the template folder is
 * made from that app.
 */

import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';

import { MANIFEST_FILE, MANIFEST_PARTS_DIR, appDir, appPath } from '../../../project/apps/read-app.js';
import { carries, FIRST_VERSION, templateManifest, TEMPLATES_DIR, writeTemplateDir } from '../../../project/templates/template-folder.js';
import { readTemplateFolder } from '../../../templates/pack.js';
import { reviewTemplate, TEMPLATE_PICTURES, TEMPLATE_SEEDS, templatePublisherFor } from '../../../templates/review.js';
import { APP_VERSION } from '../../../version.js';
import { parseFlags, type FlagSpecs } from '../../args.js';
import type { Command, CommandContext } from '../../command.js';
import { CliError, CliUsageError, EXIT_OK } from '../../exit.js';
import { findProject } from '../../../project/locate.js';
import { catalogNotHere, remixNotHere, type RemixCard, type TemplateSource } from './seams.js';
import { shown } from './shared.js';

const flags: FlagSpecs = {
  from: { type: 'string', placeholder: '<key|file>', describe: 'Start from another template: a catalog key (key@version for one version) or a template file' },
  key: { type: 'string', placeholder: '<key>', describe: "The template's key", defaultDescription: 'template-<app>' },
  name: { type: 'string', placeholder: '<text>', describe: "The template's name", defaultDescription: "the app's name" },
  author: { type: 'string', placeholder: '<text>', describe: 'Who makes it ("Adminium" for Adminium\'s own templates)' },
  version: { type: 'string', placeholder: '<x.y.z>', describe: "The template's version", defaultDescription: FIRST_VERSION },
  yes: { type: 'boolean', describe: 'With --from: make the remix without asking' },
};

const KEY = /^[a-z][a-z0-9-]{1,79}$/;
const SEMVER = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;

type Json = Record<string, unknown>;
const isRecord = (value: unknown): value is Json => value !== null && typeof value === 'object' && !Array.isArray(value);
const text = (value: unknown): string | null => (typeof value === 'string' && value.trim() !== '' ? value.trim() : null);

/**
 * The publisher a template by `author` carries, refused with the check's own words when the name only looks like
 * Adminium's: "Adminium" exactly is Adminium's publisher, as the catalog's templates carry it.
 */
function authorPublisher(author: string, from: string): void {
  try {
    templatePublisherFor(author);
  } catch (error) {
    throw new CliUsageError(`${from}: ${error instanceof Error ? error.message : String(error)}. Choose another name.`, 'template new');
  }
}

/** The card, in plain words: what the remix will show anyone, take in and send, before anything is written. */
function printCard(io: CommandContext['io'], card: RemixCard): void {
  const t = card.template;
  io.out(`${t.name} ${t.version} by ${t.author}${t.reviewed ? ', reviewed by Adminium' : `, from ${t.file ?? 'a file'}: not reviewed by Adminium`}`);
  io.out(`It becomes your app "${card.name}" (${card.appKey}). Its site, once you publish it:`);
  io.out(card.shows.length === 0 ? '  shows anyone no rows' : `  shows anyone: ${card.shows.map((one) => `${one.table} (${one.columns.join(', ')})`).join('; ')}`);
  io.out(card.takes.length === 0 ? '  takes nothing in' : `  takes in: ${card.takes.map((one) => `${one.table} (${one.columns.join(', ')})`).join('; ')}`);
  io.out(card.sends.length === 0 ? '  sends no mail' : `  mails your staff from: ${card.sends.map((one) => one.rule).join(', ')}`);
  if (card.addOns.length > 0) io.out(`  needs: ${card.addOns.map((one) => `${one.name} (${one.key})`).join(', ')}`);
  io.out(`  brings ${String(card.sampleRows)} made-up sample row(s)`);
}

/** What `--from` names: a file that exists, or a catalog key with its version (asked of the catalog when not given). */
async function sourceOf(ctx: CommandContext, from: string): Promise<TemplateSource> {
  const file = resolve(ctx.deps.cwd, from);
  if (existsSync(file) && statSync(file).isFile()) return { kind: 'file', bytes: new Uint8Array(readFileSync(file)), label: basename(file) };
  if (from.includes('/') || from.endsWith('.tgz')) throw new CliUsageError(`There is no template file ${file}.`, 'template new');
  const [key = '', version] = from.split('@');
  if (!KEY.test(key) || (version !== undefined && !SEMVER.test(version))) throw new CliUsageError(`--from takes a catalog key (key or key@x.y.z) or a template file, not "${from}".`, 'template new');
  if (version !== undefined) return { kind: 'catalog', key, version };
  const catalog = await (ctx.deps.fetchTemplates ?? catalogNotHere)();
  if (!catalog.open) throw new CliError('The templates catalog is not open on this server yet, so it can\'t say which version to start from.', { hint: `Name one: --from ${key}@<x.y.z>, or a template file.` });
  const listed = catalog.templates.find((one) => one.key === key);
  if (listed === undefined) throw new CliError(`The templates catalog lists no "${key}".`, { hint: 'See what it lists with  adminium template list' });
  return { kind: 'catalog', key, version: listed.version };
}

export const templateNewCommand: Command = {
  name: 'new',
  summary: 'Make a template folder from a site app of this project',
  usage: 'adminium template new <app> [folder] [--from <key|file>] [--key <key>] [--name <text>] [--author <text>] [--version <x.y.z>] [--yes]',
  describe:
    "Copies the site app's parts, its site, sample rows and pictures into a\n" +
    "template folder (default: templates/<app>), with the template's own\n" +
    'manifest, and reviews it once. Files only: no row of a database, nothing\n' +
    'that runs, not the published copy. The folder is a copy: make a new one\n' +
    'when the app has changed. --from starts from another template: it is\n' +
    'remixed into a new site app first (named <app>, or after the template),\n' +
    'after your yes to what its site will show, take in and send.',
  flags,

  async run(ctx) {
    const { io, deps, argv } = ctx;
    const { values, positionals } = parseFlags(argv, flags, 'template new');
    const project = findProject(deps.cwd, deps.env);
    if (project === null) throw new CliError('adminium template new runs inside a project, and this folder is not in one.', { hint: 'Create one with  adminium new <name>' });
    const { root } = project;
    const from = typeof values['from'] === 'string' ? values['from'] : null;
    const remix = deps.remixTemplate ?? remixNotHere;
    // Plainly, before anything is asked or read: without the remix, nothing starts from a template.
    if (from !== null && remix === remixNotHere) await remixNotHere({ kind: 'catalog', key: '', version: '' }, root);
    let app = positionals[0];
    if (app === undefined && from === null) throw new CliUsageError('Which site app? adminium template new <app>.', 'template new');
    if (app !== undefined && !KEY.test(app)) throw new CliUsageError(`"${app}" is not an app key.`, 'template new');
    const target = (key: string) => (positionals[1] === undefined ? join(root, TEMPLATES_DIR, key) : resolve(deps.cwd, positionals[1]));
    const empty = (folder: string) => !existsSync(folder) || readdirSync(folder).length === 0;
    if (app !== undefined && !empty(target(app))) throw new CliUsageError(`${shown(deps.cwd, target(app))} is not empty.`, 'template new');
    const version = typeof values['version'] === 'string' ? values['version'] : FIRST_VERSION;
    if (!SEMVER.test(version)) throw new CliUsageError(`--version takes x.y.z, not "${version}".`, 'template new');
    // The check's own rule, before anything is written: only Adminium publishes as Adminium.
    const authorFlag = text(values['author']);
    if (authorFlag !== null) authorPublisher(authorFlag, '--author');

    if (from !== null) {
      const source = await sourceOf(ctx, from);
      let prepared: Awaited<ReturnType<typeof remix>>;
      try {
        prepared = await remix(source, root);
      } catch (error) {
        if (error instanceof CliError) throw error;
        const findings = isRecord(error) && Array.isArray(error['findings']) ? (error['findings'] as { level?: string; where?: string; words?: string }[]) : [];
        throw new CliError(error instanceof Error ? error.message : String(error), findings.length === 0 ? {} : { hint: findings.map((f) => `${f.level === 'must-fix' ? '✗' : '!'} ${f.where ?? ''}: ${f.words ?? ''}`).join('\n') });
      }
      const card = prepared.card;
      const appKey = app ?? card.appKey;
      if (app === undefined && !empty(target(appKey))) throw new CliUsageError(`${shown(deps.cwd, target(appKey))} is not empty.`, 'template new');
      printCard(io, { ...card, appKey });
      const yes = values['yes'] === true ? true : io.isInteractive ? await io.confirm('Make this remix?', false) : null;
      if (yes === null) throw new CliUsageError('Nothing was written: pass --yes to make the remix without being asked.', 'template new');
      if (!yes) {
        io.out('Nothing was written.');
        return EXIT_OK;
      }
      try {
        await prepared.write({ appKey, name: card.name, addOns: card.addOns.map((one) => one.key) });
      } catch (error) {
        throw new CliError(error instanceof Error ? error.message : String(error));
      }
      io.out(`✓ The remix is your app ${appKey}: ${appPath(appKey)}`);
      app = appKey;
    }
    if (app === undefined) throw new CliUsageError('Which site app? adminium template new <app>.', 'template new');

    // The app: a site, written as parts.
    const dir = appDir(root, app);
    if (!existsSync(dir)) throw new CliError(`There is no app "${app}" in this project (${appPath(app)}).`);
    if (!existsSync(join(dir, 'site', 'site.json'))) throw new CliError(`${appPath(app)} is not a site: it has no site/site.json.`, { hint: 'A template is made from a site app: start one in the Designer.' });
    if (!existsSync(join(dir, MANIFEST_PARTS_DIR, 'app.json'))) {
      throw new CliError(`${appPath(app)} keeps its manifest in one ${MANIFEST_FILE}; a template carries it as parts.`, { hint: `Write it as parts with  adminium app check ${app} --split` });
    }
    let appJson: Json = {};
    try {
      const parsed = JSON.parse(readFileSync(join(dir, MANIFEST_PARTS_DIR, 'app.json'), 'utf8')) as unknown;
      if (isRecord(parsed)) appJson = parsed;
    } catch {
      // The review says what is wrong with it.
    }
    const key = typeof values['key'] === 'string' ? values['key'] : `template-${app}`;
    if (!KEY.test(key)) throw new CliUsageError(`"${key}" can't be a template's key: lower-case letters, digits and -, at most 80. Pass --key.`, 'template new');
    const name = text(values['name']) ?? text(appJson['name']) ?? app;
    const publisher = isRecord(appJson['publisher']) ? text(appJson['publisher']['name']) : null;
    const description = isRecord(appJson['description']) ? text(appJson['description']['fallback']) : null;
    const compatibility = isRecord(appJson['compatibility']) ? text(appJson['compatibility']['minAdminiumVersion']) : null;

    const { pkg, left } = readTemplateFolder(dir, null);
    const author = authorFlag ?? publisher ?? 'You';
    authorPublisher(author, `${appPath(app)}'s publisher`);
    const manifest = templateManifest({
      key,
      name,
      version,
      author,
      description: description ?? `${name}: a site to start from.`,
      minAdminiumVersion: compatibility ?? APP_VERSION,
      seeds: carries(pkg, TEMPLATE_SEEDS),
      pictures: carries(pkg, TEMPLATE_PICTURES),
    });
    const folder = target(app);
    writeTemplateDir(folder, { manifest, files: pkg.files });
    io.out(`✓ ${shown(deps.cwd, folder)}: the template ${key} ${version}, ${String(pkg.files.size + 1)} files from ${appPath(app)}`);
    if (left.length > 0) io.out(`· Not copied (a template never carries them): ${left.join(', ')}`);
    const review = await reviewTemplate({ manifest, files: pkg.files }, { profile: 'private' });
    const mustFix = review.findings.filter((f) => f.level === 'must-fix').length;
    io.out(mustFix === 0 ? `✓ Nothing must be fixed. Next:  adminium template preview ${shown(deps.cwd, folder)}` : `${String(mustFix)} thing(s) must be fixed: adminium template check ${shown(deps.cwd, folder)}  lists them.`);
    return EXIT_OK;
  },
};
