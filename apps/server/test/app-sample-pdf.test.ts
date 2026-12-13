// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A SAMPLE'S PDF GOES IN AS AN UPLOAD OF IT WOULD. A help article's manual
 * ships in the app's `seeds/` and a sample row gives it to the article's one
 * downloadable file (`{"@asset": …}`). The add keeps it as the PDF its first
 * bytes say, in the Files library, owned by its row, and refuses it, with
 * nothing of the sample left, when it is larger than the install takes a file
 * or than the column it is given to takes one. It leaves with the sample.
 */
import { createHash } from 'node:crypto';

import { settingsRepo } from '@adminium/meta';
import { afterEach, describe, expect, it } from 'vitest';

import { createSampleDataService, findSampleApp, type SampleApp } from '../src/apps/sample-data.js';
import { addOnHarness, type Harness } from './app-add-ons.helpers.js';
import { LEGS } from './invoicing-install.helpers.js';

let h: Harness | null = null;
afterEach(async () => {
  await h?.close();
  h = null;
});

const pk = { ref: 'id', type: 'int', role: 'pk' };
const sha = (bytes: string | Buffer): string => createHash('sha256').update(bytes).digest('hex');
const pdf = (padding = 0): Buffer => Buffer.from(`%PDF-1.4\n1 0 obj << /Type /Catalog >> endobj\n%${'x'.repeat(padding)}\ntrailer << /Root 1 0 R >>\n%%EOF\n`);
const MANUAL = pdf();

function help(manual: Buffer, maxBytes = 1024 * 1024) {
  const manifest = {
    kind: 'app',
    manifestVersion: 1,
    key: 'help',
    name: 'Help',
    version: '0.1.0',
    publisher: { id: 'adminium', name: 'Adminium' },
    license: 'MIT',
    description: { key: 'd', fallback: 'd' },
    categories: ['operations'],
    compatibility: { minAdminiumVersion: '0.4.0' },
    pages: [{ ref: 'articles', template: 'page-crud', title: { key: 't', fallback: 'Articles' }, nav: { group: 'manage', icon: 'list', order: 1 }, bindings: { main: 'articles' } }],
    frontends: [{ side: 'staff', kind: 'none' }],
    requiredSchema: {
      tables: [
        { ref: 'articles', columns: [pk, { ref: 'title', type: 'text', maxLength: 120 }] },
        {
          ref: 'article_files',
          columns: [
            pk,
            { ref: 'article_id', type: 'fk', references: 'articles' },
            { ref: 'file', type: 'text', maxLength: 64, nullable: true, rules: { file: { accept: ['pdf', 'png', 'zip'], maxBytes } } },
            { ref: 'name', type: 'text', maxLength: 120 },
          ],
        },
      ],
    },
    sampleData: { file: 'seeds/sample.json' },
  };
  const sample = {
    format: 'adminium.sample/1',
    app: 'help',
    assets: { manual: { file: 'seeds/files/thermostat-manual.pdf', sha256: sha(manual) } },
    tables: [
      { ref: 'articles', rows: [{ '@label': 'setup', title: 'Set up your thermostat' }] },
      { ref: 'article_files', rows: [{ article_id: { '@ref': 'setup' }, file: { '@asset': 'manual' }, name: 'thermostat-manual.pdf' }] },
    ],
  };
  return { manifest, files: { 'seeds/sample.json': JSON.stringify(sample), 'seeds/files/thermostat-manual.pdf': manual } };
}

const service = (harness: Harness) => createSampleDataService(harness.sampleData);
const OPTS = { locale: 'en-US', userId: null, userLabel: 'test' };
const REMOVE = { keepChanged: true, userId: null, userLabel: 'test' };
const filesOf = async (harness: Harness) => harness.meta.db.selectFrom('adminium_files').select(['id', 'mime', 'filename', 'sizeBytes', 'entityId', 'deletedAt']).execute();
const count = async (harness: Harness, table: string) => Number((await harness.rows(`SELECT COUNT(*) AS n FROM ${table}`))[0]!['n']);

describe.each(LEGS)("a sample's PDF — %s", (dialect, available) => {
  async function world(manual: Buffer, maxBytes?: number): Promise<{ harness: Harness; app: SampleApp }> {
    const harness = await addOnHarness(dialect, { unbuiltWords: {} });
    const made = help(manual, maxBytes);
    await harness.stageApp(made.manifest, made.files);
    const installed = await harness.install('help', '0.1.0');
    expect(installed.statusCode, installed.body).toBe(200);
    return { harness, app: (await findSampleApp(harness.meta, 'help'))! };
  }

  it.runIf(available)('goes into the Files library as a PDF, owned by its row, and leaves with the sample', async () => {
    const w = await world(MANUAL);
    h = w.harness;
    const added = await service(h).add(w.app, OPTS);
    expect(added.counts).toEqual({ articles: 1, article_files: 1 });
    expect(added.files).toBe(1);
    const [row] = await h.rows('SELECT file, name FROM article_files');
    const [file, ...more] = await filesOf(h);
    expect(more).toEqual([]);
    expect(file).toMatchObject({ id: row!['file'], mime: 'application/pdf', filename: 'thermostat-manual.pdf', sizeBytes: MANUAL.length, deletedAt: null });
    expect(file!.entityId).not.toBeNull();

    await service(h).remove(w.app, REMOVE);
    expect(await count(h, 'article_files')).toBe(0);
    expect((await filesOf(h)).every((one) => one.deletedAt !== null)).toBe(true);
  });

  it.runIf(available)('is refused, and nothing of the sample stays, when its bytes are no PDF', async () => {
    const w = await world(Buffer.from('<html><script>alert(1)</script></html>'));
    h = w.harness;
    await expect(service(h).add(w.app, OPTS)).rejects.toThrow('The sample file "seeds/files/thermostat-manual.pdf" is not the PDF its name says.');
    expect(await count(h, 'articles')).toBe(0);
    expect((await filesOf(h)).every((one) => one.deletedAt !== null)).toBe(true);
  });

  it.runIf(available)('is refused over the column\'s maxBytes, as an upload into that column is', async () => {
    const big = pdf(4096);
    const w = await world(big, 2048);
    h = w.harness;
    await expect(service(h).add(w.app, OPTS)).rejects.toThrow(`The sample file "seeds/files/thermostat-manual.pdf" is ${String(big.length)} bytes, and "article_files.file" takes files of at most 2048 bytes.`);
    expect(await count(h, 'article_files')).toBe(0);
    expect((await filesOf(h)).every((one) => one.deletedAt !== null)).toBe(true);
  });

  it.runIf(available)('is refused over the install\'s own limit for a file', async () => {
    const w = await world(pdf(4096));
    h = w.harness;
    await settingsRepo(h.meta).set('files.maxBytes', 1024);
    await expect(service(h).add(w.app, OPTS)).rejects.toThrow(/is \d+ bytes, and this installation takes files of at most 1024 bytes\.$/);
    expect(await count(h, 'articles')).toBe(0);
    expect((await filesOf(h)).length).toBe(0);
  });
});
