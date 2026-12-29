// SPDX-License-Identifier: MIT
/**
 * Checking an app in a project folder, with no database and no server.
 *
 * The manifest is put together and run through the same validator an install
 * runs, so what passes here is what an upload accepts. Around it: that the
 * app runs on this Adminium, that every screen the manifest declares has its
 * code and every folder of code is declared, that the sample data fits the
 * tables — and, in words, what the customer side is allowed to reach.
 */

import { createHash } from 'node:crypto';
import { existsSync, lstatSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import {
  doorKeysOf,
  isAddOnManifest,
  locateIssue,
  namedAddOns,
  sampleBundleIssues,
  sampleBundleSchema,
  sampleDirective,
  sampleFileKindOf,
  samplePointsAhead,
  sampleSectionIssues,
  templateManifestIssues,
  totalLinksWithoutIndex,
  validateManifest,
  WORD_FLOORS,
  type ManifestWordName,
  type AddOnManifest,
  type AppManifest,
  type SampleBundle,
} from '@adminium/manifest';

import { addAndReadRefusal, anonymousAddAndRead, openToAnyone } from '../../apps/anonymous-access.js';
import { meetsMinimum } from '../../apps/catalog.js';
import { roleIssues } from '../../apps/manifest-roles.js';
import { sampleFileAsKept, SampleFileRefused, sampleModelRefusal } from '../../apps/sample-files.js';
import { unbuiltInManifest } from '../../crud/unbuilt-rules.js';
import { pointPlaceProblems } from '../../points/places.js';
import { declaredLedgers, hostAdjustIssue, hostPostingIssue } from './ledger-parts.js';
import { serverCodeSources } from '../build-shared.js';
import { MANIFEST_FILE, MANIFEST_PARTS_DIR, SIDES, appPath, readAppFolder, sideEntry, type AppFolder, type AppProblem, type AppSide } from './read-app.js';
import { PHONE_SIDE, hasPhoneCode, phoneShapeProblems } from './phone.js';
import { APP_BUILD_JSON, hasOwnBuild } from './own-build.js';
import { isSiteApp } from '../../sites/document.js';
import { siteAccessIssues } from '../../sites/scope.js';

/** The sample files only a column of product assets takes: an SVG piece and the models. */
const PRODUCT_ASSET_FILE_KINDS: ReadonlySet<string> = new Set(['svg', 'glb', 'stl', '3mf']);

export interface AppFinding extends AppProblem {
  level: 'error' | 'warn' | 'note';
}

export interface AppCheck {
  key: string;
  folder: AppFolder;
  /** The validated manifest, or null when it has errors. */
  manifest: AppManifest | null;
  findings: AppFinding[];
  /** What the customer side may do, one sentence per table; empty when it reaches nothing. */
  access: string[];
  /** The sides that have code to build. */
  sides: AppSide[];
  /** Whether the app has a phone side's code (`mobile/`): built by Expo, never with `sides`. */
  phone: boolean;
}

/** `a`, `a and b`, `a, b and c`. */
function listed(words: readonly string[]): string {
  if (words.length <= 1) return words.join('');
  return `${words.slice(0, -1).join(', ')} and ${words[words.length - 1] as string}`;
}

/**
 * What the app's customers may do, read off `publicAccess` — the only thing
 * the customer side can reach, whatever tables the app has.
 */
export function accessInWords(manifest: AppManifest, addOns?: AddOnsInSight): string[] {
  const columns = (list: readonly string[] | undefined): string => (list === undefined || list.length === 0 ? '' : ` (${list.join(', ')})`);
  type Entry = NonNullable<AppManifest['publicAccess']>[number];
  const inWords = (entry: Entry): string => {
    const does: string[] = [];
    // Answered by an add-on's stock words: a yes or no about stock, never a row.
    if (entry.kind === 'availability' && entry.words !== undefined) does.push(`see whether it is in stock (answered by ${entry.words.slice(0, entry.words.indexOf(':'))})`);
    else if (entry.kind === 'availability') does.push('see when it is free');
    else if (entry.methods.includes('GET')) does.push(`read${columns(entry.select)}`);
    if (entry.methods.includes('POST')) does.push(`add a row${columns(entry.writable)}`);
    if (entry.methods.includes('PATCH')) does.push(`change${columns(entry.writable)}`);
    const own =
      entry.unlockBy !== undefined && 'self' in entry.unlockBy
        ? ', its own row by its code'
        : entry.claim !== undefined || entry.claimedBy !== undefined
          ? ', its own rows only'
          : '';
    return `${entry.table}: ${listed(does)}${own}`;
  };
  const out = (manifest.publicAccess ?? []).map(inWords);
  /*
   * What the add-ons it names add: the customer side reaches those too, once
   * each is connected and somebody allowed it, so a list without them would be
   * false. With their manifests in sight, entry by entry; without, by name.
   */
  const named = namedAddOns(manifest.addOns).map((need) => need.key);
  const unseen: string[] = [];
  for (const key of named) {
    const addOn = addOns?.get(key);
    if (addOn === undefined) {
      unseen.push(key);
      continue;
    }
    const link = Object.keys(addOn.publicKeys ?? {})[0];
    const through = (addOn.publicAccess ?? []).filter((entry) => entry.key === undefined || entry.key !== link);
    if (through.length > 0) out.push(`${addOn.name} adds: ${through.map(inWords).join('; ')}`);
  }
  if (unseen.length > 0 && addOns === undefined) out.push(`plus what ${listed(unseen)} ${unseen.length === 1 ? 'grants' : 'grant'} when ${unseen.length === 1 ? 'it is' : 'they are'} connected`);
  return out;
}

/** The add-ons a check can see, by key: the packages beside the project, or the ones installed. */
export type AddOnsInSight = ReadonlyMap<string, AddOnManifest>;

const error = (file: string, path: string, message: string): AppFinding => ({ level: 'error', file, path, message });

/** A column as a sample's file is held to it: its `maxBytes`, when it holds files. */
interface SampleColumn {
  ref: string;
  rules?: { file?: { maxBytes: number } | undefined } | undefined;
}

/** A sample's file that passed every other check, left to be read whole. */
interface SampleModel {
  where: string;
  label: string;
  path: string;
  bytes: Buffer;
  file: string;
}

/** The files each check left to be read whole, by its findings: nothing outside this module sees them. */
const pendingModels = new WeakMap<AppFinding[], SampleModel[]>();

/**
 * {@link checkApp}, and its sample's models read whole as the add reads them
 * (`apps/sample-files.ts`): a `.glb` that is no GLB is said here, not when
 * the sample is added. For the checks that gate what ships (the CLI's check
 * and build, packing, the project build, the Designer's check).
 */
export async function checkAppWithFiles(root: string, key: string, opts: { version: string; addOns?: AddOnsInSight | undefined }): Promise<AppCheck> {
  const check = checkApp(root, key, opts);
  for (const model of pendingModels.get(check.findings) ?? []) {
    const refusal = await sampleModelRefusal(model.path, model.bytes, model.file);
    if (refusal !== null) check.findings.push(error(model.where, `assets.${model.label}`, refusal));
  }
  // A point to check that names a word names one the app has: its words are files, read here.
  const words = await pointPlaceProblems(check.manifest?.points, async (path) => {
    const file = join(check.folder.dir, ...path.split('/'));
    return existsSync(file) && lstatSync(file).isFile() ? readFileSync(file) : null;
  });
  for (const problem of words) {
    const located = check.folder.origin === null ? null : locateIssue(check.folder.origin, problem.path);
    check.findings.push(located === null ? error(appPath(key, MANIFEST_FILE), problem.path, problem.message) : error(appPath(key, MANIFEST_PARTS_DIR, located.file), located.path, problem.message));
  }
  return check;
}

/**
 * Check `apps/<key>/`. `version` is the Adminium doing the checking; `addOns`
 * the add-ons this check can see — without them, what needs an add-on's own
 * manifest is left for the apply, and said as a note.
 */
export function checkApp(root: string, key: string, opts: { version: string; addOns?: AddOnsInSight | undefined }): AppCheck {
  const folder = readAppFolder(root, key);
  const findings: AppFinding[] = folder.problems.map((problem) => ({ ...problem, level: 'error' as const }));
  // An app with a build of its own keeps its screens where its build wants them: the manifest says which sides it has.
  const ownBuild = hasOwnBuild(root, key);
  let sides = SIDES.filter((side) => sideEntry(root, key, side) !== null);
  // A copied app builds its own screens from wherever its build reads them: a `mobile/` folder there is its own business.
  const phone = hasPhoneCode(root, key) && !ownBuild;
  const result = (manifest: AppManifest | null, access: string[] = []): AppCheck => ({ key, folder, manifest, findings, access, sides, phone });
  if (folder.document === null) return result(null);

  /** A validator path, said against the file it is written in. */
  const at = (issuePath: string): { file: string; path: string } => {
    if (folder.origin === null) return { file: appPath(key, MANIFEST_FILE), path: issuePath };
    const located = locateIssue(folder.origin, issuePath);
    return { file: appPath(key, MANIFEST_PARTS_DIR, located.file), path: located.path };
  };

  // Said before the validator, which would refuse the folder's own publisher first and never reach the plain sentence.
  if ((folder.document as { kind?: unknown }).kind === 'add-on') {
    findings.push(error(at('kind').file, 'kind', 'is an add-on. An app folder holds an app. An add-on is a package: Admin → Add-ons installs it.'));
    return result(null);
  }
  const validated = validateManifest(folder.document, { allowLocalPublisher: true, incoming: true });
  for (const warning of validated.warnings) findings.push({ level: 'warn', ...at(warning.path), message: warning.message });
  if (!validated.ok) {
    for (const issue of validated.issues) findings.push({ level: 'error', ...at(issue.path), message: issue.message });
    return result(null);
  }
  if (isAddOnManifest(validated.manifest)) {
    findings.push(error(at('kind').file, 'kind', 'is an add-on. An app folder holds an app.'));
    return result(null);
  }
  const manifest = validated.manifest;
  const addOns = opts.addOns;

  // A word this Adminium reads and does not run yet: refused here, where it is written, not part way through an apply.
  for (const word of unbuiltInManifest(folder.document)) {
    const where = at(word.path);
    findings.push(
      error(where.file, where.path, `uses "${word.word}", which Adminium ${word.release} runs and this Adminium ${opts.version} does not. Take it out, or run this folder on Adminium ${word.release}.`),
    );
  }

  // A total over a link without an index: Adminium makes one, and the author learns which.
  for (const link of totalLinksWithoutIndex(manifest)) {
    const t = manifest.requiredSchema.tables.findIndex((table) => table.ref === link.table);
    const where = at(`requiredSchema.tables.${String(t)}.columns.${String(manifest.requiredSchema.tables[t]!.columns.findIndex((column) => column.ref === link.column))}`);
    findings.push({
      level: 'note',
      ...where,
      message: `"${link.table}.${link.column}" has no index, and ${listed(link.totals)} ${link.totals.length === 1 ? 'is' : 'are'} added up over it. Adminium makes one. To have it in the manifest, write "index": true on the column.`,
    });
  }

  if (manifest.key !== key) {
    findings.push(error(at('key').file, 'key', `is "${manifest.key}", and the folder is apps/${key}. They must be the same.`));
  }
  const minimum = manifest.compatibility.minAdminiumVersion;
  if (!meetsMinimum(minimum, opts.version)) {
    findings.push(
      error(at('compatibility.minAdminiumVersion').file, 'compatibility.minAdminiumVersion', `is ${minimum}, and this is Adminium ${opts.version}.`),
    );
  }

  // A site's app holds only what a site may (the allow-list templates are held to too), at every check of it: a hand
  // edit, a canvas save and the Designer's turn meet it alike. And it is drawn by Adminium: no build of its own.
  if (isSiteApp(folder.dir)) {
    for (const issue of templateManifestIssues(folder.document)) {
      const where = at(issue.path.join('.'));
      findings.push(error(where.file, where.path, issue.message));
    }
    // Its lists compile as the site door compiles them: one that does not would leave them all closed.
    for (const issue of siteAccessIssues(manifest)) {
      const where = at(issue.path.join('.'));
      findings.push(error(where.file, where.path, issue.message));
    }
    if (ownBuild) findings.push(error(appPath(key, APP_BUILD_JSON), '', 'is a build of the app’s own, and a site is drawn by Adminium: take it out.'));
  }

  if (ownBuild) sides = SIDES.filter((side) => manifest.frontends.some((frontend) => frontend.side === side && frontend.kind === 'spa'));
  // Every screen the manifest declares has its code, and the reverse.
  // The phone side: declared and there, or neither; and its folder holds nothing Expo would run unasked.
  const declaresPhone = manifest.frontends.some((frontend) => frontend.side === PHONE_SIDE);
  if (declaresPhone && !phone) {
    const index = manifest.frontends.findIndex((frontend) => frontend.side === PHONE_SIDE);
    findings.push(error(at(`frontends.${String(index)}`).file, `frontends.${String(index)}`, `declares a phone side, and ${appPath(key, PHONE_SIDE, 'App.tsx')} does not exist.`));
  }
  if (!declaresPhone && phone) findings.push(error(appPath(key, PHONE_SIDE), '', "has code, and the manifest's frontends do not list a mobile side."));
  if (declaresPhone || phone) for (const problem of phoneShapeProblems(root, key)) findings.push(error(problem.file, '', problem.message));

  for (const [index, frontend] of ownBuild ? [] : manifest.frontends.entries()) {
    if (frontend.side === PHONE_SIDE) continue;
    const built = sides.includes(frontend.side);
    if (frontend.kind === 'spa' && !built) {
      findings.push(
        error(
          at(`frontends.${String(index)}`).file,
          `frontends.${String(index)}`,
          `declares a ${frontend.side} side, and ${appPath(key, frontend.side, 'src', 'main.tsx')} does not exist.`,
        ),
      );
    }
    if (frontend.kind === 'none' && built) {
      findings.push(
        error(at(`frontends.${String(index)}.kind`).file, `frontends.${String(index)}.kind`, `is "none", and ${appPath(key, frontend.side)}/ has code. Make it "spa".`),
      );
    }
  }
  for (const side of ownBuild ? [] : sides) {
    if (!manifest.frontends.some((frontend) => frontend.side === side)) {
      findings.push(error(appPath(key, side), '', `has code, and the manifest's frontends do not list a ${side} side.`));
    }
  }

  /** The files read whole only by `checkAppWithFiles`. */
  const models: SampleModel[] = [];
  pendingModels.set(findings, models);
  /**
   * A sample file's own files: each in seeds/, there, the file its sha256
   * names, and kept as the add keeps it (`apps/sample-files.ts`): an SVG the
   * cleaner takes, within its kind's public cap and every column's
   * `maxBytes` that a row gives it to. A model is read whole by
   * `checkAppWithFiles`, which can wait for it.
   */
  const assetFindings = (bundle: SampleBundle, where: string, columnsOf: (table: SampleBundle['tables'][number]) => readonly SampleColumn[] | undefined): void => {
    // The smallest `maxBytes` of a column some row gives each file to.
    const capOf = new Map<string, { column: string; maxBytes: number }>();
    for (const table of bundle.tables) {
      const columns = columnsOf(table);
      for (const row of table.rows) {
        for (const [ref, value] of Object.entries(row)) {
          const given = sampleDirective(value);
          const maxBytes = columns?.find((column) => column.ref === ref)?.rules?.file?.maxBytes;
          if (given?.kind !== 'asset' || maxBytes === undefined) continue;
          const held = capOf.get(given.label);
          if (held === undefined || maxBytes < held.maxBytes) capOf.set(given.label, { column: `${table.ref}.${ref}`, maxBytes });
        }
      }
    }
    for (const [label, asset] of Object.entries(bundle.assets)) {
      const path = join(folder.dir, asset.file);
      if (asset.file.split('/').includes('..')) {
        findings.push(error(where, `assets.${label}`, `names ${asset.file}, which leaves seeds/.`));
        continue;
      }
      if (!existsSync(path)) {
        findings.push(error(where, `assets.${label}`, `names ${asset.file}, which does not exist.`));
        continue;
      }
      const bytes = readFileSync(path);
      const actual = createHash('sha256').update(bytes).digest('hex');
      if (actual !== asset.sha256) {
        findings.push(error(where, `assets.${label}.sha256`, `is not the sha256 of ${asset.file}, which is ${actual}.`));
        continue;
      }
      let kept: ReturnType<typeof sampleFileAsKept>;
      try {
        kept = sampleFileAsKept(bytes, asset.file);
      } catch (cause) {
        if (!(cause instanceof SampleFileRefused)) throw cause;
        findings.push(error(where, `assets.${label}`, cause.message));
        continue;
      }
      const cap = capOf.get(label);
      if (cap !== undefined && kept.bytes.length > cap.maxBytes) {
        findings.push(error(where, `assets.${label}`, `names ${asset.file}, ${String(kept.bytes.length)} bytes, and "${cap.column}" takes files of at most ${String(cap.maxBytes)} bytes.`));
        continue;
      }
      if (kept.kind === 'glb' || kept.kind === 'stl' || kept.kind === '3mf') models.push({ where, label, path, bytes, file: asset.file });
    }
  };
  /**
   * A sample file's words that came after the floor the manifest declares:
   * an Adminium that old adds the rows without the files, or refuses them,
   * so the floor is raised instead (the same rule the validator holds a
   * manifest's own words to, read here because they live in the files).
   */
  const sampleFloorFindings = (bundle: SampleBundle, where: string, section: string | null): void => {
    const words: ManifestWordName[] = [];
    const namesAsset = bundle.tables.some((table) => table.rows.some((row) => Object.values(row).some((value) => sampleDirective(value)?.kind === 'asset')));
    if (section !== null && (Object.keys(bundle.assets).length > 0 || namesAsset)) words.push('sampleData.addOns.assets');
    if (Object.values(bundle.assets).some((asset) => PRODUCT_ASSET_FILE_KINDS.has(sampleFileKindOf(asset.file) ?? ''))) words.push('sampleData.productAssets');
    if (Object.values(bundle.assets).some((asset) => sampleFileKindOf(asset.file) === 'pdf')) words.push('sampleData.pdfAssets');
    if (samplePointsAhead(bundle)) words.push('sampleData.pointsAhead');
    for (const word of words) {
      const needs = WORD_FLOORS[word];
      if (needs === undefined || meetsMinimum(needs, manifest.compatibility.minAdminiumVersion)) continue;
      const what =
        word === 'sampleData.addOns.assets'
          ? `ships files with its rows for "${section ?? ''}"`
          : word === 'sampleData.pdfAssets'
            ? 'gives a PDF to a sample row'
            : word === 'sampleData.pointsAhead'
              ? 'points a sample row at one further down the file'
              : 'gives an SVG or a model file to a sample row';
      findings.push(
        error(where, word === 'sampleData.pointsAhead' ? 'tables' : 'assets', `${what} ("${word}"), which Adminium ${needs} and later add, and compatibility.minAdminiumVersion is ${manifest.compatibility.minAdminiumVersion}: set it to ${needs} or later.`),
      );
    }
  };
  const ownColumns = (table: SampleBundle['tables'][number]): readonly SampleColumn[] | undefined => manifest.requiredSchema.tables.find((candidate) => candidate.ref === table.ref)?.columns;

  // The sample data: there, readable, and about this app's tables.
  const sample = manifest.sampleData?.file;
  if (sample !== undefined) {
    const file = join(folder.dir, sample);
    const where = appPath(key, sample);
    if (!existsSync(file)) {
      findings.push(error(where, '', 'is named by sampleData.file and does not exist.'));
    } else {
      try {
        const parsed = sampleBundleSchema.safeParse(JSON.parse(readFileSync(file, 'utf8')));
        if (!parsed.success) {
          for (const issue of parsed.error.issues) findings.push(error(where, issue.path.map(String).join('.'), issue.message));
        } else {
          for (const issue of sampleBundleIssues(parsed.data, manifest)) findings.push(error(where, issue.path, issue.message));
          assetFindings(parsed.data, where, ownColumns);
          sampleFloorFindings(parsed.data, where, null);
        }
      } catch (cause) {
        findings.push(error(where, '', `not valid JSON: ${cause instanceof Error ? cause.message : String(cause)}`));
      }
    }
  }

  // Its rows for each add-on it names: there, readable, for that add-on, and about tables the two declare.
  for (const [addOnKey, section] of Object.entries(manifest.sampleData?.addOns ?? {})) {
    const where = appPath(key, section.file);
    const file = join(folder.dir, section.file);
    if (!existsSync(file)) {
      findings.push(error(where, '', `is named by sampleData.addOns.${addOnKey}.file and does not exist.`));
      continue;
    }
    try {
      const parsed = sampleBundleSchema.safeParse(JSON.parse(readFileSync(file, 'utf8')));
      if (!parsed.success) {
        for (const issue of parsed.error.issues) findings.push(error(where, issue.path.map(String).join('.'), issue.message));
        continue;
      }
      if (parsed.data.addOn !== undefined && parsed.data.addOn !== addOnKey) {
        findings.push(error(where, 'addOn', `is "${parsed.data.addOn}", and the manifest lists this file under "${addOnKey}".`));
      }
      for (const issue of sampleSectionIssues(parsed.data, manifest, addOns?.get(addOnKey))) findings.push(error(where, issue.path, issue.message));
      const addOnTables = addOns?.get(addOnKey)?.requiredSchema?.tables ?? [];
      assetFindings(parsed.data, where, (table) => (table.own === true ? ownColumns(table) : addOnTables.find((candidate) => candidate.ref === table.ref)?.columns));
      sampleFloorFindings(parsed.data, where, addOnKey);
      if (addOns?.has(addOnKey) !== true) {
        findings.push({ level: 'note', file: where, path: '', message: `its tables of "${addOnKey}" are checked when it is applied: that add-on is not in sight here.` });
      }
    } catch (cause) {
      findings.push(error(where, '', `not valid JSON: ${cause instanceof Error ? cause.message : String(cause)}`));
    }
  }

  // A link into an add-on's table: with the add-on in sight, the table is one of its, and the column can hold its key.
  manifest.requiredSchema.tables.forEach((table, t) => {
    table.columns.forEach((column, c) => {
      const link = column.rules?.addOnLink;
      const addOn = link === undefined ? undefined : addOns?.get(link.addOn);
      if (link === undefined || addOn === undefined) return;
      const where = at(`requiredSchema.tables.${String(t)}.columns.${String(c)}.rules.addOnLink`);
      const target = (addOn.requiredSchema?.tables ?? []).find((candidate) => candidate.ref === link.table);
      if (target === undefined) {
        findings.push(error(where.file, where.path, `links into "${link.addOn}.${link.table}", and ${addOn.name} ${addOn.version} has no such table.`));
        return;
      }
      const keyType = target.columns.find((candidate) => candidate.role === 'pk')?.type ?? 'int';
      const holds = keyType === 'text' ? column.type === 'text' : column.type === 'int' || column.type === 'bigint';
      if (!holds) {
        findings.push(error(where.file, where.path, `"${table.ref}.${column.ref}" is ${column.type}, and the key of "${link.addOn}.${link.table}" is ${keyType}: it cannot hold it (ADD_ON_LINK_MISMATCH).`));
      }
    });
  });

  // A rule that asks an add-on the price: with the add-on in sight, it is one that answers, and the rule's links and posting are its.
  manifest.requiredSchema.tables.forEach((table, t) => {
    const addOn = table.adjust === undefined ? undefined : addOns?.get(table.adjust.by.addOn);
    if (addOn === undefined) return;
    const issue = hostAdjustIssue(table, manifest.requiredSchema.tables, addOn);
    const where = at(`requiredSchema.tables.${String(t)}.adjust`);
    if (issue !== null) findings.push(error(where.file, where.path, issue));
  });

  // A rule that posts into an add-on's ledger: with the add-on in sight, every name in it is one of the add-on's.
  manifest.requiredSchema.tables.forEach((table, t) => {
    (table.postings ?? []).forEach((posting, p) => {
      const addOn = addOns?.get(posting.into.addOn);
      if (addOn === undefined) return;
      const issue = hostPostingIssue(posting, addOn);
      const where = at(`requiredSchema.tables.${String(t)}.postings.${String(p)}`);
      if (issue !== null) {
        findings.push(error(where.file, where.path, issue));
        return;
      }
      // What is taken and never given back: said while the row it follows has a state to be cancelled into.
      const phases = (declaredLedgers(addOn).find((ledger) => ledger.id === posting.into.ledger)?.actions[posting.into.action]?.phases ?? []) as readonly string[];
      if (posting.reverse !== undefined || !phases.includes('reverse')) return;
      const parent = posting.via === undefined ? undefined : table.columns.find((column) => column.ref === posting.via)?.references;
      const followed = parent === undefined ? table : manifest.requiredSchema.tables.find((candidate) => candidate.ref === parent);
      if (followed === undefined || (followed.states === undefined && !followed.columns.some((column) => column.type === 'enum'))) return;
      findings.push({
        level: 'warn',
        file: where.file,
        path: where.path,
        message: `This rule has no "reverse": what "${table.ref}" takes from ${posting.into.addOn}/${posting.into.ledger} is never given back, even when a row of "${followed.ref}" is cancelled or undone. Call post_to_ledger for this table again with "reverse" (the change that gives it back), unless it is meant to stay taken.`,
      });
    });
  });

  /*
   * What the install refuses of an app's own browser key, said here rather
   * than part way through an install. The validator does not know this one:
   * it is a rule about the key the install makes, not about the manifest's shape.
   */
  // The same hole written as two entries: POST in one, GET in the next.
  for (const index of anonymousAddAndRead(manifest.publicAccess ?? [], doorKeysOf(manifest))) {
    const where = at(`publicAccess.${String(index)}.methods`);
    findings.push(error(where.file, where.path, addAndReadRefusal((manifest.publicAccess ?? [])[index]?.table ?? '')));
  }
  (manifest.publicAccess ?? []).forEach((entry, index) => {
    // The install decides the same way (`manifest-public.ts`): a published app that installs must not be refused here once it is a folder's.
    if (openToAnyone(entry) && entry.methods.includes('POST') && entry.methods.includes('GET')) {
      const where = at(`publicAccess.${String(index)}.methods`);
      findings.push(
        error(
          where.file,
          where.path,
          `"${entry.table}" lets anyone add a row, so it may not also let anyone read one: every row could be read by guessing ids. ` +
            'Grant GET and POST on different tables, or make the readers sign in (claimedBy).',
        ),
      );
    }
  });

  // What an install refuses of the app's roles: a console grant, a wildcard, a table or page it does not have.
  for (const issue of roleIssues(manifest)) {
    const index = (manifest.roles ?? []).findIndex((role) => role.key === issue.role);
    const where = at(`roles.${String(Math.max(index, 0))}`);
    findings.push(error(where.file, where.path, issue.message));
  }

  // An app package carries no server code; a project's hooks and actions stay in the project.
  const serverCode = serverCodeSources(root);
  if (serverCode.length > 0) {
    findings.push({
      level: 'note',
      file: appPath(key),
      path: '',
      message: `this project has ${String(serverCode.length)} hook and action file(s). A packed app does not carry them: they stay in the project.`,
    });
  }
  for (const need of manifest.addOns?.requires ?? []) {
    findings.push({ level: 'note', file: at('addOns').file, path: 'requires', message: `needs the add-on "${need.key}" (${need.range}) on the Adminium it is installed on.` });
  }
  // A suggested add-on a posting rests on: without it that posting does nothing, which is worth saying once.
  const features = new Map((manifest.addOns?.features ?? []).map((feature) => [feature.id, feature.requires]));
  const rested = new Set<string>();
  for (const table of manifest.requiredSchema.tables) {
    for (const posting of (table as { postings?: readonly { needs?: string; into: { addOn: string } }[] }).postings ?? []) {
      if (posting.needs !== undefined && (features.get(posting.needs) ?? []).includes(posting.into.addOn)) rested.add(posting.into.addOn);
    }
  }
  for (const need of manifest.addOns?.suggests ?? []) {
    if (!rested.has(need.key)) continue;
    findings.push({ level: 'note', file: at('addOns').file, path: 'suggests', message: `posts into the add-on "${need.key}" (${need.range}) when it is connected; without it those postings do nothing.` });
  }

  return result(findings.some((finding) => finding.level === 'error') ? null : manifest, accessInWords(manifest, addOns));
}
