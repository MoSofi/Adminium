// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A SAMPLE'S PDF (a help article's manual), held to what an upload of it is
 * held to (`apps/sample-files.ts`, which both the add and the folder check
 * ask): what its first bytes say, within each column's `maxBytes`, and only
 * on a manifest whose floor reads it.
 */
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it } from 'vitest';

import { keptSampleFile, SampleFileRefused } from '../src/apps/sample-files.js';
import { checkAppWithFiles } from '../src/project/apps/check-app.js';

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'check-app-sample-pdf-'));
});
afterEach(() => {
  rmSync(root, { recursive: true, force: true });
});

const sha = (bytes: string | Buffer): string => createHash('sha256').update(bytes).digest('hex');
/** A one-page PDF of the given length, give or take its header. */
const pdf = (padding = 0): Buffer => Buffer.from(`%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\n%${'x'.repeat(padding)}\ntrailer << /Root 1 0 R >>\n%%EOF\n`);
const PNG = Buffer.from('89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000d4944415478da63f8ffff3f0005fe02fea7d6a4f50000000049454e44ae426082', 'hex');

/** A help centre whose articles each have one downloadable file, and a sample that gives the first one a manual. */
function app(files: Record<string, string | Buffer>, assets: Record<string, string>, row: Record<string, unknown>, opts: { floor?: string; maxBytes?: number } = {}): void {
  const manifest = {
    kind: 'app',
    manifestVersion: 1,
    key: 'help',
    name: 'Help',
    version: '0.1.0',
    publisher: { id: 'local', name: 'Local' },
    license: 'UNLICENSED',
    description: { key: 'help.description', fallback: 'A help centre.' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: opts.floor ?? '0.4.0' },
    frontends: [{ side: 'staff', kind: 'none' }],
    requiredSchema: {
      prefixed: true,
      tables: [
        {
          ref: 'article_files',
          columns: [
            { ref: 'id', type: 'int', role: 'pk' },
            { ref: 'name', type: 'text', maxLength: 80, nullable: true },
            { ref: 'file', type: 'text', maxLength: 64, nullable: true, rules: { file: { accept: ['pdf', 'png', 'zip'], maxBytes: opts.maxBytes ?? 1024 * 1024 } } },
          ],
        },
      ],
    },
    pages: [{ ref: 'help-files', template: 'page-crud', title: { key: 'help.files', fallback: 'Files' }, nav: { group: 'manifest:help', icon: 'file', order: 1 }, bindings: { main: 'article_files' } }],
    sampleData: { file: 'seeds/sample.json' },
  };
  const sample = {
    format: 'adminium.sample/1',
    app: 'help',
    assets: Object.fromEntries(Object.entries(assets).map(([label, file]) => [label, { file, sha256: sha(files[file] ?? '') }])),
    tables: [{ ref: 'article_files', rows: [{ name: 'Manual', ...row }] }],
  };
  const all: Record<string, string | Buffer> = {
    'apps/help/manifest.json': `${JSON.stringify(manifest, null, 2)}\n`,
    'apps/help/seeds/sample.json': `${JSON.stringify(sample, null, 2)}\n`,
    ...Object.fromEntries(Object.entries(files).map(([path, bytes]) => [`apps/help/${path}`, bytes])),
  };
  for (const [path, bytes] of Object.entries(all)) {
    const file = join(root, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, bytes);
  }
}

const errors = (findings: readonly { level: string; message: string }[]) => findings.filter((finding) => finding.level === 'error').map((finding) => finding.message);
const said = async () => errors((await checkAppWithFiles(root, 'help', { version: '0.4.0' })).findings);

describe("a sample's PDF", () => {
  it('is kept as the PDF an upload of it is stored as', async () => {
    expect(await keptSampleFile(pdf(), 'seeds/files/manual.pdf')).toMatchObject({ bytes: pdf(), mime: 'application/pdf' });
  });

  it('is refused when its bytes are not a PDF, whatever its name', async () => {
    for (const bytes of [PNG, Buffer.from('<html><script>alert(1)</script></html>'), Buffer.alloc(0)]) {
      await expect(keptSampleFile(bytes, 'seeds/files/manual.pdf')).rejects.toThrow(new SampleFileRefused('The sample file "seeds/files/manual.pdf" is not the PDF its name says.'));
    }
  });

  it('passes the folder check in a column of one download that takes PDFs', async () => {
    app({ 'seeds/files/manual.pdf': pdf() }, { manual: 'seeds/files/manual.pdf' }, { file: { '@asset': 'manual' } });
    expect(await said()).toEqual([]);
  });

  it('says a file named .pdf that is not one, as the add would', async () => {
    app({ 'seeds/files/manual.pdf': PNG }, { manual: 'seeds/files/manual.pdf' }, { file: { '@asset': 'manual' } });
    expect(await said()).toEqual(['The sample file "seeds/files/manual.pdf" is not the PDF its name says.']);
  });

  it("says a PDF over its column's maxBytes", async () => {
    app({ 'seeds/files/manual.pdf': pdf(2048) }, { manual: 'seeds/files/manual.pdf' }, { file: { '@asset': 'manual' } }, { maxBytes: 1024 });
    expect(await said()).toEqual([`names seeds/files/manual.pdf, ${String(pdf(2048).length)} bytes, and "article_files.file" takes files of at most 1024 bytes.`]);
  });

  it('holds the floor at the release that gives a sample row a PDF', async () => {
    app({ 'seeds/files/manual.pdf': pdf() }, { manual: 'seeds/files/manual.pdf' }, { file: { '@asset': 'manual' } }, { floor: '0.3.99' });
    expect(await said()).toEqual([
      'gives a PDF to a sample row ("sampleData.pdfAssets"), which Adminium 0.4.0 and later add, and compatibility.minAdminiumVersion is 0.3.99: set it to 0.4.0 or later.',
    ]);
  });
});
