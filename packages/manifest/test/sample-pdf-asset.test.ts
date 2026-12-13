// SPDX-License-Identifier: AGPL-3.0-only
/** A sample ships a PDF into a column of one download that takes PDFs (a help article's manual), and nowhere else. */
import { describe, expect, it } from 'vitest';

import { SAMPLE_FILE_KINDS, sampleBundleIssues, sampleBundleSchema, sampleFileKindOf, validateManifest, type Manifest } from '../src/index.js';

const MANIFEST = {
  kind: 'app',
  manifestVersion: 1,
  key: 'help',
  name: 'Help',
  version: '1.0.0',
  publisher: { id: 'adminium', name: 'Adminium' },
  license: 'AGPL-3.0-only',
  description: { key: 'd', fallback: 'A help centre.' },
  categories: ['operations'],
  compatibility: { minAdminiumVersion: '0.4.0' },
  requiredSchema: {
    tables: [
      {
        ref: 'articles',
        columns: [
          { ref: 'id', type: 'int', role: 'pk' },
          { ref: 'title', type: 'text' },
          { ref: 'cover', type: 'text', semantic: 'image', nullable: true, rules: { file: { accept: ['png', 'jpeg'], maxBytes: 1_000_000 } } },
        ],
      },
      {
        ref: 'article_files',
        columns: [
          { ref: 'id', type: 'int', role: 'pk' },
          { ref: 'article_id', type: 'fk', references: 'articles' },
          { ref: 'file', type: 'text', maxLength: 64, rules: { file: { accept: ['pdf', 'png', 'zip'], maxBytes: 26_214_400 } } },
          { ref: 'bundle', type: 'json', nullable: true, rules: { file: { accept: ['pdf'], maxBytes: 26_214_400, maxCount: 3 } } },
          { ref: 'sheet', type: 'text', maxLength: 64, nullable: true, rules: { file: { accept: ['csv', 'zip'], maxBytes: 1_000_000 } } },
        ],
      },
    ],
  },
  pages: [{ ref: 'help-articles', template: 'page-crud', title: { key: 't', fallback: 'Articles' }, nav: { group: 'library', icon: 'list', order: 1 }, bindings: { rows: 'articles' } }],
  frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html' }],
};

function manifest(): Manifest {
  const result = validateManifest(MANIFEST);
  if (!result.ok) throw new Error(JSON.stringify(result.issues));
  return result.manifest as Manifest;
}

const ASSETS = {
  manual: { file: 'seeds/files/thermostat-manual.pdf', sha256: 'a'.repeat(64) },
  photo: { file: 'seeds/images/hub.png', sha256: 'b'.repeat(64) },
};
const issues = (row: Record<string, unknown>, cover?: unknown): string[] => {
  const bundle = sampleBundleSchema.parse({
    format: 'adminium.sample/1',
    app: 'help',
    assets: ASSETS,
    tables: [
      { ref: 'articles', rows: [{ '@label': 'a', title: 'Set up your thermostat', ...(cover === undefined ? {} : { cover }) }] },
      { ref: 'article_files', rows: [{ article_id: { '@ref': 'a' }, ...row }] },
    ],
  });
  return sampleBundleIssues(bundle, manifest()).map((issue) => issue.message);
};

describe('a PDF in a sample', () => {
  it('is a sample file kind, named for its kind', () => {
    expect(SAMPLE_FILE_KINDS).toContain('pdf');
    expect(sampleFileKindOf('seeds/files/Thermostat-Manual.PDF')).toBe('pdf');
  });

  it('goes into a column of one download that takes PDFs', () => {
    expect(issues({ file: { '@asset': 'manual' } })).toEqual([]);
  });

  it('is the only file a sample ships into such a column, though the column takes pictures too', () => {
    expect(issues({ file: { '@asset': 'photo' } })).toEqual(['"article_files.file" holds a download, and a sample ships only a PDF there: "photo" is seeds/images/hub.png.']);
  });

  it('is refused in a picture column, a column of many files, and a column that takes no PDF', () => {
    expect(issues({ file: null }, { '@asset': 'manual' })).toEqual(['"articles.cover" takes png, jpeg files, and "manual" is seeds/files/thermostat-manual.pdf: give it a file of one of those kinds, named for its kind (.png, .jpg, .jpeg).']);
    expect(issues({ file: null, bundle: { '@asset': 'manual' } })).toEqual(['"article_files.bundle" holds files a signed-in person uploads, so a sample row leaves it empty.']);
    expect(issues({ file: null, sheet: { '@asset': 'manual' } })).toEqual(['"article_files.sheet" holds files a signed-in person uploads, so a sample row leaves it empty.']);
  });

  it('is still never a file id typed into the row', () => {
    expect(issues({ file: 'file_01JZZZZZZZZZZZZZZZZZZZZZZZ' })).toEqual(['"article_files.file" holds a download: a sample row gives it one of the bundle\'s PDFs ({"@asset": …}) or leaves it empty.']);
  });
});
