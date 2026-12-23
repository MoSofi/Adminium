// SPDX-License-Identifier: MIT
/**
 * Whether what a stored posting hears fits what the installed add-on tells:
 * judged with both tables at hand, which no manifest has. At a run, a column
 * that does not fit is left out and said in the log; a rule an owner draws is
 * refused with the sentence.
 */
import { formulaColumns, heardColumns, hearingIssues, type AddOnManifest, type AnswerSide, type LedgerAction } from '@adminium/manifest';

import type { EffectiveModel, EffectiveTable } from '../connections/effective-schema.js';

type Posting = NonNullable<EffectiveTable['postings']>[number];

/** What a database's column type is in a manifest's words. */
const TYPES: Readonly<Record<string, string>> = { varchar: 'text', integer: 'int', boolean: 'bool', timestamp: 'timestamptz' };

/** The values a column takes when it takes only some: its own list, or the database's. */
export function listedValues(table: Pick<EffectiveTable, 'columns'>, enums: readonly { id: string; values: readonly string[] }[] | undefined, name: string): readonly string[] | undefined {
  const column = table.columns.find((one) => one.name === name);
  const options = column?.options as { values?: readonly { value: unknown }[] } | undefined;
  if (options?.values !== undefined) return options.values.map((one) => String(one.value));
  return column === undefined || column.enumRef === null ? undefined : enums?.find((one) => one.id === column.enumRef)?.values;
}

function toldSide(manifest: AddOnManifest, table: string, name: string): AnswerSide | undefined {
  const column = (manifest.requiredSchema?.tables ?? []).find((one) => one.ref === table)?.columns.find((one) => one.ref === name) as { type: string; enum?: readonly string[]; maxLength?: number } | undefined;
  return column === undefined ? undefined : { type: column.type, maxLength: column.maxLength, ...(column.enum === undefined ? {} : { values: column.enum }) };
}

/** Each column that hears and does not fit, with its sentence. `lists: false`: by kind alone, not by the values a list takes. */
export function hearsMisfits(posting: Posting, table: EffectiveTable, manifest: AddOnManifest, action: LedgerAction, enums: Parameters<typeof listedValues>[1], lists = true): { column: string; message: string }[] {
  if (posting.hears === undefined) return [];
  return hearingIssues(
    posting.hears,
    { name: posting.into.action, tells: action.tells },
    {
      told: (name) => toldSide(manifest, action.tells!.table, name),
      hearing: (name) => {
        const column = table.columns.find((one) => one.name === name);
        const values = lists ? listedValues(table, enums, name) : undefined;
        return column === undefined ? undefined : { type: TYPES[column.logicalType] ?? column.logicalType, ...(lists && typeof column.maxLength === 'number' ? { maxLength: column.maxLength } : {}), ...(values === undefined ? {} : { values }) };
      },
    },
  );
}

/** The columns a formula column is worked out from; none for any other. */
function formulaReads(table: EffectiveTable, name: string): string[] {
  const formula = table.columns.find((one) => one.name === name)?.formula;
  return formula === undefined ? [] : formulaColumns(formula);
}

/** Why an owner's rule may not hear what it names, or null. `decided`: the columns the table's other rules write. */
export function ownerHearsIssue(input: { posting: Posting; table: EffectiveTable; model: Pick<EffectiveModel, 'tables' | 'relations'> & { enums?: Parameters<typeof listedValues>[1] }; manifest: AddOnManifest; action: LedgerAction; decided: ReadonlySet<string>; read: ReadonlySet<string> }): string | null {
  const { posting, table, manifest, action, decided, read } = input;
  if (posting.hears !== undefined && posting.receipt === undefined) return `${table.name} needs a column for the receipt of this rule, so an answer finds its own row: a whole number that may be empty.`;
  if (posting.hears === undefined && posting.receipt !== undefined) return 'A receipt is kept for the answers a rule hears, and this one hears none.';
  // Each formula the rule reads is worked out from columns too: an answer among those would be handed back all the same.
  const reads = new Set(read);
  for (const name of reads) for (const from of formulaReads(table, name)) reads.add(from);
  const named = heardColumns([posting]);
  for (const name of named) {
    const at = `${table.name}.${name}`;
    const column = table.columns.find((one) => one.name === name);
    if (column === undefined) return `${table.name} has no column "${name}" to hear an answer in.`;
    if (column.isPrimaryKey) return `${at} is the row's key: an answer is never written there.`;
    if (table.states?.column === name) return `${at} keeps the row's state, which its own moves decide.`;
    if (!column.nullable) return `${at} is empty until the add-on answers, and it may not be empty.`;
    if (decided.has(name)) return `${at} is decided by another rule, so no answer is written there.`;
    if (named.indexOf(name) !== named.lastIndexOf(name)) return `${at} is named twice by this rule: the receipt has a column of its own.`;
    if (name === posting.receipt && column.logicalType !== 'integer' && column.logicalType !== 'bigint') return `${at} keeps the rule's receipt, which is a whole number.`;
    if (column.default !== null && column.default !== undefined) return `${at} is empty until the add-on answers, so it has no default.`;
    if (reads.has(name)) return `${at} is read by this rule: what an add-on answers is not handed back to one.`;
  }
  const misfit = hearsMisfits(posting, table, manifest, action, input.model.enums)[0];
  return misfit === undefined ? null : `${misfit.message[0]!.toUpperCase()}${misfit.message.slice(1)}.`;
}
