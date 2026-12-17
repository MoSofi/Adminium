// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHERE A QUIZ COMES FROM: THE APP'S `quiz` WORD, AS INSTALLED (plan 92, LA4).
 *
 * Only an app's manifest says a table holds attempts (the manifest check
 * refuses the word anywhere else), so the word is read from the app's
 * installed manifest, by the app's key: never from anything a browser sends.
 * The host (the row the rules are on) is the table the word's `host` link
 * points at; the person is the table its `person` link points at.
 *
 * Quizzes are on for the app while the forms add-on the word names is
 * installed here, attached to the app and switched on for it, its tables
 * are there, and the word's feature (`needs`) is on.
 */
import { isAddOnManifest, validateManifest, type Quiz } from '@adminium/manifest';
import { appTablesRepo, manifestsRepo, realTableOf, type MetaDb } from '@adminium/meta';

import type { AddOnInstalls } from '../apps/table-ref.js';
import type { ResolvedTable, SnapshotView } from '../crud/identifiers.js';
import { formsTablesOn, type FormsTables } from '../forms/files.js';

const NO_SECRETS = {
  encrypt: (): string => {
    throw new Error("reading an app's quiz word never stores a credential");
  },
  decrypt: (): string => {
    throw new Error("reading an app's quiz word never reads a credential");
  },
};

/** One attempts table of an app, with its tables as this database has them. */
export interface QuizSetup {
  app: string;
  word: Quiz;
  attempts: ResolvedTable;
  /** The table the rules are on (the word's `host` link points at it). */
  host: ResolvedTable;
  /** The people the attempts are of (the word's `person` link points at them). */
  people: ResolvedTable;
  /** A table of the app, by its ref; null when it is not here. */
  table: (ref: string) => ResolvedTable | null;
  /** The forms add-on's tables, while quizzes are on for the app; null when they are off. */
  forms: FormsTables | null;
}

/** The quiz word whose host is this table, of this app; null when none is. */
export async function quizOfHost(meta: MetaDb, installs: AddOnInstalls, view: SnapshotView, appKey: string, hostTableId: string): Promise<QuizSetup | null> {
  return (await quizzesOf(meta, installs, view, appKey)).find((one) => one.host.id === hostTableId) ?? null;
}

/** The quiz word on this attempts table, of whichever app made it; null when none is. */
export async function quizOfAttempts(meta: MetaDb, installs: AddOnInstalls, view: SnapshotView, attemptsTableId: string): Promise<QuizSetup | null> {
  const apps = new Set((await appTablesRepo(meta).forConnection(view.connectionId)).filter((record) => record.role === 'app').map((record) => record.appKey));
  for (const app of apps) {
    const found = (await quizzesOf(meta, installs, view, app)).find((one) => one.attempts.id === attemptsTableId);
    if (found !== undefined) return found;
  }
  return null;
}

/** Every attempts table of an app here, with whether quizzes are on for it. */
export async function quizzesOf(meta: MetaDb, installs: AddOnInstalls, view: SnapshotView, appKey: string): Promise<QuizSetup[]> {
  const connectionId = view.connectionId;
  const records = (await appTablesRepo(meta).forConnection(connectionId)).filter((record) => record.appKey === appKey);
  if (records.length === 0) return [];
  const resolve = (real: string): ResolvedTable | null => {
    try {
      return view.table(real);
    } catch {
      return view.linkTable(real);
    }
  };
  const entry = (await manifestsRepo(meta, NO_SECRETS).list('app')).find(
    (one) => one.row.manifestKey === appKey && (one.row.connectionId === connectionId || one.row.connectionId === null) && (one.row.status === 'installed' || one.row.status === 'disabled'),
  );
  if (entry === undefined) return [];
  const read = validateManifest(entry.document);
  if (!read.ok || isAddOnManifest(read.manifest)) return [];
  const table = (ref: string): ResolvedTable | null => {
    const record = records.find((one) => one.ref === ref);
    return record === undefined ? null : resolve(realTableOf(record));
  };
  const out: QuizSetup[] = [];
  for (const declared of read.manifest.requiredSchema?.tables ?? []) {
    const word = declared.quiz;
    if (word === undefined) continue;
    const linked = (column: string): string | null => {
      const found = declared.columns.find((one) => one.ref === column) as { references?: string } | undefined;
      return found?.references ?? null;
    };
    const hostRef = linked(word.host);
    const peopleRef = linked(word.person);
    const attempts = table(declared.ref);
    const host = hostRef === null ? null : table(hostRef);
    const people = peopleRef === null ? null : table(peopleRef);
    if (attempts === null || host === null || people === null) continue;
    const installed = installs.installed(connectionId, word.by.addOn);
    const forms = formsTablesOn(installs, connectionId).find((one) => one.addOn === word.by.addOn) ?? null;
    const on = installed !== null && installed.status === 'installed' && installed.hosts.get(appKey) === true && forms !== null && (word.needs === undefined || installs.featureOn(connectionId, appKey, word.needs));
    out.push({ app: appKey, word, attempts, host, people, table, forms: on ? forms : null });
  }
  return out;
}
