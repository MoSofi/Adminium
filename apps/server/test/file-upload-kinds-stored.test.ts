// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A file column's guest upload may name every upload word the manifest knows,
 * and the stored rule takes all of them: an app that names nine or more kinds
 * installs, where the stored rule's old cap of eight stopped the install
 * after the manifest had passed it.
 */
import { FILE_UPLOAD_KINDS } from '@adminium/manifest';
import { overridePatchSchema } from '@adminium/meta';
import { describe, expect, it } from 'vitest';

describe("a file column's stored upload kinds", () => {
  it('takes every upload word the manifest knows', () => {
    const kinds = Object.keys(FILE_UPLOAD_KINDS);
    expect(kinds.length).toBeGreaterThan(8);
    const accept = [...new Set(Object.values(FILE_UPLOAD_KINDS))];
    const parsed = overridePatchSchema.safeParse({ op: 'column.file', value: { accept, maxBytes: 1024 * 1024, maxCount: 3, upload: { kinds, maxBytes: 1024 * 1024, maxCount: 3 } } });
    expect(parsed.success, JSON.stringify(parsed.error?.issues)).toBe(true);
  });
});
