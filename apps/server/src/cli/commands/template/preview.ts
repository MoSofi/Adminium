// SPDX-License-Identifier: AGPL-3.0-only
/**
 * `adminium template preview [folder]`: the template's site, published and
 * with its sample rows, on a throwaway Adminium on the loopback.
 *
 * It refuses where the host switched sites off (`ADMINIUM_EXPERIMENTAL_SITES`),
 * and the template must pass its review first: nothing a template may not
 * hold is ever installed.
 */

import { resolve } from 'node:path';

import { startTemplatePreview } from '../../../project/templates/preview-template.js';
import { readTemplateDir } from '../../../project/templates/template-folder.js';
import type { ThrowawayApp } from '../../../project/throwaway-app.js';
import { reviewTemplate } from '../../../templates/review.js';
import { parseFlags, type FlagSpecs } from '../../args.js';
import type { Command } from '../../command.js';
import { CliError, CliUsageError, EXIT_OK, EXIT_VALIDATION_FAILED } from '../../exit.js';
import { sitesOnIn } from '../new-from-template.js';
import { printReview, shown, templateFolder } from './shared.js';

const flags: FlagSpecs = {
  port: { type: 'string', placeholder: '<n>', describe: 'The loopback port', defaultDescription: 'a free one' },
  'add-ons': { type: 'string', placeholder: '<dir>', describe: 'A folder of add-on packages the template needs (<key>-<version>.tgz with .tgz.integrity)' },
};

/** Until Ctrl-C, or the command's signal. */
function untilStopped(signal: AbortSignal | undefined): Promise<void> {
  return new Promise<void>((done) => {
    const stop = () => {
      process.off('SIGINT', stop);
      process.off('SIGTERM', stop);
      signal?.removeEventListener('abort', stop);
      done();
    };
    process.once('SIGINT', stop);
    process.once('SIGTERM', stop);
    if (signal?.aborted === true) stop();
    else signal?.addEventListener('abort', stop, { once: true });
  });
}

export const templatePreviewCommand: Command = {
  name: 'preview',
  summary: "Show a template's site in your browser, as a remix of it would be",
  usage: 'adminium template preview [folder|name] [--port <n>] [--add-ons <dir>]',
  describe:
    'Reviews the folder, then starts a throwaway Adminium on 127.0.0.1 with an\n' +
    "empty SQLite database and sites on, installs the template's app with its\n" +
    'site published, and loads its sample rows. Nothing of yours is changed;\n' +
    'Ctrl-C ends it. Run it again to see a change. It refuses with\n' +
    'ADMINIUM_EXPERIMENTAL_SITES=off.',
  flags,

  async run(ctx) {
    const { io, deps, argv } = ctx;
    const { values, positionals } = parseFlags(argv, flags, 'template preview');
    if (!sitesOnIn(deps.env)) throw new CliError('Sites are switched off here, so a template has nothing to show.', { hint: 'Run it without ADMINIUM_EXPERIMENTAL_SITES=off.' });
    const port = typeof values['port'] === 'string' ? Number(values['port']) : 0;
    if (!Number.isInteger(port) || port < 0 || port > 65535) throw new CliUsageError('--port is a port number.', 'template preview');
    const folder = templateFolder(ctx, positionals[0], 'template preview');
    const { pkg } = readTemplateDir(folder);
    const review = await reviewTemplate(pkg, { profile: 'private' });
    if (review.verdict !== 'pass' || review.app === null) {
      printReview(io, review);
      io.err('Not shown: a template is shown only once nothing must be fixed (adminium template check lists it).');
      return EXIT_VALIDATION_FAILED;
    }
    io.out(`Starting ${String(review.app['key'])} ${String(review.app['version'])} from ${shown(deps.cwd, folder)}…`);
    let preview: ThrowawayApp;
    try {
      preview = await startTemplatePreview({
        pkg,
        app: review.app,
        addOnsDir: typeof values['add-ons'] === 'string' ? resolve(deps.cwd, values['add-ons']) : undefined,
        port,
        // The site is drawn by the dashboard build: the one this shell names, as `adminium start` takes it.
        staticRoot: deps.env['ADMINIUM_STATIC_ROOT'],
        openRuntime: deps.openRuntime,
        onStep: (text) => io.out(`✓ ${text}`),
      });
    } catch (error) {
      throw new CliError(error instanceof Error ? error.message : String(error));
    }
    io.out(`\nThe site, as a remix that publishes it would show it:\n  ${preview.customerUrl}\n\nCtrl-C ends it.`);
    try {
      await untilStopped(deps.signal);
    } finally {
      await preview.close();
    }
    return EXIT_OK;
  },
};
