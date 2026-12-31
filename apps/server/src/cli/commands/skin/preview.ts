// SPDX-License-Identifier: MIT
/**
 * `adminium skin preview`: the released app, with its sample data, wearing a
 * skin folder, on a throwaway Adminium on the loopback.
 */

import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

import { readPackageFile, releasedApp, demoAddOns, type ReleasedApp } from '../../../project/skins/released-app.js';
import { startSkinPreview } from '../../../project/skins/preview-skin.js';
import { contractOfApp } from '../../../project/skins/skin-folder.js';
import { parseFlags, type FlagSpecs } from '../../args.js';
import type { Command } from '../../command.js';
import { CliError, CliUsageError, EXIT_OK, EXIT_VALIDATION_FAILED } from '../../exit.js';

const flags: FlagSpecs = {
  app: { type: 'string', placeholder: '<key>', describe: "The app the skin is for (default: skin.json's of.app)" },
  version: { type: 'string', placeholder: '<x.y.z>', describe: 'The released version to preview on (default: the one the marketplace offers)' },
  package: { type: 'string', placeholder: '<file.tgz>', describe: 'A released app package already on disk, in place of a download' },
  'add-ons': { type: 'string', placeholder: '<dir>', describe: 'A folder of add-on packages the app needs (<key>-<version>.tgz with .tgz.integrity)' },
  currency: { type: 'string', placeholder: '<code>', describe: 'The currency the shop shows its prices in, GBP for example', defaultDescription: "the sample data's own, or none" },
  port: { type: 'string', placeholder: '<n>', describe: 'The loopback port', defaultDescription: 'a free one' },
  path: { type: 'string', multiple: true, placeholder: '<path>', describe: 'A customer page to review or shoot, under the customer side (repeat it)', defaultDescription: '/' },
  review: { type: 'boolean', describe: "Open each page in Chromium and run the kit's rendered review, then stop" },
  shots: { type: 'string', placeholder: '<dir>', describe: 'Write a phone and a desktop shot of each page, light and dark, then stop' },
  json: { type: 'boolean', describe: 'With --review: print the findings as JSON' },
};

export const skinPreviewCommand: Command = {
  name: 'preview',
  summary: 'Show a skin folder on the released app, in your browser',
  usage: 'adminium skin preview [folder] [--app <key>] [--package <file>] [--currency <code>] [--port <n>] [--review] [--shots <dir>] [--path <p>…]',
  describe:
    'Starts a throwaway Adminium on 127.0.0.1 with an empty SQLite database,\n' +
    "installs the app's released package (downloaded from downloads.adminium.dev\n" +
    'and checked against the marketplace, or --package), loads its sample data,\n' +
    'and wears the folder as its skin. The folder is read again on every request:\n' +
    'save, then reload the page. Nothing of yours is changed; Ctrl-C ends it.\n' +
    "With --review or --shots it opens each --path in Chromium (Playwright must\n" +
    'be installed), reviews or photographs it, and stops.',
  flags,

  async run({ io, deps, argv }) {
    const { values, positionals } = parseFlags(argv, flags, 'skin preview');
    const folder = resolve(deps.cwd, positionals[0] ?? '.');
    let skin: { of?: { app?: unknown } };
    try {
      skin = JSON.parse(readFileSync(join(folder, 'skin.json'), 'utf8')) as typeof skin;
    } catch {
      throw new CliUsageError(`${folder} holds no readable skin.json.`, 'skin preview');
    }
    const key = typeof values['app'] === 'string' ? values['app'] : typeof skin.of?.app === 'string' ? skin.of.app : null;
    if (key === null) throw new CliUsageError('Which app is it for? Pass --app <key>.', 'skin preview');
    let app: ReleasedApp;
    let addOnsDir = typeof values['add-ons'] === 'string' ? resolve(deps.cwd, values['add-ons']) : undefined;
    try {
      app = typeof values['package'] === 'string' ? readPackageFile(resolve(deps.cwd, values['package'])) : await releasedApp(key, typeof values['version'] === 'string' ? values['version'] : null);
      // The add-ons a released app requires (and those it suggests, for the demo) come from the marketplace too, checked the same way.
      if (addOnsDir === undefined) addOnsDir = await demoAddOns(app, mkdtempSync(join(tmpdir(), 'adminium-skin-add-ons-')));
    } catch (error) {
      throw new CliError(error instanceof Error ? error.message : String(error));
    }
    if (app.key !== key) throw new CliUsageError(`The package is ${app.key}, the skin is for ${key}.`, 'skin preview');
    const port = typeof values['port'] === 'string' ? Number(values['port']) : 0;
    if (!Number.isInteger(port) || port < 0 || port > 65535) throw new CliUsageError('--port is a port number.', 'skin preview');
    const currency = typeof values['currency'] === 'string' ? values['currency'].toUpperCase() : undefined;
    if (currency !== undefined && !/^[A-Z]{3}$/.test(currency)) throw new CliUsageError('--currency is a code of three letters, such as GBP.', 'skin preview');
    io.out(`Starting ${key} ${app.version} (${app.from})…`);
    let preview: Awaited<ReturnType<typeof startSkinPreview>>;
    try {
      preview = await startSkinPreview({ app, folder, port, ...(currency === undefined ? {} : { currency }), ...(addOnsDir === undefined ? {} : { addOnsDir }), onStep: (text) => io.out(`✓ ${text}`) });
    } catch (error) {
      throw new CliError(error instanceof Error ? error.message : String(error));
    }
    const paths = (Array.isArray(values['path']) ? (values['path'] as string[]) : ['/']).map((p) => p.replace(/^\/+/, ''));
    const review = values['review'] === true;
    const shots = typeof values['shots'] === 'string' ? resolve(deps.cwd, values['shots']) : null;
    if (!review && shots === null) {
      io.out(`\nThe shop, wearing ${folder}:\n  ${preview.customerUrl}\n\nSave a file, then reload. Ctrl-C ends it.`);
      await new Promise<void>((done) => {
        const stop = () => done();
        process.once('SIGINT', stop);
        process.once('SIGTERM', stop);
      });
      await preview.close();
      return EXIT_OK;
    }
    try {
      const { runSkinPages } = await import('../../../project/skins/review-pages.js');
      const { hostStandIns } = await import('@adminium/skin-kit/testing');
      const result = await runSkinPages({ customerUrl: preview.customerUrl, paths, review, shots, standIns: hostStandIns(contractOfApp(app)) });
      if (shots !== null) {
        mkdirSync(shots, { recursive: true });
        for (const shot of result.shots) writeFileSync(join(shots, shot.name), shot.png);
        io.out(`✓ ${String(result.shots.length)} shot(s) in ${shots}`);
      }
      if (review) {
        if (values['json'] === true) io.out(JSON.stringify({ ok: result.findings.every((f) => f.level !== 'must-fix'), findings: result.findings }, null, 2));
        else {
          for (const f of result.findings) io.out(`${f.level === 'must-fix' ? '✗' : f.level === 'should-fix' ? '!' : '·'} ${f.where}: ${f.words}`);
          io.out(result.findings.length === 0 ? '✓ Nothing to fix on the drawn pages.' : `${String(result.findings.filter((f) => f.level === 'must-fix').length)} must-fix, ${String(result.findings.filter((f) => f.level === 'should-fix').length)} should-fix.`);
        }
        return result.findings.some((f) => f.level === 'must-fix') ? EXIT_VALIDATION_FAILED : EXIT_OK;
      }
      return EXIT_OK;
    } finally {
      await preview.close();
    }
  },
};
