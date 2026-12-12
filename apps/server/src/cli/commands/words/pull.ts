// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `adminium words pull <language> [folder] --from <url>`: the words people
 * changed on a server, written into the package's own `translations/` files,
 * for its author to review and release.
 *
 * It reads the server's export of the package's words in that language
 * (`GET /api/v1/i18n/export/:locale?scope=`, with `ADMINIUM_API_KEY`) and
 * writes each into its part's file: a pulled word replaces the file's, every
 * other word of the file stays. A language the folder did not have is added,
 * and listed as partial until every word is there. The server is not changed.
 */
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { readDotEnv } from '../../../project/dotenv.js';
import { translationExportReply } from '../../../routes/i18n/schema.js';
import { TRANSLATIONS_DIR, fileTagOf, hasErrors, manifestWordKey, storeLocaleOf, type TranslationPart } from '../../../translations/folder.js';
import { parseFlags, stringFlag, type FlagSpecs } from '../../args.js';
import type { Command } from '../../command.js';
import { CliError, CliUsageError, EXIT_OK, EXIT_VALIDATION_FAILED } from '../../exit.js';
import type { CliDeps } from '../../runtime.js';
import { checkFolder, packageFolder, printProblems } from './shared.js';

const flags: FlagSpecs = {
  from: { type: 'string', placeholder: '<url>', describe: 'The server the words were changed on' },
  scope: { type: 'string', placeholder: '<scope>', describe: 'Whose words: app:<key> or addon:<key> (read from manifest.json when left out)' },
  install: { type: 'string', placeholder: '<key>', describe: "One install's words (shop~b); every install's by default" },
};

const TAG = /^[a-z]{2,3}(?:[-_][A-Z][a-z]{3})?(?:[-_](?:[A-Z]{2}|\d{3}))?$/;

/** The package's scope from its manifest: `app:<key>` or `addon:<key>`. */
function scopeOf(folder: string): string | null {
  const file = join(folder, 'manifest.json');
  if (!existsSync(file)) return null;
  try {
    const manifest = JSON.parse(readFileSync(file, 'utf8')) as { kind?: unknown; key?: unknown };
    if (typeof manifest.key !== 'string') return null;
    return manifest.kind === 'add-on' ? `addon:${manifest.key}` : `app:${manifest.key}`;
  } catch {
    return null;
  }
}

async function fetchWords(deps: CliDeps, from: string, key: string, locale: string, scope: string, install: string | undefined) {
  const doFetch = deps.fetch ?? fetch;
  const query = new URLSearchParams({ scope, ...(install === undefined ? {} : { install }) });
  const endpoint = `${from.replace(/\/+$/, '')}/api/v1/i18n/export/${encodeURIComponent(locale)}?${query.toString()}`;
  let response: Response;
  try {
    response = await doFetch(endpoint, { headers: { authorization: `Bearer ${key}`, accept: 'application/json' } });
  } catch (error) {
    throw new CliError(`Could not reach ${endpoint}: ${error instanceof Error ? error.message : String(error)}`);
  }
  if (response.status === 401) throw new CliError('The server did not accept ADMINIUM_API_KEY.', { hint: 'Check the key; it may have been revoked or have expired.' });
  if (response.status === 403) throw new CliError('ADMINIUM_API_KEY may not read the words.', { hint: 'Give the key a role with "Edit, import and export translations" (Admin has it).' });
  if (response.status === 404) throw new CliError(`${from} has no language ${locale}, or serves no Adminium.`);
  if (!response.ok) throw new CliError(`${endpoint} answered ${String(response.status)}.`);
  const parsed = translationExportReply.safeParse(await response.json().catch(() => null));
  if (!parsed.success) throw new CliError(`${endpoint} did not answer with the words of a package. Servers before this release export the core's words only.`);
  if (parsed.data.scope !== scope) throw new CliError(`${endpoint} answered with the words of ${parsed.data.scope}, not ${scope}.`);
  return parsed.data;
}

export const wordsPullCommand: Command = {
  name: 'pull',
  summary: "Write a server's changed words of a package into its translations/ files",
  usage: 'adminium words pull <language> [folder] --from <url> [--scope <scope>] [--install <key>]',
  describe:
    'Reads the words people changed on that server for this package in one\n' +
    'language and writes them into translations/<part>/<language>.json: a\n' +
    "pulled word replaces the file's, every other word stays. A new language is\n" +
    'added to index.json and listed as partial. Needs ADMINIUM_API_KEY (in the\n' +
    'environment or the folder\'s .env) with a role that may edit translations.',
  flags,

  async run({ io, deps, argv }) {
    const { values, positionals } = parseFlags(argv, flags, 'words pull');
    const language = positionals[0];
    if (language === undefined || !TAG.test(language)) throw new CliUsageError('Name the language to pull, as de-DE.', 'words pull');
    const from = stringFlag(values['from']);
    if (from === undefined) throw new CliUsageError('Name the server with --from <url>.', 'words pull');
    const folder = packageFolder(deps.cwd, positionals[1]);
    const scope = stringFlag(values['scope']) ?? scopeOf(folder);
    if (scope === null) throw new CliError('Whose words? This folder has no manifest.json to tell.', { hint: 'Say it with --scope app:<key> or --scope addon:<key>.' });
    const key = deps.env.ADMINIUM_API_KEY?.trim() || readDotEnv(folder)?.ADMINIUM_API_KEY?.trim() || '';
    if (key === '') {
      throw new CliError('words pull needs an API key for that server.', {
        hint: 'Create one in Studio → Settings → API keys, with a role that may edit translations, and set ADMINIUM_API_KEY=adm_sk_…',
      });
    }

    const before = await checkFolder(folder);
    if (before.folder === null) {
      printProblems(io, before.problems);
      throw new CliError(`${folder} has no ${TRANSLATIONS_DIR}/ folder a pull can write into.`, { hint: 'adminium words check says what it needs.' });
    }
    const { index, words } = before.folder;
    const tag = fileTagOf(language);
    const reply = await fetchWords(deps, from, key, storeLocaleOf(language), scope, stringFlag(values['install']));

    const indexFile = join(folder, TRANSLATIONS_DIR, 'index.json');
    const indexJson = JSON.parse(readFileSync(indexFile, 'utf8')) as Record<string, unknown>;
    let wrote = 0;
    for (const [part, entries] of Object.entries(reply.entries)) {
      if (!(index.parts as readonly string[]).includes(part)) {
        io.err(`Skipped ${String(Object.keys(entries).length)} word(s) of "${part}": index.json has no such part.`);
        continue;
      }
      const english: ReadonlyMap<string, string> = words.get(part as TranslationPart)?.get(index.english) ?? new Map<string, string>();
      // A long manifest label is filed on the server by its start and a hash: find its English.
      const byStoreKey: Map<string, string> = new Map([...english.keys()].map((one) => [part === 'manifest' ? manifestWordKey(one) : one, one] as const));
      const file = join(folder, TRANSLATIONS_DIR, part, `${tag}.json`);
      const own = existsSync(file) ? (JSON.parse(readFileSync(file, 'utf8')) as Record<string, string>) : {};
      let here = 0;
      for (const [storeKey, text] of Object.entries(entries)) {
        const fileKey = byStoreKey.get(storeKey);
        if (fileKey === undefined) {
          io.err(`Skipped "${storeKey}" in ${part}: the English has no such word any more.`);
          continue;
        }
        own[fileKey] = text;
        here += 1;
      }
      if (here === 0) continue;
      // The English's order, then anything else the file had.
      const ordered: Record<string, string> = {};
      for (const one of english.keys()) if (one in own) ordered[one] = own[one]!;
      for (const [one, text] of Object.entries(own)) if (!(one in ordered)) ordered[one] = text;
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(file, `${JSON.stringify(ordered, null, 2)}\n`);
      io.out(`Wrote ${String(here)} word(s) into ${TRANSLATIONS_DIR}/${part}/${tag}.json.`);
      wrote += here;
    }

    if (!index.languages.includes(tag) && wrote > 0) {
      indexJson['languages'] = [...index.languages, tag];
      indexJson['partial'] = [...index.partial, tag];
      for (const part of index.parts) {
        const file = join(folder, TRANSLATIONS_DIR, part, `${tag}.json`);
        if (!existsSync(file)) writeFileSync(file, '{}\n');
      }
      writeFileSync(indexFile, `${JSON.stringify(indexJson, null, 2)}\n`);
      io.out(`Added ${tag} to index.json, as partial.`);
    }
    if (wrote === 0) io.out(`${from} has no changed ${tag} words of ${scope}.`);

    const after = await checkFolder(folder);
    const errors = after.problems.filter((problem) => problem.level === 'error');
    if (errors.length > 0) {
      printProblems(io, errors);
      io.out('The pulled words need fixing before the package is released: adminium words check lists the rest.');
      return EXIT_VALIDATION_FAILED;
    }
    if (hasErrors(before.problems)) io.out('The folder had errors before the pull; it has none now.');
    return EXIT_OK;
  },
};
