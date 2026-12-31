// SPDX-License-Identifier: MIT
/**
 * SCHEMAS KEPT FROM BEFORE THE CHOICES WERE READ RIGHT.
 *
 * What a table may hold is judged by the schema as it was last read, and a
 * running server reads it again only when something asks for it. Up to 0.4.30
 * a check was read wrongly in two cases: MySQL's letters beyond English
 * (`café` kept as `cafÃ©`), and a choice with a bracket in it (`Small (30 cm)`
 * ended the list). So a schema kept with either is read again once, as a job
 * at the start: nobody presses anything, and no table is touched.
 *
 * A right schema that only looks like one (a choice that IS `Ã©`) is read
 * again at each start and found the same, which writes nothing.
 */
import { expressionText } from '@adminium/adapter-mysql';
import { parseDatabaseModel, parseEnumCheck, type DatabaseModel } from '@adminium/engine';
import { snapshotsRepo, type MetaDb } from '@adminium/meta';

import { INTROSPECT_JOB_KIND } from './introspect.js';
import type { ConnectionManager } from './manager.js';

/** Whether a kept schema holds a check, a default or an index as an earlier version misread it. */
export function isMisread(model: DatabaseModel): boolean {
  const garbled = (text: string | null | undefined): boolean => model.dialect === 'mysql' && typeof text === 'string' && expressionText(text) !== text;
  return model.tables.some((table) => {
    if (table.columns.some((column) => column.default?.kind === 'expression' && garbled(column.default.text))) return true;
    if (table.indexes.some((index) => garbled(index.expression))) return true;
    const names = table.columns.map((column) => column.name);
    return table.checks.some((check) => {
      if (garbled(check.expression)) return true;
      // A quote in a choice was kept with MySQL's backslash before it.
      if (model.dialect === 'mysql' && check.expression.includes('\\')) return true;
      const listed = parseEnumCheck(check.expression, names);
      if (listed === null || !listed.values.some((value) => /[)\]]/.test(value))) return false;
      const kept = model.enums.find((one) => one.id === `${table.id}.${listed.column}`);
      return kept === undefined || (kept.source === 'check' && listed.values.length > kept.values.length);
    });
  });
}

/** Asks for each connection whose kept schema was misread to be read again; answers their ids. */
export async function readMisreadAgain(deps: {
  meta: MetaDb;
  manager: Pick<ConnectionManager, 'connections'>;
  enqueue: (job: { kind: string; payload: { connectionId: string }; dedupeKey: string }) => Promise<unknown>;
}): Promise<string[]> {
  const asked: string[] = [];
  for (const connection of await deps.manager.connections.list()) {
    if (connection.disabled) continue;
    const kept = await snapshotsRepo(deps.meta).latest(connection.id);
    if (kept === null || kept.source !== 'introspection' || !isMisread(parseDatabaseModel(kept.schema))) continue;
    await deps.enqueue({ kind: INTROSPECT_JOB_KIND, payload: { connectionId: connection.id }, dedupeKey: `introspect:${connection.id}` });
    asked.push(connection.id);
  }
  return asked;
}
