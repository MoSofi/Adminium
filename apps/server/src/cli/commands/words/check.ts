// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `adminium words check [folder]`: the server's own reading of a package's
 * `translations/` folder, run where the package is written. A server uses a
 * package's words only when this finds no error, and `adminium app pack`
 * packs no folder with one.
 */
import { TRANSLATIONS_DIR, TRANSLATIONS_FORMAT, hasErrors } from '../../../translations/folder.js';
import { parseFlags, type FlagSpecs } from '../../args.js';
import type { Command } from '../../command.js';
import { CliError, EXIT_OK, EXIT_VALIDATION_FAILED } from '../../exit.js';
import { checkFolder, packageFolder, printProblems } from './shared.js';

const flags: FlagSpecs = {
  json: { type: 'boolean', describe: 'Print what was found as JSON' },
};

export const wordsCheckCommand: Command = {
  name: 'check',
  summary: "Check a package's translations/ folder",
  usage: 'adminium words check [folder] [--json]',
  describe:
    `Reads translations/index.json (${TRANSLATIONS_FORMAT}) and every part in every\n` +
    'language it lists, as a server reads them at install: the keys (dotted, at\n' +
    'most 120 characters, no two differing only by case), each language against\n' +
    "the English (no key the English lacks, every word unless it is partial,\n" +
    'placeholders, plural forms in the folder\'s own form). Exits 2 on an error.',
  flags,

  async run({ io, deps, argv }) {
    const { values, positionals } = parseFlags(argv, flags, 'words check');
    const folder = packageFolder(deps.cwd, positionals[0]);
    const result = await checkFolder(folder);
    if (result.folder === null && result.problems.length === 0) {
      throw new CliError(`${folder} has no ${TRANSLATIONS_DIR}/index.json.`, { hint: 'Run it in the package folder, or name the folder.' });
    }
    const failed = hasErrors(result.problems);
    if (values['json'] === true) {
      io.out(JSON.stringify({ ok: !failed, languages: result.folder?.index.languages ?? [], problems: result.problems }, null, 2));
      return failed ? EXIT_VALIDATION_FAILED : EXIT_OK;
    }
    printProblems(io, result.problems);
    const errors = result.problems.filter((problem) => problem.level === 'error').length;
    const warnings = result.problems.length - errors;
    if (failed) {
      io.out(`${String(errors)} error(s), ${String(warnings)} warning(s).`);
      return EXIT_VALIDATION_FAILED;
    }
    const index = result.folder!.index;
    const words = [...result.folder!.words.values()].reduce((sum, byTag) => sum + (byTag.get(index.english)?.size ?? 0), 0);
    io.out(
      `✓ ${String(words)} English word(s) in ${index.parts.join(', ')}; ${String(index.languages.length)} language(s)` +
        `${index.partial.length === 0 ? '' : ` (partial: ${index.partial.join(', ')})`}; ${String(warnings)} warning(s).`,
    );
    return EXIT_OK;
  },
};
