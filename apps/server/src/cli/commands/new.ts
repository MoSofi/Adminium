// SPDX-License-Identifier: MIT
/**
 * `adminium new [name]` — create a project folder, or turn the current folder
 * into one.
 *
 * With a name, the folder must not exist yet, or be empty. Without one (or
 * with `.`), the current folder becomes the project. There, nothing that
 * exists is overwritten: missing files are added, `package.json` and
 * `.gitignore` are added to, and everything else is left alone. It refuses
 * the home folder and the filesystem root, which are never projects.
 *
 * A folder that already holds an Adminium instance in `data/` keeps it, and
 * `--import <folder>` copies one in first (`~/.adminium` after `adminium
 * try`, say). Its secret is the one thing that must not be replaced, so a new
 * one is only generated when there is no instance to protect. The instance's
 * connections become the project's databases, and its pages and schema
 * customizations are written as files (`project/adopt.ts`).
 */

import { randomBytes } from 'node:crypto';
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, isAbsolute, join, parse as parsePath, relative, resolve, sep } from 'node:path';

import { outsideSendsRepo } from '@adminium/meta';

import { parseDsn } from '../../connections/dsn.js';
import { copyHtmlSiteInto, pageAtTop, HTML_SITES_DIR, snapshotHtmlSite, htmlSiteNameOf, writeHtmlSiteNote } from '../../designer/html-import/folder.js';
import { adoptConnections, expandFolder, holdsInstance, importInstance, writeConfig } from '../../project/adopt.js';
import { addToDotEnv, oneLine, readDotEnv } from '../../project/dotenv.js';
import { diskFileStore } from '../../project/file-store.js';
import { configFileIn } from '../../project/locate.js';
import { pullProject } from '../../project/reconcile.js';
import {
  installCommand,
  isPackageManager,
  PACKAGE_MANAGERS,
  runScript,
  type PackageManager,
} from '../../project/package-manager.js';
import { writeInstallStamp } from '../../project/install-stamp.js';
import { wholeInstallArgs } from '../../project/install.js';
import { desktopPrograms, gitProgram, namedPackageManager, packageManagerProgram } from '../../project/programs.js';
import { addScreenPackagesTo, applyStarterLock } from '../../project/starter-lock.js';
import { createSampleDatabase } from '../../project/sample.js';
import { scaffoldProject } from '../../project/scaffold.js';
import { APP_VERSION } from '../../version.js';
import { boolFlag, parseFlags, stringFlag } from '../args.js';
import { askRemix, sitesOnIn, templateFrom, writeAskedRemix } from './new-from-template.js';
import type { Command } from '../command.js';
import { tildify } from '../data-dir.js';
import { CliError, CliUsageError, EXIT_ERROR, EXIT_OK } from '../exit.js';
import { CliCancelled, type CliIo } from '../io.js';
import { KEPT_SECRET_FILE, readKeptSecret } from '../kept-secret.js';
import { readyMetaStore } from '../project-store.js';
import { loadCliEnv, runProcess as defaultRunProcess, type CliDeps, type RunProcess } from '../runtime.js';

/** The sample database, relative to the project. */
export const SAMPLE_DATABASE = join('data', 'sample.sqlite');
const SAMPLE_URL = 'sqlite:./data/sample.sqlite';

/** npm's rules for an unscoped package name, which is also a safe folder name. */
const NAME_PATTERN = /^[a-z0-9-~][a-z0-9-._~]*$/;

/** Why `name` cannot name a project, or null when it can. */
export function projectNameProblem(name: string): string | null {
  if (name.length > 214) return 'it is longer than 214 characters';
  if (name === 'node_modules' || name === 'favicon.ico') return 'that name is reserved';
  if (!NAME_PATTERN.test(name)) {
    return 'use lowercase letters, digits, "-", "." or "_", starting with a letter or digit';
  }
  return null;
}

/** A valid package name made from a folder name. */
export function packageNameFor(folder: string): string {
  const name = folder
    .toLowerCase()
    .replace(/[^a-z0-9-._~]+/g, '-')
    .replace(/^[._]+/, '')
    .replace(/-+$/, '')
    .slice(0, 214);
  return name === '' || projectNameProblem(name) !== null ? 'adminium-project' : name;
}

/** Whether a --from value reads as a folder: a path's marks, or a folder that is there. */
function looksLikePath(value: string, cwd: string): boolean {
  return isAbsolute(value) || /[\\/]/.test(value) || value.startsWith('.') || value.startsWith('~') || existsSync(resolve(cwd, value));
}

function isEmptyFolder(dir: string): boolean {
  return !existsSync(dir) || readdirSync(dir).filter((entry) => entry !== '.DS_Store').length === 0;
}

/** Folders that are never a project. */
function refusal(dir: string, home: string): string | null {
  if (dir === parsePath(dir).root) return 'The filesystem root cannot be a project.';
  if (home !== '' && dir === resolve(home)) return 'Your home folder cannot be a project.';
  return null;
}

/** `file:<absolute path>` for a tarball or folder path; anything else as given. */
export function adminiumSpec(value: string, cwd: string): string {
  const path = value.startsWith('file:') ? value.slice('file:'.length) : value;
  const looksLikePath =
    value.startsWith('file:') || /\.(tgz|tar\.gz)$/.test(value) || /^(\.{1,2}[\\/]|[\\/])/.test(value);
  return looksLikePath ? `file:${resolve(cwd, path)}` : value;
}

type DatabaseChoice = { kind: 'url'; url: string } | { kind: 'sample' } | { kind: 'later' };

function dsnProblem(url: string): string | null {
  try {
    parseDsn(url);
    return null;
  } catch (error) {
    return error instanceof Error ? error.message : String(error);
  }
}

async function chooseDatabase(io: CliIo): Promise<DatabaseChoice> {
  const choice = await io.select('Which database should the admin be built from?', [
    { label: 'The sample database', hint: 'a small demo company, in SQLite' },
    { label: 'My own database', hint: 'a Postgres, MySQL or SQLite URL' },
    { label: 'Decide later', hint: 'set DATABASE_URL in .env' },
  ]);
  if (choice === 0) return { kind: 'sample' };
  if (choice === 2) return { kind: 'later' };
  const url = await io.ask('Database URL', {
    hint: 'postgres://user:password@localhost:5432/shop',
    validate: (answer) => (answer.trim() === '' ? 'Enter a URL.' : dsnProblem(answer.trim())),
  });
  return { kind: 'url', url: url.trim() };
}

/**
 * Make the instance in `root/data` this project's: bring its tables up to
 * date, give its connections keys, name them in `adminium.config.ts` and
 * `.env`, and write its pages and schema customizations as files.
 */
async function adoptInstance(root: string, secret: string, deps: CliDeps, io: CliIo, copied: boolean): Promise<void> {
  const env = loadCliEnv({
    ...deps.env,
    ADMINIUM_SECRET: secret,
    ADMINIUM_DATA_DIR: join(root, 'data'),
    // The instance is the one in data/, whatever the shell points at.
    ADMINIUM_META_URL: undefined,
  });
  const runtime = await deps.openRuntime(env);
  try {
    await readyMetaStore({ runtime, env, io, migrate: true });
    // The one it was copied from may go on: only one of the two may send to the books.
    if (copied) await outsideSendsRepo(runtime.metaStore.meta).copiedHere(Date.now());
    let adopted: Awaited<ReturnType<typeof adoptConnections>>;
    try {
      adopted = await adoptConnections(runtime.manager);
    } catch (error) {
      throw new CliError(error instanceof Error ? error.message : String(error));
    }
    if (adopted.length > 0) {
      writeConfig(root, adopted);
      addToDotEnv(
        root,
        adopted.map((database) => ({
          key: database.envVar,
          value: '',
          comment: [`"${database.key}" (${oneLine(database.name)}) is stored in data/ already; set this to replace its URL.`],
        })),
      );
      io.out(`The project's databases: ${adopted.map((database) => `${database.key} (${database.name})`).join(', ')}.`);
    }
    const pulled = await pullProject({ meta: runtime.metaStore.meta, store: diskFileStore(root) });
    io.out(`Wrote ${String(pulled.written.length)} page and schema file(s) from the instance.`);
    for (const page of pulled.outside) io.err(`Left out page "${page.slug}": ${page.reason}.`);
  } finally {
    await runtime.close();
  }
}

function initGit(root: string, run: RunProcess, io: CliIo, git: string | null): void {
  // No git to use (the desktop app found none): the project is made without a repository, as with --no-git.
  if (git === null) return;
  if (run(git, ['--version'], { cwd: root }).status !== 0) return;
  const inside = run(git, ['rev-parse', '--is-inside-work-tree'], { cwd: root });
  if (inside.status === 0 && inside.stdout.trim() === 'true') return;
  if (run(git, ['init', '--quiet'], { cwd: root }).status === 0) {
    io.out('Started a git repository.');
  }
}

export const newCommand: Command = {
  name: 'new',
  summary: 'Create a project folder, or make this folder one',
  usage: 'adminium new [name] [--database <url> | --sample] [--yes]',
  describe:
    'Creates <name>/ with an Adminium project in it, installs its dependencies\n' +
    'and prints how to start it. Without a name, the current folder becomes the\n' +
    'project: missing files are added, package.json and .gitignore are added to,\n' +
    'and nothing that exists is changed.',
  flags: {
    database: {
      type: 'string',
      placeholder: '<url>',
      describe: 'The database the admin is built from (written to .env)',
    },
    sample: { type: 'boolean', describe: 'Create and use a sample SQLite database' },
    yes: { type: 'boolean', short: 'y', describe: 'Answer every question with its default' },
    'no-install': { type: 'boolean', describe: 'Do not install dependencies' },
    'no-git': { type: 'boolean', describe: 'Do not start a git repository' },
    'package-manager': {
      type: 'string',
      placeholder: '<name>',
      describe: `${PACKAGE_MANAGERS.join(', ')}`,
      defaultDescription: 'the one running this command',
    },
    import: {
      type: 'string',
      placeholder: '<folder>',
      describe: 'Copy the instance in this data folder (e.g. ~/.adminium) into the project first',
    },
    adminium: {
      type: 'string',
      placeholder: '<spec>',
      describe: 'Adminium to install: a version, or a tarball path',
      defaultDescription: `${APP_VERSION}, this version`,
    },
    'from-html': {
      type: 'string',
      placeholder: '<folder>',
      describe: "When this folder holds an HTML site (a page at its top), copy it into the project's site-templates/ (the folder itself is not changed)",
    },
    'site-template': { type: 'string', placeholder: '<folder>', describe: 'The old name of --from-html', hidden: true },
    from: {
      type: 'string',
      placeholder: '<template>',
      describe: 'Start from a site template: one the templates list publishes (key@version), or a template file (.tgz). Never a folder',
    },
  },

  async run({ io, deps, argv }) {
    const { values, positionals } = parseFlags(argv, newCommand.flags, newCommand.name);
    if (positionals.length > 1) {
      throw new CliUsageError('Give one folder name at most.', newCommand.name);
    }
    const run = deps.runProcess ?? defaultRunProcess;
    const cwd = resolve(deps.cwd);
    const nameArg = positionals[0];
    const here = nameArg === undefined || nameArg === '.';
    const root = here ? cwd : resolve(cwd, nameArg);
    const yes = boolFlag(values.yes);

    if (!here) {
      const problem = projectNameProblem(nameArg);
      if (problem !== null) {
        throw new CliUsageError(`"${nameArg}" cannot be a project name: ${problem}.`, newCommand.name);
      }
      if (!isEmptyFolder(root)) {
        throw new CliError(`${nameArg} already exists and is not empty.`, {
          hint: `To add Adminium to that folder, run \`adminium new\` inside it.`,
        });
      }
    } else {
      const refused = refusal(root, homedir());
      if (refused !== null) {
        throw new CliError(refused, { hint: 'Create a folder for it instead:  adminium new my-admin' });
      }
    }
    if (existsSync(root) && configFileIn(root) !== null) {
      throw new CliError(`${here ? 'This folder' : nameArg} is already an Adminium project.`, {
        hint: 'Start it with its dev script, e.g.  npm run dev',
      });
    }

    const pmFlag = stringFlag(values['package-manager']);
    if (pmFlag !== undefined && !isPackageManager(pmFlag)) {
      throw new CliUsageError(
        `--package-manager must be one of ${PACKAGE_MANAGERS.join(', ')} (got "${pmFlag}").`,
        newCommand.name,
      );
    }
    // In the desktop app there is one manager, the npm it carries, whatever was asked for.
    const program = packageManagerProgram(deps.cwd, deps.env, pmFlag ?? namedPackageManager(deps.env));
    const packageManager: PackageManager = program.manager;

    const databaseFlag = stringFlag(values.database);
    const sampleFlag = boolFlag(values.sample);
    if (databaseFlag !== undefined && sampleFlag) {
      throw new CliUsageError('--database and --sample both choose the database; pass one.', newCommand.name);
    }
    if (databaseFlag !== undefined) {
      const problem = dsnProblem(databaseFlag);
      if (problem !== null) throw new CliUsageError(`--database: ${problem}`, newCommand.name);
    }
    const specFlag = stringFlag(values.adminium);
    const spec = specFlag === undefined ? APP_VERSION : adminiumSpec(specFlag, cwd);

    // --from names a template, never a folder: a folder of HTML is --from-html's. Templates are sites: only where
    // sites are on. Read and asked about now, before anything of the project is written.
    const fromFlag = stringFlag(values.from);
    let remix: Awaited<ReturnType<typeof askRemix>> | null = null;
    if (fromFlag !== undefined) {
      if (!sitesOnIn(deps.env)) {
        if (looksLikePath(fromFlag, cwd) && !/\.(tgz|tar\.gz)$/i.test(fromFlag)) throw new CliUsageError(`--from takes a template's name, not a folder. For a folder that holds an HTML site, use --from-html ${fromFlag}`, newCommand.name);
        throw new CliUsageError(`There is no template named ${fromFlag}.`, newCommand.name);
      }
      if (stringFlag(values['from-html']) !== undefined || stringFlag(values['site-template']) !== undefined) throw new CliUsageError('--from and --from-html both choose what the project starts from; pass one.', newCommand.name);
      remix = await askRemix(templateFrom(fromFlag, cwd, newCommand.name), { root, io, yes, resolveCatalogTemplate: deps.resolveCatalogTemplate });
    }

    // An HTML site the project is made in: its entries are read now, before the project's own folder exists
    // inside it, so the copy never meets the project it goes into. The site's folder is never written to.
    // --site-template is its old name, still taken.
    const fromHtml = stringFlag(values['from-html']);
    const oldName = stringFlag(values['site-template']);
    if (fromHtml !== undefined && oldName !== undefined) throw new CliUsageError('--site-template is the old name of --from-html; pass one.', newCommand.name);
    const htmlFlagName = oldName === undefined ? 'from-html' : 'site-template';
    const templateFlag = fromHtml ?? oldName;
    let template: { label: string; name: string; snapshot: Awaited<ReturnType<typeof snapshotHtmlSite>> } | null = null;
    if (templateFlag !== undefined) {
      if (here) throw new CliUsageError(`--${htmlFlagName} makes the project in a folder of its own; give that folder a name.`, newCommand.name);
      const from = resolve(cwd, templateFlag);
      const inside = relative(from, root);
      const label = basename(from);
      // A folder with no page at its top holds no HTML site: nothing to copy, and nothing to say.
      if (await pageAtTop(from)) {
        try {
          template = { label, name: htmlSiteNameOf(label), snapshot: await snapshotHtmlSite(from, inside.startsWith('..') ? '' : (inside.split(sep)[0] ?? '')) };
        } catch {
          throw new CliUsageError(`--${htmlFlagName}: ${templateFlag} is not a folder that can be read.`, newCommand.name);
        }
      }
    }

    if (here && !isEmptyFolder(root) && !yes) {
      if (!io.isInteractive) {
        throw new CliError('This folder is not empty.', {
          hint: 'Adminium only adds files and never changes existing ones. Pass --yes to go ahead.',
        });
      }
      io.out('Adminium will add a project to this folder. It creates missing files, adds to');
      io.out('package.json and .gitignore, and changes nothing else.');
      if (!(await io.confirm('Continue?', true))) throw new CliCancelled();
    }

    const importFlag = stringFlag(values.import);
    const importFrom = importFlag === undefined ? null : expandFolder(importFlag, cwd);
    if (importFrom !== null) {
      if (!holdsInstance(importFrom)) {
        throw new CliError(`${importFlag ?? ''} holds no Adminium instance.`, {
          hint: 'Point --import at a data folder with a meta.db or adminium.json in it, like ~/.adminium.',
        });
      }
      if (holdsInstance(join(root, 'data'))) {
        throw new CliError('data/ already holds an Adminium instance, so there is nowhere to import another.');
      }
    }

    // The secret: keep the one in .env; never mint a new one over an instance.
    const dotenv = existsSync(root) ? readDotEnv(root) : null;
    const hasInstance = importFrom !== null || holdsInstance(join(root, 'data'));
    if (hasInstance && (databaseFlag !== undefined || sampleFlag)) {
      throw new CliError('The project takes its databases from the existing instance.', {
        hint: 'Leave out --database and --sample; add more databases in adminium.config.ts afterwards.',
      });
    }
    let secret: string | null = null;
    if ((dotenv?.ADMINIUM_SECRET ?? '') === '') {
      const inherited = deps.env.ADMINIUM_SECRET?.trim() ?? '';
      // The secret `adminium try` made for the instance and kept beside it.
      const keptIn = importFrom ?? join(root, 'data');
      const kept = hasInstance ? readKeptSecret(keptIn) : null;
      if (!hasInstance) {
        secret = randomBytes(32).toString('hex');
      } else if (kept !== null) {
        secret = kept;
        io.out(`Took the instance's ADMINIUM_SECRET from ${tildify(join(keptIn, KEPT_SECRET_FILE))} into .env.`);
      } else if (inherited.length >= 16) {
        secret = inherited;
        io.out('data/ holds an Adminium instance; its ADMINIUM_SECRET was taken from your environment.');
      } else if (io.isInteractive) {
        secret = (
          await io.ask('data/ holds an Adminium instance. Enter the ADMINIUM_SECRET it was created with', {
            mask: true,
            validate: (answer) => (answer.trim().length >= 16 ? null : 'It is at least 16 characters long.'),
          })
        ).trim();
      } else {
        throw new CliError('data/ holds an Adminium instance, and .env has no ADMINIUM_SECRET for it.', {
          hint:
            'Put the secret it was created with in .env (ADMINIUM_SECRET=…) or the environment, and run this\n' +
            'again. A new secret would make its stored connection strings unreadable.',
        });
      }
    }

    let database: DatabaseChoice;
    if (databaseFlag !== undefined) database = { kind: 'url', url: databaseFlag };
    else if (sampleFlag) database = { kind: 'sample' };
    else if (yes || hasInstance || !io.isInteractive) database = { kind: 'later' };
    else database = await chooseDatabase(io);

    const result = scaffoldProject({
      root,
      packageName: here ? packageNameFor(basename(root)) : nameArg,
      adminiumSpec: spec,
      version: APP_VERSION,
      packageManager,
    });

    const databaseUrl = database.kind === 'url' ? database.url : database.kind === 'sample' ? SAMPLE_URL : '';
    const dotenvResult = addToDotEnv(root, [
      ...(secret === null
        ? []
        : [
            {
              key: 'ADMINIUM_SECRET',
              value: secret,
              comment: ['Encrypts every stored connection string. Keep a copy somewhere safe, and never change it.'],
            },
          ]),
      {
        key: 'DATABASE_URL',
        value: databaseUrl,
        comment: ['The database the admin is built from; adminium.config.ts reads it.'],
      },
      // Only a project that starts here: a folder with an instance in it keeps the public API as it was.
      ...(hasInstance
        ? []
        : [
            {
              key: 'ADMINIUM_PUBLIC_API_ORIGINS',
              value: 'self',
              comment: [
                'Lets the customer sides of your apps, served by this server, reach their own public access.',
                'Each app still asks before it opens anything. Behind a proxy it also needs ADMINIUM_TRUST_PROXY=1.',
              ],
            },
          ]),
    ]);
    if (dotenvResult.kept.includes('DATABASE_URL') && database.kind !== 'later') {
      io.err('.env already sets DATABASE_URL, so it was kept. Change it there to use a different database.');
    }

    if (database.kind === 'sample') {
      const file = join(root, SAMPLE_DATABASE);
      if (existsSync(file)) {
        io.out(`${SAMPLE_DATABASE} already exists; it was kept.`);
      } else {
        const counts = await createSampleDatabase(file);
        const rows = Object.values(counts).reduce((sum, n) => sum + n, 0);
        io.out(`Created the sample database, ${SAMPLE_DATABASE} (${String(rows)} rows).`);
      }
    }

    if (hasInstance) {
      if (importFrom !== null) {
        importInstance(importFrom, join(root, 'data'));
        io.out(`Copied the instance in ${importFrom} into data/.`);
      }
      await adoptInstance(root, secret ?? dotenv?.ADMINIUM_SECRET ?? '', deps, io, importFrom !== null);
    }

    if (!boolFlag(values['no-git'])) initGit(root, run, io, gitProgram(deps.env));

    let installed: boolean | null = null;
    if (!boolFlag(values['no-install'])) {
      // Inside the desktop app a new project is one the Designer will build screens in: what those need is listed
      // now, and the lockfile the app carries is laid in, so this first install is the only one and installs exactly
      // what the release was tried with.
      const inApp = desktopPrograms(deps.env) !== null;
      if (inApp) {
        addScreenPackagesTo(root, APP_VERSION);
        if (applyStarterLock(root, deps.env)) io.out('Installing exactly what this version of Adminium was tried with.');
      }
      const { command } = installCommand(packageManager);
      const args = inApp ? wholeInstallArgs(packageManager, root) : installCommand(packageManager).args;
      const launch = program.launch(args);
      io.out(`Installing dependencies with ${command}…`);
      installed = run(launch.command, launch.args, { cwd: root, inherit: true, ...(Object.keys(launch.env).length === 0 ? {} : { env: launch.env }) }).status === 0;
      // Marked as a finished install, so the desktop app does not install the same folder again.
      if (installed) writeInstallStamp(root, APP_VERSION);
      if (!installed) io.err(`\`${command} ${args.join(' ')}\` failed. Fix the problem above and run it again.`);
    }

    const env = [...dotenvResult.written.map((key) => `.env (${key})`)];
    io.out('');
    io.out(here ? 'This folder is now an Adminium project.' : `Created ${nameArg}.`);
    if (result.created.length > 0) io.out(`  Added:       ${result.created.join(', ')}`);
    if (result.merged.length > 0) io.out(`  Added to:    ${result.merged.join(', ')}`);
    if (env.length > 0) io.out(`  Wrote:       ${env.join(', ')}`);
    if (result.skipped.length > 0) io.out(`  Left alone:  ${result.skipped.join(', ')}`);
    for (const note of result.notes) io.out(`  ${note}`);
    if (template !== null) {
      const copied = await copyHtmlSiteInto(template.label, template.snapshot, root, template.name);
      if (copied.copied) {
        io.out(`  Copied the HTML site in ${template.label} into ${HTML_SITES_DIR}/${template.name}/ (${String(copied.pages)} ${copied.pages === 1 ? 'page' : 'pages'}, ${String(copied.files)} ${copied.files === 1 ? 'file' : 'files'}). ${template.label}'s own files were not changed.`);
      } else {
        io.out(`  ${template.label} was not copied in as an HTML site: ${copied.why}`);
        // Said again on the Designer's home, where the Desktop app's person sees it.
        await writeHtmlSiteNote(root, { name: template.label, why: copied.why });
      }
    }
    if (remix !== null) io.out(await writeAskedRemix(remix));
    io.out('');
    io.out('Next:');
    if (!here) io.out(`  cd ${nameArg}`);
    if (installed !== true) io.out(`  ${installCommand(packageManager).command} install`);
    if (database.kind === 'later' && !hasInstance) io.out('  set DATABASE_URL in .env');
    io.out(`  ${runScript(packageManager, result.scripts.dev)}`);
    return installed === false ? EXIT_ERROR : EXIT_OK;
  },
};
