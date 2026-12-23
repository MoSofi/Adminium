// SPDX-License-Identifier: MIT
/**
 * `adminium-app publish`: puts the app's built surfaces in the downloads bucket
 * and records what was released.
 *
 *   adminium-app publish --dry-run   pack and X-ray; uploads nothing, needs no credentials
 *   adminium-app publish             upload, read back, then write RELEASES.json
 *
 * Both read the newest published Adminium from npm first, and refuse a manifest
 * whose `compatibility.minAdminiumVersion` is newer. A real run needs
 * R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID and R2_SECRET_ACCESS_KEY; the app's
 * release workflow maps them from the organization.
 *
 * An app with points to check (`points` in its manifest) is compared with its
 * newest release first, read back from the public address: a point that changed
 * keeps its `rev` only by mistake, and is refused (`points.ts`).
 *
 * Why the package is staged rather than packed from the app's root: the root is
 * its source. What Adminium installs is `manifest.json` plus the built
 * `dist-surface/<key>/<side>` folders, at `staff/` and `customer/` once the
 * archive's `package/` prefix is stripped. Staging produces exactly that, so the
 * released file cannot drift from what the server unpacks.
 *
 * An app that opts in (`"adminium": { "packSource": true }` in its package.json)
 * also carries its editable source under `source/`, so an engine's "Make it
 * editable here" can copy it into a project folder.
 *
 * `RELEASES.json` records `{name, version, integrity, publishedAt}` for every
 * release. The marketplace catalog carries that integrity to every server, and a
 * server keeps a download only if its bytes hash to it, so a row may exist only
 * for bytes the public address really serves.
 *
 * Running it again is the recovery. The bucket never replaces a file: a rerun
 * that packs the same bytes finds them there and finishes the read-back and the
 * ledger; a rerun that packs different bytes stops, because that version number
 * is burned.
 */
import { createHash } from 'node:crypto';
import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { CliError, parseFlags, type CliIo } from './io.js';
import { checkPoints } from './points.js';
import { assertMinimumReleased, newestAdminium, objectKeyFor, publishObject, r2ConfigFromEnv, registryFromEnv, type Published } from './r2.js';

/**
 * Paths that provably cannot reach the bundle. An exclusion list on purpose:
 * leaving out a path that does not ship costs a needless rebuild, leaving out
 * one that does would release a build no commit holds.
 */
const NOT_SHIPPED = [
  ':!RELEASES.json', ':!.github', ':!.claude', ':!*.md', ':!scripts',
  ':!src/testing', ':!**/*.test.ts', ':!**/*.test.tsx', ':!dist-surface', ':!dist',
];

/**
 * What `source/` carries: the committed files under these roots, then the same
 * rules the engine applies when it packs a project app and again when it copies
 * one. Keep the two in step.
 */
const SOURCE_DEFAULTS = ['manifest.json', 'manifest', 'package.json', 'index.html', 'src', 'staff', 'customer', 'public', 'skins'];
const RUNNING_PACKAGE_FIELDS = ['scripts', 'bin', 'gypfile', 'husky', 'lint-staged', 'simple-git-hooks'];
const TEST_FOLDERS = new Set(['testing', '__tests__', '__snapshots__', '__mocks__', 'e2e']);
const SCRIPT_EXTENSION = /\.(?:[cm]?[jt]sx?)$/;

/** What the engine's upload takes: more is refused there, after the bytes are in the bucket for good. */
const MAX_PACKAGE_BYTES = 32 * 1024 * 1024;
const MAX_ENTRIES = 2048;

/** Why a repo path stays out of `source/`, or null when it goes in. */
export function sourceLeftOut(path: string): string | null {
  const segments = path.split('/');
  const name = segments[segments.length - 1] as string;
  const folders = segments.slice(0, -1);
  if (folders.some((s) => s.startsWith('.') || s === 'node_modules')) return 'a hidden folder or installed packages';
  if (segments[0] === 'seeds') return 'sample data (carried at the root)';
  if (name.startsWith('.')) return 'a hidden file';
  if (name === 'build.json') return 'a build step';
  if (/^[^.]+(?:\.[^.]+)*\.config\.[cm]?[jt]sx?$/.test(name)) return 'a tool’s config';
  if (/^esbuild\./.test(name) && SCRIPT_EXTENSION.test(name)) return 'a tool’s config';
  if (/\.(?:sh|bash|zsh|bat|cmd|ps1)$/i.test(name)) return 'a shell script';
  // This command's own: built output and tests.
  if (/^dist/.test(segments[0] as string)) return 'built output';
  if (folders.some((s) => TEST_FOLDERS.has(s))) return 'a test';
  if (/\.(?:test|spec)\.[^/]+$/.test(name)) return 'a test';
  if (/^tsconfig\.(?:e2e|test|spec|vitest)\.json$/.test(name)) return 'a test config';
  return null;
}

/** A package.json without what runs, or null when it does not read as an object. */
export function strippedPackageJson(text: string): string | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const kept = Object.fromEntries(Object.entries(parsed).filter(([field]) => !RUNNING_PACKAGE_FIELDS.includes(field)));
  return `${JSON.stringify(kept, null, 2)}\n`;
}

/** The repo-root paths `source/` is read from, or none when the app has not opted in. */
export function sourceRootsOf(packSource: unknown): string[] {
  if (packSource === undefined || packSource === false) return [];
  if (packSource !== true && (packSource === null || typeof packSource !== 'object' || Array.isArray(packSource))) {
    throw new CliError('package.json adminium.packSource must be true, false, or { "also": [paths] }');
  }
  const also: unknown = packSource === true ? [] : ((packSource as { also?: unknown }).also ?? []);
  const plain = (p: unknown): p is string =>
    typeof p === 'string' && p !== '' && !p.startsWith('/') && !p.split('/').some((s) => s === '..' || s === '.');
  if (!Array.isArray(also) || !also.every(plain)) {
    throw new CliError('package.json adminium.packSource.also must be a list of plain repo-root paths');
  }
  return [...SOURCE_DEFAULTS, ...also.map((p) => p.replace(/\/+$/, ''))];
}

interface Manifest {
  key?: unknown;
  version?: unknown;
  kind?: unknown;
  license?: unknown;
  description?: { fallback?: unknown };
  sampleData?: { file?: unknown };
  compatibility?: { minAdminiumVersion?: unknown };
}

interface SourceFile {
  path: string;
  bytes: Buffer;
}

/** The release ledger, sorted numerically (a plain sort files 0.1.10 before 0.1.9). */
export function withRelease(
  ledger: { schemaVersion: number; releases: { version: string }[] } | null,
  row: { name: string; version: string; integrity: string; publishedAt: string },
): { schemaVersion: number; releases: { version: string }[] } {
  const held = ledger ?? { schemaVersion: 1, releases: [] };
  return {
    ...held,
    releases: [...held.releases.filter((r) => r.version !== row.version), row].sort((a, b) =>
      a.version.localeCompare(b.version, undefined, { numeric: true }),
    ),
  };
}

export interface PublishOptions {
  /** Longest wait for the public read-back. */
  waitMs?: number;
  pollMs?: number;
}

export async function publish(args: readonly string[], io: CliIo, options: PublishOptions = {}): Promise<number> {
  const { flags, rest } = parseFlags(args, { booleans: ['--dry-run'] });
  // `--tag` and `--record` belonged to an older pipeline: refused by name, never ignored.
  if (rest.length > 0) throw new CliError(`unknown argument(s): ${rest.join(' ')}; the only flag is --dry-run`);
  const dryRun = flags['--dry-run'] === true;
  const root = io.cwd;
  const log = io.out;
  const run = (command: string, ...commandArgs: string[]): string => io.exec(command, commandArgs, { cwd: root });

  const manifestPath = join(root, 'manifest.json');
  if (!existsSync(manifestPath)) throw new CliError(`no manifest.json in ${root}: run this from the app's root`);
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8')) as Manifest;
  const { key, version, kind } = manifest;
  if (kind !== 'app') throw new CliError(`manifest.json declares kind "${String(kind)}"; this releases apps`);
  if (typeof key !== 'string' || typeof version !== 'string') throw new CliError('manifest.json has no key/version');
  // Before any packing: a missing credential should cost nothing, and a bad key
  // or version must not get as far as a bucket path.
  const objectKey = objectKeyFor({ kind: 'app', key, version });
  const config = dryRun ? undefined : r2ConfigFromEnv(io.env);
  if (config?.test === true) log(`TEST ENDPOINTS: bucket ${config.endpoint}, read-back ${config.publicBase}`);
  // A minimum no published Adminium meets would sit in the released file forever.
  const newest = await newestAdminium({ registry: registryFromEnv(io.env), fetchImpl: io.fetch });
  const minimum = assertMinimumReleased(manifest, newest);
  log(`${key}@${version} needs Adminium ${minimum}; the newest published is ${newest}`);

  // What businesses had checked by a lawyer: no point leads nowhere, and none changes unsaid.
  const jsonAt = (path: string): unknown => (existsSync(join(root, path)) ? (JSON.parse(readFileSync(join(root, path), 'utf8')) as unknown) : null);
  await checkPoints(io, { key, version, manifest, ledger: jsonAt('RELEASES.json'), read: jsonAt });

  const built = join(root, 'dist-surface', key);
  const sides = ['staff', 'customer'].filter((side) => existsSync(join(built, side, 'index.html')));
  if (sides.length === 0) throw new CliError(`no built surface under ${built}: run \`npm run build:surface\` first`);

  // The build must be the committed source. Dirty: uncommitted changes to
  // anything that can reach the bundle mean the build may hold code no commit
  // holds. Stale: a build older than the newest commit touching those paths is,
  // by construction, not that commit. Under Actions both pass on their own.
  const dirty = run('git', 'status', '--porcelain', '--', '.', ...NOT_SHIPPED).trim();
  if (dirty !== '') {
    const lines = dirty.split('\n').map((l) => `  ${l}`).join('\n');
    throw new CliError(`uncommitted changes can reach the bundle; commit them, rebuild, then release:\n${lines}`);
  }
  const lastCommit = Number(run('git', 'log', '-1', '--format=%ct', '--', '.', ...NOT_SHIPPED).trim() || '0');
  const oldestSide = Math.min(...sides.map((side) => statSync(join(built, side, 'index.html')).mtimeMs / 1000));
  if (oldestSide < lastCommit) {
    const hours = Math.round((lastCommit - oldestSide) / 3600);
    throw new CliError(`the build is STALE: dist-surface predates the last shipped-path commit by ~${String(hours)}h.\n  Run \`npm run build:surface\`, then release.`);
  }

  // npm-shaped because `npm pack` needs a name; the ledger keeps it so every row reads alike.
  const name = `@adminiumjs/app-${key}`;
  // Where the file was built from: under Actions GITHUB_REPOSITORY, locally `origin`.
  const repoSlug = ((): string => {
    const named = io.env['GITHUB_REPOSITORY'];
    if (named !== undefined && named !== '') return named;
    const origin = run('git', 'remote', 'get-url', 'origin').trim();
    const m = /github\.com[/:]([^/]+\/[^/]+?)(?:\.git)?$/.exec(origin);
    if (m === null) throw new CliError(`origin is not a GitHub repository (${origin})`);
    return m[1] as string;
  })();
  // Sample data rides in the package exactly when the manifest names it.
  const sampleFile = typeof manifest.sampleData?.file === 'string' ? manifest.sampleData.file : undefined;
  if (manifest.sampleData?.file !== undefined && sampleFile === undefined) throw new CliError('manifest.json sampleData.file is not a path');
  if (sampleFile !== undefined && !existsSync(join(root, sampleFile))) {
    throw new CliError(`manifest.json names sample data at ${sampleFile}, and there is no such file. Run \`npm run sample\`.`);
  }
  const seeds = sampleFile === undefined ? [] : ['seeds'];
  // The app's words ride exactly when it has a `translations/` folder; `status/`,
  // the repository's review ledger, stays out.
  const words = existsSync(join(root, 'translations', 'index.json')) ? ['translations'] : [];

  const appPackage = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { adminium?: { packSource?: unknown } };
  const sourceRoots = sourceRootsOf(appPackage.adminium?.packSource);
  // `tsconfig*.json` at the root is the build config a person's tsc reads.
  const underSourceRoot = (path: string): boolean =>
    sourceRoots.some((r) => path === r || path.startsWith(`${r}/`)) || /^tsconfig[^/]*\.json$/.test(path);

  const sourceFiles: SourceFile[] = [];
  const sourceLeft = new Map<string, number>();
  const leaveOut = (why: string): void => {
    sourceLeft.set(why, (sourceLeft.get(why) ?? 0) + 1);
  };
  if (sourceRoots.length > 0) {
    // Committed files only, so nothing ignored (node_modules, dist*, .env) can ride along.
    const tracked = run('git', 'ls-files', '-z').split('\0').filter(Boolean).sort();
    for (const path of tracked) {
      if (!underSourceRoot(path)) continue;
      const full = join(root, path);
      if (!existsSync(full) || !lstatSync(full).isFile()) continue; // links and deleted files are never carried
      const why = sourceLeftOut(path);
      if (why !== null) {
        leaveOut(why);
        continue;
      }
      let bytes = readFileSync(full);
      if (path.split('/').pop() === 'package.json') {
        const stripped = strippedPackageJson(bytes.toString('utf8'));
        if (stripped === null) {
          leaveOut('a package.json that does not read');
          continue;
        }
        bytes = Buffer.from(stripped, 'utf8');
      }
      sourceFiles.push({ path, bytes });
    }
    if (!sourceFiles.some((f) => f.path === 'manifest.json' || f.path.startsWith('manifest/'))) {
      throw new CliError('adminium.packSource is on, and the source carries no manifest');
    }
  }
  const source = sourceFiles.length > 0 ? ['source'] : [];

  const staging = mkdtempSync(join(tmpdir(), `app-release-${key}-`));
  let released: Published | undefined;
  let integrity: string;
  try {
    const description = typeof manifest.description?.fallback === 'string' ? manifest.description.fallback : `Built surfaces for the ${key} app.`;
    const license = typeof manifest.license === 'string' ? manifest.license : 'MIT';
    const staged = {
      name,
      version,
      description,
      license,
      repository: { type: 'git', url: `git+https://github.com/${repoSlug}.git` },
      files: ['manifest.json', ...sides, ...seeds, ...words, ...source],
    };
    writeFileSync(join(staging, 'package.json'), `${JSON.stringify(staged, null, 2)}\n`);
    cpSync(manifestPath, join(staging, 'manifest.json'));
    for (const side of sides) cpSync(join(built, side), join(staging, side), { recursive: true });
    if (seeds.length > 0) cpSync(join(root, 'seeds'), join(staging, 'seeds'), { recursive: true });
    if (words.length > 0) {
      cpSync(join(root, 'translations'), join(staging, 'translations'), {
        recursive: true,
        filter: (path) => !path.startsWith(join(root, 'translations', 'status')),
      });
    }
    // Written as bytes, not text, so a binary source file arrives as it is.
    for (const file of sourceFiles) {
      const target = join(staging, 'source', ...file.path.split('/'));
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, file.bytes);
    }

    // X-ray before uploading anything: a released version is immutable, so a
    // defect found after the upload is in the bucket forever. `npm pack` is the
    // packer because the engine's upload reads exactly its tar shape.
    io.exec('npm', ['pack', '--pack-destination', staging], { cwd: staging });
    const packed = readdirSync(staging).find((f) => f.endsWith('.tgz'));
    if (packed === undefined) throw new CliError('npm pack produced no tarball');
    const bytes = readFileSync(join(staging, packed));
    integrity = `sha512-${createHash('sha512').update(bytes).digest('base64')}`;

    const listed = run('tar', '-tzf', join(staging, packed)).split('\n').filter(Boolean);
    const allowed = new RegExp(
      `^package/(manifest\\.json|package\\.json|staff/|customer/${seeds.length > 0 ? '|seeds/' : ''}${words.length > 0 ? '|translations/' : ''}${source.length > 0 ? '|source/' : ''})`,
    );
    const stray = listed.filter((p) => !allowed.test(p));
    if (stray.length > 0) throw new CliError(`tarball carries files outside the surface set:\n  ${stray.join('\n  ')}`);
    // The source as packed, checked again by the same rules: npm pack must have
    // dropped nothing and added nothing the rules leave out.
    const packedSource = listed.filter((p) => p.startsWith('package/source/')).map((p) => p.slice('package/source/'.length)).sort();
    const sourceOff = packedSource.filter((p) => sourceLeftOut(p) !== null);
    if (sourceOff.length > 0) throw new CliError(`source/ carries files the rules leave out:\n  ${sourceOff.join('\n  ')}`);
    const sourceMissing = sourceFiles.map((f) => f.path).filter((p) => !packedSource.includes(p));
    if (sourceMissing.length > 0) throw new CliError(`npm pack dropped source files:\n  ${sourceMissing.join('\n  ')}`);
    for (const p of packedSource.filter((p) => p.split('/').pop() === 'package.json')) {
      const fields = Object.keys(JSON.parse(readFileSync(join(staging, 'source', ...p.split('/')), 'utf8')) as object);
      const running = fields.filter((f) => RUNNING_PACKAGE_FIELDS.includes(f));
      if (running.length > 0) throw new CliError(`source/${p} still carries ${running.join(', ')}`);
    }
    if (listed.length > MAX_ENTRIES) throw new CliError(`the package holds ${String(listed.length)} files; an upload takes at most ${String(MAX_ENTRIES)}`);
    if (bytes.length > MAX_PACKAGE_BYTES) throw new CliError(`the package is ${String(bytes.length)} bytes; an upload takes at most ${String(MAX_PACKAGE_BYTES)}`);

    log(`${name}@${version}`);
    log(`  sides:     ${sides.join(', ')}`);
    if (sampleFile !== undefined) log(`  sample:    ${sampleFile}`);
    if (words.length > 0) log(`  words:     translations/ (${String(listed.filter((p) => p.startsWith('package/translations/')).length)} files)`);
    if (source.length > 0) {
      const byRoot = new Map<string, { files: number; bytes: number; folder: boolean }>();
      for (const f of sourceFiles) {
        const top = f.path.split('/')[0] as string;
        const was = byRoot.get(top) ?? { files: 0, bytes: 0, folder: false };
        byRoot.set(top, { files: was.files + 1, bytes: was.bytes + f.bytes.length, folder: was.folder || f.path.includes('/') });
      }
      const total = sourceFiles.reduce((n, f) => n + f.bytes.length, 0);
      log(`  source:    ${String(sourceFiles.length)} files, ${String(total)} bytes unpacked`);
      for (const [top, n] of byRoot) log(`             ${top}${n.folder ? '/' : ''}  ${String(n.files)} file${n.files === 1 ? '' : 's'}, ${String(n.bytes)} bytes`);
      for (const [why, n] of sourceLeft) log(`             left out: ${String(n)} × ${why}`);
    } else {
      log('  source:    none (package.json adminium.packSource is off)');
    }
    log(`  entries:   ${String(listed.length)}`);
    log(`  bytes:     ${String(bytes.length)}`);
    log(`  integrity: ${integrity}`);
    log(`  object:    ${objectKey}`);

    if (dryRun) {
      log('');
      log('--dry-run: nothing uploaded.');
    } else {
      released = await publishObject({
        config: config as NonNullable<typeof config>,
        kind: 'app',
        key,
        version,
        bytes,
        ...(options.waitMs === undefined ? {} : { waitMs: options.waitMs }),
        ...(options.pollMs === undefined ? {} : { pollMs: options.pollMs }),
        fetchImpl: io.fetch,
        log: (line) => log(`  ${line}`),
      });
    }
  } finally {
    rmSync(staging, { recursive: true, force: true });
  }

  // The ledger records real releases only.
  if (released === undefined) return 0;

  // `publishedAt` is the public host's own Last-Modified, not the local clock: on
  // a rerun that found the file there, it is still the moment it was first written.
  const lastModified = released.lastModified === null ? Number.NaN : Date.parse(released.lastModified);
  const publishedAt = Number.isNaN(lastModified) ? new Date().toISOString() : new Date(lastModified).toISOString();
  log('');
  log(`${released.url} serves this build (written ${publishedAt})`);

  const ledgerPath = join(root, 'RELEASES.json');
  const held = existsSync(ledgerPath) ? (JSON.parse(readFileSync(ledgerPath, 'utf8')) as Parameters<typeof withRelease>[0]) : null;
  writeFileSync(ledgerPath, `${JSON.stringify(withRelease(held, { name, version, integrity, publishedAt }), null, 2)}\n`);
  log(`ledger updated: ${ledgerPath}`);
  return 0;
}
