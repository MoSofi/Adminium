// SPDX-License-Identifier: MIT
/**
 * The points to check of a release (the manifest's `points`), held to two
 * things before anything is packed:
 *
 *  - a `words:` place names a word the app has, in `translations/`;
 *  - `rev` was raised where a point changed since the newest release.
 *
 * A business marks a point as checked at its `rev`, and the mark stands until
 * the rev moves. A wording changed under the same rev would leave a contract
 * nobody read marked as checked by a lawyer, on every server that updates. So
 * the released file is read again, exactly as customers got it, and compared:
 *
 *  - the point's own texts in English, and whom it asks;
 *  - the words its places name, in every language both releases have (a German
 *    lawyer read the German ones), the e-mails, and a setting's default.
 *
 * Only the letters and digits count, so a comma, a capital or a line break
 * reopens nothing. A new language reopens nothing either.
 */
import { createHash } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { CliError, type CliIo } from './io.js';
import { objectKeyFor, publicBaseFromEnv } from './r2.js';

type Doc = Record<string, unknown>;
/** Reads one JSON file of a package by its path; null when it has none. */
export type PackageJson = (path: string) => unknown;

interface Point {
  key: string;
  rev: number;
  ask?: unknown;
  where: string[];
  texts: Record<string, string>;
}

const isDoc = (value: unknown): value is Doc => value !== null && typeof value === 'object' && !Array.isArray(value);
const docs = (value: unknown): Doc[] => (Array.isArray(value) ? value.filter(isDoc) : []);
const TEXTS = ['title', 'does', 'why', 'choice'] as const;

/** A manifest's points, as far as this check reads them (a server validates the rest). */
export function pointsOfManifest(manifest: unknown): Point[] {
  const block = isDoc(manifest) && isDoc(manifest['points']) ? manifest['points'] : {};
  return docs(block['list']).flatMap((one) => {
    if (typeof one['key'] !== 'string' || typeof one['rev'] !== 'number') return [];
    const texts: Record<string, string> = {};
    for (const field of TEXTS) {
      const written = one[field];
      if (isDoc(written) && typeof written['en-US'] === 'string') texts[field] = written['en-US'];
    }
    return [{ key: one['key'], rev: one['rev'], ask: one['ask'], where: Array.isArray(one['where']) ? one['where'].filter((where): where is string => typeof where === 'string') : [], texts }];
  });
}

/** `words:customer:early.ask` → its part and key; null for another kind of place. */
function wordPlace(where: string): { part: string; key: string } | null {
  const match = /^words:([a-z]+):(.+)$/s.exec(where);
  return match === null ? null : { part: match[1] as string, key: match[2] as string };
}

function languagesOf(read: PackageJson): { english: string; languages: string[] } | null {
  const index = read('translations/index.json');
  if (!isDoc(index) || typeof index['english'] !== 'string') return null;
  return { english: index['english'], languages: Array.isArray(index['languages']) ? index['languages'].filter((tag): tag is string => typeof tag === 'string') : [] };
}

/** The `words:` places that name no word of the app, one line each. */
export function missingWordPlaces(manifest: unknown, read: PackageJson): string[] {
  const named = pointsOfManifest(manifest).flatMap((point) => point.where.flatMap((where) => (wordPlace(where) === null ? [] : [{ point: point.key, where, ...(wordPlace(where) as { part: string; key: string }) }])));
  if (named.length === 0) return [];
  const index = languagesOf(read);
  if (index === null) return named.map((one) => `${one.point}: "${one.where}", and the app has no translations/index.json`);
  return named.flatMap((one) => {
    const file = `translations/${one.part}/${index.english}.json`;
    const words = read(file);
    return isDoc(words) && typeof words[one.key] === 'string' ? [] : [`${one.point}: "${one.where}", and ${file} has no "${one.key}"`];
  });
}

/** The letters and digits of a text: what a person reads as its words. */
const bare = (text: string): string => text.normalize('NFKC').toLocaleLowerCase('en-US').replace(/[^\p{L}\p{N}]+/gu, '');

/** Every text of a value, in order: an e-mail's subject and its blocks' words. */
function textsIn(value: unknown): string {
  if (typeof value === 'string') return bare(value);
  if (Array.isArray(value)) return value.map(textsIn).join('\n');
  return isDoc(value) ? Object.keys(value).sort().map((key) => textsIn(value[key])).join('\n') : '';
}

/** What a place says in one release, by language (`''` for a setting's default): empty when it is not there. */
function saidAt(where: string, manifest: Doc, read: PackageJson): Map<string, string> {
  const out = new Map<string, string>();
  const word = wordPlace(where);
  if (word !== null) {
    for (const tag of languagesOf(read)?.languages ?? []) {
      const words = read(`translations/${word.part}/${tag}.json`);
      if (isDoc(words) && typeof words[word.key] === 'string') out.set(tag, bare(words[word.key] as string));
    }
    return out;
  }
  if (where.startsWith('email:')) {
    const template = docs(manifest['emailTemplates']).find((one) => one['key'] === where.slice('email:'.length));
    if (isDoc(template?.['locales'])) for (const [tag, mail] of Object.entries(template['locales'])) out.set(tag, textsIn(mail));
    return out;
  }
  if (where.startsWith('setting:')) {
    const [table, column] = where.slice('setting:'.length).split('.');
    const schema = isDoc(manifest['requiredSchema']) ? manifest['requiredSchema'] : {};
    const found = docs(docs(schema['tables']).find((one) => one['ref'] === table)?.['columns']).find((one) => one['ref'] === column);
    if (found !== undefined) out.set('', JSON.stringify(found['default'] ?? null));
  }
  return out;
}

export interface ReleasedPackage {
  manifest: Doc;
  read: PackageJson;
}

/** The points whose `rev` does not say what happened to them since `before`, one line each. */
export function forgottenRevs(before: ReleasedPackage, now: ReleasedPackage): string[] {
  const out: string[] = [];
  const earlier = new Map(pointsOfManifest(before.manifest).map((point) => [point.key, point]));
  for (const point of pointsOfManifest(now.manifest)) {
    const was = earlier.get(point.key);
    if (was === undefined || point.rev > was.rev) continue;
    if (point.rev < was.rev) {
      out.push(`${point.key}: rev went from ${String(was.rev)} back to ${String(point.rev)}; a rev is only ever raised`);
      continue;
    }
    const changed: string[] = TEXTS.filter((field) => bare(point.texts[field] ?? '') !== bare(was.texts[field] ?? ''));
    if (point.ask !== was.ask) changed.push('ask');
    for (const where of point.where) {
      const [then, today] = [saidAt(where, before.manifest, before.read), saidAt(where, now.manifest, now.read)];
      const tags = [...today].filter(([tag, text]) => then.has(tag) && then.get(tag) !== text).map(([tag]) => tag);
      if (tags.length > 0) changed.push(tags[0] === '' ? where : `${where} (${tags.join(', ')})`);
    }
    if (changed.length > 0) out.push(`${point.key}: ${changed.join(', ')} changed, and rev is still ${String(point.rev)}; make it ${String(point.rev + 1)}`);
  }
  return out;
}

interface LedgerRow {
  version: string;
  integrity?: string;
  publishedAt?: string;
}

/** The newest release of the ledger that is not this version. */
export function releaseBefore(ledger: unknown, version: string): LedgerRow | null {
  const rows = docs(isDoc(ledger) ? ledger['releases'] : undefined).filter((row) => typeof row['version'] === 'string' && row['version'] !== version && typeof row['integrity'] === 'string');
  return (rows as unknown as LedgerRow[]).sort((a, b) => String(b.publishedAt ?? '').localeCompare(String(a.publishedAt ?? '')))[0] ?? null;
}

/** The files of a released package, unpacked by `tar` one at a time. */
async function released(io: CliIo, key: string, row: LedgerRow): Promise<{ package: ReleasedPackage; close: () => void }> {
  const url = `${publicBaseFromEnv(io.env)}/${objectKeyFor({ kind: 'app', key, version: row.version })}`;
  const response = await io.fetch(url);
  if (!response.ok) throw new CliError(`the points to check are compared with ${key}@${row.version}, and ${url} answered ${String(response.status)}`);
  const bytes = Buffer.from(await response.arrayBuffer());
  if (`sha512-${createHash('sha512').update(bytes).digest('base64')}` !== row.integrity) throw new CliError(`${url} does not hold the bytes RELEASES.json names`);
  const dir = mkdtempSync(join(tmpdir(), `app-released-${key}-`));
  const file = join(dir, 'released.tgz');
  writeFileSync(file, bytes);
  const listed = new Set(io.exec('tar', ['-tzf', file], { cwd: dir }).split('\n'));
  const held = new Map<string, unknown>();
  const read: PackageJson = (path) => {
    if (!listed.has(`package/${path}`)) return null;
    if (!held.has(path)) held.set(path, JSON.parse(io.exec('tar', ['-xOzf', file, `package/${path}`], { cwd: dir })) as unknown);
    return held.get(path);
  };
  const manifest = read('manifest.json');
  return { package: { manifest: isDoc(manifest) ? manifest : {}, read }, close: () => rmSync(dir, { recursive: true, force: true }) };
}

/** Refuses a release whose points name words it lacks, or changed under the same rev. Reads the network only when both releases may have points. */
export async function checkPoints(io: CliIo, app: { key: string; version: string; manifest: unknown; ledger: unknown; read: PackageJson }): Promise<void> {
  const count = pointsOfManifest(app.manifest).length;
  if (count === 0) return;
  const missing = missingWordPlaces(app.manifest, app.read);
  if (missing.length > 0) throw new CliError(`manifest.json's points to check name words the app does not have:\n${missing.map((line) => `  ${line}`).join('\n')}`);
  const before = releaseBefore(app.ledger, app.version);
  if (before === null) {
    io.out(`  points:    ${String(count)}; no earlier release to compare with`);
    return;
  }
  const old = await released(io, app.key, before);
  try {
    const forgotten = forgottenRevs(old.package, { manifest: app.manifest as Doc, read: app.read });
    if (forgotten.length > 0) {
      throw new CliError(
        `points to check changed since ${before.version} under the same rev, so a business that had them checked would never hear of it:\n${forgotten.map((line) => `  ${line}`).join('\n')}`,
      );
    }
  } finally {
    old.close();
  }
  io.out(`  points:    ${String(count)}; every one changed since ${before.version} has a higher rev`);
}
