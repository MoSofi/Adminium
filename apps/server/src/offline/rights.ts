// SPDX-License-Identifier: MIT
/**
 * What a person may read, as one short name: their grants, the columns and
 * the rows a role narrows them to, the teams they lead. A phone that keeps
 * rows compares it with the last one. Another name, and the rows it holds
 * were read under other rights: they go, and are asked again.
 */
import { createHash } from 'node:crypto';

import type { PermissionSet } from '../rbac/resolver.js';

/** The same value, the same text: no order of a set, a list or a key counts. */
function plain(value: unknown): string {
  if (value instanceof Set) return plain([...value]);
  if (value instanceof Map) return plain([...value]);
  if (Array.isArray(value)) return `[${value.map(plain).sort().join(',')}]`;
  if (value !== null && typeof value === 'object') {
    return `{${Object.entries(value).filter(([, held]) => held !== undefined && typeof held !== 'function').map(([key, held]) => `${key}:${plain(held)}`).sort().join(',')}}`;
  }
  return JSON.stringify(value) ?? '';
}

export function rightsOf(set: PermissionSet): string {
  const { superAdmin, grants, readLimits, rowLimits, reach, named, secondFactorNeeded } = set;
  return createHash('sha256').update(plain({ superAdmin, grants, reads: readLimits?.limited, rows: rowLimits?.read, reach, named, secondFactorNeeded })).digest('hex').slice(0, 16);
}
