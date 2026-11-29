// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Whether nothing that acts for somebody else reads a table: a rule, a public
 * door, a document, an owner's code. A private table's rows are its own
 * people's. A read-logged table's rows are opened only through a door that
 * writes the log first (`crud/read-log-door.ts`), and none of those can.
 */
export function closedToOthers(table: { private?: true | undefined; readLog?: unknown } | null | undefined): boolean {
  return table?.private === true || table?.readLog !== undefined;
}
