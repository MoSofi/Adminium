// SPDX-License-Identifier: AGPL-3.0-only
/**
 * AN APP'S SAMPLE QUIZ KEYS (plan 92, CF22).
 *
 * An app that ships sample quizzes for a forms add-on (its rows for the
 * add-on, `sampleData.addOns.<key>.file`) ships their keys in a file of their
 * own (`…quizKeys`, `adminium.quiz-keys/1`), each by the `@label` of its
 * form's row. They are kept once the rows are in: in Adminium's own store,
 * never in a table, marked sample. The key route shows the mark; a key staff
 * write there is theirs, and no longer sample.
 *
 * A sample key serves an attempt only while its form is still a sample row
 * (the quiz door asks, `door.ts`): a form someone took for a real exam reads
 * "unavailable" until its key is written again. "Remove sample data" takes
 * the sample keys of the forms it removes.
 */
import { formDefinitionSchema, quizKeyIssues, quizKeySchema } from '@adminium/add-on-contracts/forms';
import { formsOf, quizKeysFileSchema, type Manifest } from '@adminium/manifest';
import { quizStoreRepo, type MetaDb } from '@adminium/meta';

import type { ResolvedTable } from '../crud/identifiers.js';
import type { Row } from '../crud/mask.js';
import { jsonOf } from '../forms/catalog.js';
import { hashOf } from './keys.js';

/** A row a sample add wrote, as `sample-data.ts` lists it. */
export interface SampleWritten {
  ref: string;
  label: string | null;
  table: ResolvedTable;
  key: Row;
}

export interface KeepSampleKeysInput {
  meta: MetaDb;
  connectionId: string;
  /** The app's manifest, and a reader of its own files. */
  app: { key: string; version: string; manifest: Manifest };
  readFile(key: string, version: string, path: string): Promise<{ bytes: Buffer }>;
  /** The add-on the rows were for, and its manifest. */
  addOn: { key: string; manifest: Manifest };
  wrote: readonly SampleWritten[];
  /** A row as it now stands, by its table and key. */
  readRow(table: ResolvedTable, key: Row): Promise<Row | null>;
  warn?: ((fields: Record<string, unknown>, message: string) => void) | undefined;
}

/**
 * Keeps the sample keys of the quizzes an add stored, each against its form's
 * published copy; a key that does not fit its quiz is left out, and the log
 * says so: that quiz reads "unavailable" until staff write one. Never fails
 * the add: the rows are in.
 */
export async function keepSampleQuizKeys(input: KeepSampleKeysInput): Promise<number> {
  const { app, addOn } = input;
  if (app.manifest.kind !== 'app') return 0;
  const file = app.manifest.sampleData?.addOns?.[addOn.key]?.quizKeys;
  const block = addOn.manifest.kind === 'add-on' ? formsOf(addOn.manifest) : null;
  if (file === undefined || block === null) return 0;
  let keys: Record<string, unknown>;
  try {
    const read = quizKeysFileSchema.safeParse(JSON.parse((await input.readFile(app.key, app.version, file)).bytes.toString('utf8')));
    if (!read.success) throw new Error(read.error.issues.map((issue) => issue.message).join('; '));
    keys = read.data.keys;
  } catch (error) {
    input.warn?.({ app: app.key, addOn: addOn.key, file, err: error }, 'sample quiz keys: the file does not read; its quizzes have no key');
    return 0;
  }
  const store = quizStoreRepo(input.meta);
  let kept = 0;
  for (const written of input.wrote) {
    if (written.label === null || written.ref !== `${addOn.key}:${block.forms}`) continue;
    const given = keys[written.label];
    if (given === undefined) continue;
    const row = await input.readRow(written.table, written.key);
    const key = quizKeySchema.safeParse(given);
    const published = jsonOf(row?.['published']) as { definition?: unknown } | null | undefined;
    const definition = formDefinitionSchema.safeParse(published?.definition);
    const formKey = written.table.primaryKey.length === 1 ? written.key[written.table.primaryKey[0]!] : undefined;
    if (row === null || formKey === undefined || !key.success || !definition.success || quizKeyIssues(definition.data, key.data).length > 0) {
      input.warn?.({ app: app.key, addOn: addOn.key, label: written.label }, 'sample quiz keys: a key does not fit its quiz; that quiz has no key');
      continue;
    }
    const text = JSON.stringify(key.data);
    await store.writeKey({ connectionId: input.connectionId, addOn: addOn.key, formKey: String(formKey), key: text, hash: hashOf(text), sample: true, updatedBy: null });
    kept += 1;
  }
  return kept;
}

/** The sample keys of the forms a removal took away (a forms table's rows, by its `table.formsPart` rule); a key staff wrote stays. */
export async function dropSampleQuizKeys(meta: MetaDb, connectionId: string, removed: readonly { addOn: string; table: ResolvedTable; pk: Row }[]): Promise<void> {
  const byAddOn = new Map<string, string[]>();
  for (const { addOn, table, pk } of removed) {
    const key = table.primaryKey.length === 1 ? pk[table.primaryKey[0]!] : undefined;
    if (key === undefined || key === null) continue;
    byAddOn.set(addOn, [...(byAddOn.get(addOn) ?? []), String(key)]);
  }
  for (const [addOn, keys] of byAddOn) await quizStoreRepo(meta).dropSampleKeys(connectionId, addOn, keys);
}
