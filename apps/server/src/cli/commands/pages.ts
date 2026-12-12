// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `adminium pages restore-v1 <install>`: write a landing pages install's
 * version 1 copies back to its pages.
 *
 * When an install's new version writes the site format, its stored pages are
 * moved to it, and each page's version 1 draft and published copy is kept
 * (`landing/move-pages.ts`). This puts them back, in one transaction, with the
 * dates the pages had: the way back for an install put on an older version of
 * its add-on. The copies are kept, so it can be run again.
 */
import { snapshotsRepo } from '@adminium/meta';

import { keepAddOnInstalls } from '../../apps/table-ref.js';
import { restoreLandingV1 } from '../../landing/move-pages.js';
import { parseFlags, stringFlag } from '../args.js';
import type { Command } from '../command.js';
import { CliError, CliUsageError, EXIT_OK } from '../exit.js';
import { loadCliEnv } from '../runtime.js';

export const pagesCommand: Command = {
  name: 'pages',
  summary: 'Put a landing pages install’s version 1 pages back',
  usage: 'adminium pages restore-v1 <install>',
  describe:
    'When a landing pages add-on’s new version moved its pages to the site\n' +
    'format, each page’s version 1 copy was kept. restore-v1 writes them back to\n' +
    'the install’s pages (its id, as Studio › Add-ons shows it), keeping their\n' +
    'dates: the way back for an install put on an older version of its add-on.',
  flags: {
    'data-dir': { type: 'string', placeholder: '<dir>', describe: 'Data directory' },
    'meta-url': { type: 'string', placeholder: '<dsn>', describe: 'Meta store DSN' },
  },

  async run({ io, deps, argv }) {
    const { values, positionals } = parseFlags(argv, pagesCommand.flags, pagesCommand.name);
    if (positionals[0] !== 'restore-v1' || positionals.length !== 2) throw new CliUsageError('Say which install: adminium pages restore-v1 <install>', pagesCommand.name);
    const installId = positionals[1]!;
    const dataDir = stringFlag(values['data-dir']);
    const metaUrl = stringFlag(values['meta-url']);
    const env = loadCliEnv(deps.env, { ...(dataDir === undefined ? {} : { dataDir }), ...(metaUrl === undefined ? {} : { metaUrl }) });
    const runtime = await deps.openRuntime(env);
    try {
      const meta = runtime.metaStore.meta;
      const installs = keepAddOnInstalls(meta, async (connectionId) => ((await snapshotsRepo(meta).latest(connectionId))?.schema as { tables: { id: string; name: string }[] } | undefined) ?? null);
      const done = await restoreLandingV1(
        { meta, installs: () => installs.fresh(), data: (connectionId) => runtime.manager.data(connectionId) as never },
        installId,
        { id: null, label: 'adminium pages restore-v1', kind: 'system' },
      );
      io.out(`✓ ${String(done.rows)} page(s) of ${installId} are back in version 1.`);
      if (done.missing.length > 0) io.out(`  Not there any more, so not written: ${done.missing.join(', ')}.`);
      return EXIT_OK;
    } catch (error) {
      throw new CliError(error instanceof Error ? error.message : String(error));
    } finally {
      await runtime.close();
    }
  },
};
