// SPDX-License-Identifier: MIT
/**
 * The edit form of a table's row, as both pages that edit one build it: the
 * list (`PageCrud`) and the record page (`PageRecord`). One builder, so the
 * same row edits with the same fields, in the same order, under the same words
 * on both. The record page's dialog was once the flat stack of columns, which
 * showed a designed form's table as raw enum values and type badges.
 */
import { useEffect, useMemo, useState } from 'react';

import { formDocumentFor, type CrudFormConfig, type FormColumnFact, type FormRelationFact } from '../../page-config/index.js';
import type { GridColumnSpec } from '../../families/tables/column-spec.js';
import type { ControlOption } from './controls/index.js';
import type { CrudApi, CrudRow } from './crud-api.js';
import { MAX_CHILD_ROWS, type ChildFacts, type ChildRow } from './RecordForm.js';

/**
 * THE FORM DOCUMENT. A page carries one only when somebody designed a
 * form; with none it is derived from the live column facts, which is what
 * makes the dialog follow the table rather than the day the page was made.
 *
 * With no facts at all (an older server, a page with no source table) there
 * is nothing to derive from: `null`, and the form renders the flat stack of
 * the columns it is given.
 *
 * THE STORED SPEC WINS over the server's freshly-built one, because the
 * derivation stamps a control per column and a control chosen from the wrong
 * spec is frozen into the document before any renderer sees it. What the page
 * knows and the schema does not: an admin bound this page's attachments to a
 * column, which makes it a FILE column for this page and a plain `text` column
 * everywhere else.
 */
export function editFormDocumentOf(
  form: CrudFormConfig | null | undefined,
  formColumns: readonly FormColumnFact[] | undefined,
  formRelations: readonly FormRelationFact[] | undefined,
  columns: readonly GridColumnSpec[],
): CrudFormConfig | null {
  if (formColumns === undefined || formColumns.length === 0) return null;
  const stored = new Map(columns.map((column) => [column.name, column]));
  const merged = formColumns.map((fact) => {
    const own = stored.get(String((fact.spec as { name?: unknown }).name ?? ''));
    return own === undefined ? fact : { ...fact, spec: { ...fact.spec, ...own } };
  });
  return formDocumentFor(form ?? null, {
    columns: merged,
    ...(formRelations === undefined ? {} : { relations: formRelations }),
  });
}

/**
 * The columns the FORM renders, which is not the same list as a grid's: every
 * column of the table, in table order, with the spec the server built from the
 * effective schema. The stored spec wins where there is one: it carries what
 * an admin edited on this page (a label, a file block, an enum tone), which the
 * server's freshly-built spec knows nothing about.
 */
export function editableColumnsOf(
  columns: readonly GridColumnSpec[],
  formColumns: readonly FormColumnFact[] | undefined,
): readonly GridColumnSpec[] {
  if (formColumns === undefined || formColumns.length === 0) return columns;
  const stored = new Map(columns.map((column) => [column.name, column]));
  return formColumns.map((fact) => {
    const specced = fact.spec as unknown as GridColumnSpec;
    return stored.get(specced.name) ?? specced;
  });
}

/**
 * The line-items tables a form lists. The page's reply describes every table
 * whose rows point at this one (a product's variants, and its order lines);
 * only those the form shows are read for an edit, and only they are saved.
 */
export function listedChildFacts(
  document: CrudFormConfig | null,
  childFacts: Readonly<Record<string, ChildFacts>> | undefined,
): Readonly<Record<string, ChildFacts>> | undefined {
  if (childFacts === undefined) return undefined;
  const listed = new Set(
    (document?.sections ?? []).flatMap((section) =>
      section.fields.flatMap((field) => ('relation' in field && field.control === 'child-rows' ? [field.relation] : [])),
    ),
  );
  return Object.fromEntries(Object.entries(childFacts).filter(([relationId]) => listed.has(relationId)));
}

/**
 * The lines each line-items field already holds, for the row being edited.
 * One read per relation while `record` is set (the dialog is asked for), and
 * none at all for a form with no such field.
 *
 * `pending` while the read is out: the form takes its lines once, when it
 * mounts, so a dialog opened before they arrive would show none and keep
 * showing none. The caller holds the dialog until they are in.
 *
 * A save sends every line-items field the form holds and the server makes the
 * record's lines exactly those, so a read that FAILED (a dropped connection, a
 * 500, a refusal) is `unread` rather than "no lines": the caller leaves that
 * field out of the form (`readChildFacts`) and the record keeps its lines. A
 * host that cannot read related rows at all reads none of them.
 */
export function useEditChildren(
  record: CrudRow | null,
  childFacts: Readonly<Record<string, ChildFacts>> | undefined,
  api: CrudApi,
): { children: Record<string, ChildRow[]> | undefined; unread: ReadonlySet<string>; pending: boolean } {
  const [read, setRead] = useState<{ record: CrudRow; children: Record<string, ChildRow[]>; unread: ReadonlySet<string> } | null>(null);
  const readRelated = api.listRelated?.bind(api);
  const wanted = Object.entries(childFacts ?? {});
  const asked = record !== null && wanted.length > 0;
  const reads = asked && readRelated !== undefined;
  useEffect(() => {
    if (!reads || record === null || readRelated === undefined) {
      setRead(null);
      return;
    }
    let alive = true;
    const unread = new Set<string>();
    void Promise.all(
      wanted.map(async ([relationId, fact]) => {
        try {
          const rows = await readRelated({
            table: fact.table,
            column: fact.foreignColumn,
            value: record[fact.parentKeyColumn],
            limit: MAX_CHILD_ROWS,
          });
          return [
            [
              relationId,
              rows.map((row) => ({
                key: Object.fromEntries(fact.primaryKey.map((name: string) => [name, row[name]])),
                values: row,
              })),
            ] as const,
          ];
        } catch {
          unread.add(relationId);
          return [];
        }
      }),
    ).then((entries) => {
      if (alive) setRead({ record, children: Object.fromEntries(entries.flat()), unread });
    });
    return () => {
      alive = false;
    };
    // `wanted` and `readRelated` are made from `childFacts` and `api` on every draw.
  }, [record, childFacts, api]);
  // A host that cannot read the lines: every line-items field is unread, the same set on every draw.
  const none = useMemo(() => new Set(Object.keys(childFacts ?? {})), [childFacts]);
  if (asked && !reads) return { children: undefined, unread: none, pending: false };
  const held = reads && read?.record === record ? read : undefined;
  return { children: held?.children, unread: held?.unread ?? NONE_UNREAD, pending: reads && held === undefined };
}

/**
 * The line-items tables an edit form may offer: those whose lines were read.
 * One left out is said in its place by the form ("not available") and is never
 * sent, so the save leaves its lines as they are.
 */
export function readChildFacts(
  childFacts: Readonly<Record<string, ChildFacts>> | undefined,
  unread: ReadonlySet<string>,
): Readonly<Record<string, ChildFacts>> | undefined {
  if (childFacts === undefined || unread.size === 0) return childFacts;
  return Object.fromEntries(Object.entries(childFacts).filter(([relationId]) => !unread.has(relationId)));
}

/** What a record links to, per relation, and the relations whose read failed. */
export interface RecordLinks {
  links: Record<string, ControlOption[]>;
  /** Relations this caller could not read: the form neither shows nor sends them. */
  unread: ReadonlySet<string>;
}

/**
 * One read per relation of what the record links to, with names. A read that
 * fails is UNREAD rather than empty: a save replaces each link field's set with
 * what the form holds, so an empty set standing in for "could not read" would
 * unlink everything the record had.
 */
export async function readRecordLinks(
  readLinks: NonNullable<CrudApi['links']>,
  recordId: string,
  relations: readonly FormRelationFact[],
): Promise<RecordLinks> {
  const unread = new Set<string>();
  const entries = await Promise.all(
    relations.map(async (relation) => {
      try {
        const rows = await readLinks(recordId, relation.relationId);
        return [
          [
            relation.relationId,
            rows.map((row) => ({
              value: row.key,
              label: row.name,
              ...(row.detail === undefined ? {} : { description: row.detail }),
            })),
          ] as const,
        ];
      } catch {
        unread.add(relation.relationId);
        return [];
      }
    }),
  );
  return { links: Object.fromEntries(entries.flat()), unread };
}

/**
 * The link relations an edit form may offer: those whose links were read. One
 * left out is said in its place by a designed form ("not available") and is
 * never sent, so the save leaves its links as they are.
 */
export function readRelations(
  relations: readonly FormRelationFact[] | undefined,
  unread: ReadonlySet<string>,
): readonly FormRelationFact[] | undefined {
  if (relations === undefined || unread.size === 0) return relations;
  return relations.filter((relation) => !unread.has(relation.relationId));
}

/**
 * The links of the row being edited, read while `record` is set (the dialog is
 * asked for). `pending` while the read is out: the form takes its links once,
 * as it mounts, so the caller holds the dialog until they are in.
 */
export function useEditLinks(
  record: CrudRow | null,
  recordId: string | null,
  relations: readonly FormRelationFact[] | undefined,
  api: CrudApi,
): RecordLinks & { pending: boolean } {
  const [read, setRead] = useState<{ record: CrudRow; links: RecordLinks } | null>(null);
  const readLinks = api.links?.bind(api);
  const reads = record !== null && recordId !== null && readLinks !== undefined && (relations ?? []).length > 0;
  useEffect(() => {
    if (!reads || record === null || recordId === null || readLinks === undefined) {
      setRead(null);
      return;
    }
    let alive = true;
    void readRecordLinks(readLinks, recordId, relations ?? []).then((links) => {
      if (alive) setRead({ record, links });
    });
    return () => {
      alive = false;
    };
    // `readLinks` is made from `api` on every draw.
  }, [record, recordId, relations, api]);
  const held = reads && read?.record === record ? read.links : undefined;
  return { links: held?.links ?? {}, unread: held?.unread ?? NONE_UNREAD, pending: reads && held === undefined };
}

const NONE_UNREAD: ReadonlySet<string> = new Set();
