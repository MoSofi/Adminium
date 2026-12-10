// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The Excel writer (plan 89 R2, `export/xlsx.ts`): a workbook of one sheet,
 * zipped as it is written. Read back here with a reader of its own (fflate's
 * unzip and the sheet's XML taken apart cell by cell): every part a workbook
 * needs, inline strings only (a text that looks like a formula stays text),
 * the characters XML forbids gone, a cell cut at 32,767 characters, numbers
 * as numbers only where no digit is lost, dates as Excel's day numbers, a
 * masked cell as `•••••`, and the sheet cut at its limit. And it streams: a
 * 200,000-row sheet hands its bytes on as it goes, never held whole.
 */
import { strFromU8, unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';

import { cellXml, columnLetters, excelSerial, sheetName, XLSX_CELL_MAX, XlsxSheet } from '../src/export/xlsx.js';
import type { WriterColumn } from '../src/export/writer.js';

const COLUMNS: WriterColumn[] = [
  { key: 'name', header: 'Name', numeric: false },
  { key: 'amount', header: 'Amount', numeric: true },
  { key: 'at', header: 'At', numeric: false },
  { key: 'ok', header: 'OK?', numeric: false },
];

async function workbook(records: Record<string, unknown>[], options: ConstructorParameters<typeof XlsxSheet>[2] = {}, columns = COLUMNS) {
  const chunks: Uint8Array[] = [];
  const sheet = new XlsxSheet(async (chunk) => void chunks.push(chunk), columns, options);
  await sheet.start();
  for (const record of records) await sheet.row(record);
  await sheet.finish();
  const bytes = new Uint8Array(chunks.reduce((sum, chunk) => sum + chunk.length, 0));
  let at = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, at);
    at += chunk.length;
  }
  const files = unzipSync(bytes);
  return { sheet, files, xml: strFromU8(files['xl/worksheets/sheet1.xml']!) };
}

/** The sheet's rows as `{ ref: [type, text] }`, read the way a spreadsheet reads them. */
function cells(xml: string): Record<string, [string, string]> {
  const out: Record<string, [string, string]> = {};
  for (const match of xml.matchAll(/<c r="([A-Z]+\d+)"([^>]*)>(.*?)<\/c>/g)) {
    const [, ref, attrs, body] = match;
    const type = /t="(\w+)"/.exec(attrs!)?.[1] ?? 'n';
    const text = type === 'inlineStr' ? /<t[^>]*>([\s\S]*?)<\/t>/.exec(body!)![1]! : /<v>(.*?)<\/v>/.exec(body!)![1]!;
    out[ref!] = [type + (/s="1"/.test(attrs!) ? ':date' : ''), text.replaceAll('&lt;', '<').replaceAll('&gt;', '>').replaceAll('&quot;', '"').replaceAll('&amp;', '&')];
  }
  return out;
}

describe('a cell’s text', () => {
  it('drops what XML forbids, escapes the rest, and cuts at the cell’s limit without splitting a pair', () => {
    expect(cellXml('a\u0000b\u0008c\u000Bd\u000Ce\u001Ff￾g￿')).toBe('abcdefg');
    expect(cellXml('tab\tline\nreturn\r')).toBe('tab\tline\nreturn\r');
    expect(cellXml('lone \uD800 and \uDC00 go, a pair 😀 stays')).toBe('lone  and  go, a pair 😀 stays');
    expect(cellXml('<b> & "x"')).toBe('&lt;b&gt; &amp; &quot;x&quot;');
    expect(cellXml('x'.repeat(40_000))).toHaveLength(XLSX_CELL_MAX);
    const cutPair = cellXml(`${'x'.repeat(XLSX_CELL_MAX - 1)}😀`);
    expect(cutPair).toBe('x'.repeat(XLSX_CELL_MAX - 1));
  });

  it('counts days as Excel does, and names columns and sheets as Excel takes them', () => {
    expect(excelSerial(new Date(Date.UTC(1970, 0, 1)))).toBe(25_569);
    expect(excelSerial(new Date(Date.UTC(1900, 2, 1)))).toBe(61);
    expect(excelSerial(new Date(Date.UTC(2026, 11, 10, 12)))).toBe(46_366.5);
    expect(excelSerial(new Date(Date.UTC(1900, 1, 28)))).toBeNull();
    expect(excelSerial(new Date(Number.NaN))).toBeNull();
    expect([0, 25, 26, 701, 702].map(columnLetters)).toEqual(['A', 'Z', 'AA', 'ZZ', 'AAA']);
    expect(sheetName('main.orders [2026]: a/b?')).toBe('main.orders  2026   a b');
    expect(sheetName('x'.repeat(40))).toHaveLength(31);
    expect(sheetName('[]')).toBe('Sheet1');
  });
});

describe('a workbook', () => {
  it('holds every part a workbook needs, its header and its rows, each value as what it is', async () => {
    const { files, xml, sheet } = await workbook(
      [
        { name: '=HYPERLINK("http://evil","click")', amount: '4820.00', at: new Date(Date.UTC(2026, 11, 10, 12)), ok: true },
        { name: '+1 555', amount: 12, at: new Date(Date.UTC(1899, 0, 1)), ok: false },
        { name: 'wide', amount: '1234567890.1234567', at: '2026-12-10', ok: null, _masked: ['name'] },
        { name: null, amount: undefined, at: '', ok: { nested: 1 } },
      ],
      { name: 'main.orders' },
    );
    expect(Object.keys(files).sort()).toEqual(['[Content_Types].xml', '_rels/.rels', 'xl/_rels/workbook.xml.rels', 'xl/styles.xml', 'xl/workbook.xml', 'xl/worksheets/sheet1.xml']);
    expect(strFromU8(files['xl/workbook.xml']!)).toContain('<sheet name="main.orders" sheetId="1" r:id="rId1"/>');
    expect(xml).not.toContain('<f>');
    expect(sheet.rows).toBe(4);
    expect(sheet.truncated).toBe(false);
    const read = cells(xml);
    expect(read['A1']).toEqual(['inlineStr', 'Name']);
    expect(read['D1']).toEqual(['inlineStr', 'OK?']);
    // A formula's text is text, never a formula, and keeps every character.
    expect(read['A2']).toEqual(['inlineStr', '=HYPERLINK("http://evil","click")']);
    expect(read['B2']).toEqual(['n', '4820.00']);
    expect(read['C2']).toEqual(['n:date', '46366.5']);
    expect(read['D2']).toEqual(['b', '1']);
    expect(read['A3']).toEqual(['inlineStr', '+1 555']);
    expect(read['B3']).toEqual(['n', '12']);
    // Before 1 March 1900 a day is text.
    expect(read['C3']).toEqual(['inlineStr', '1899-01-01T00:00:00.000Z']);
    expect(read['D3']).toEqual(['b', '0']);
    // A masked cell says so; a number of more digits than a cell keeps stays text.
    expect(read['A4']).toEqual(['inlineStr', '•••••']);
    expect(read['B4']).toEqual(['inlineStr', '1234567890.1234567']);
    expect(read['C4']).toEqual(['inlineStr', '2026-12-10']);
    expect(read['D4']).toBeUndefined();
    // An empty cell is no cell; an object is its JSON.
    expect(read['A5']).toBeUndefined();
    expect(read['B5']).toBeUndefined();
    expect(read['C5']).toBeUndefined();
    expect(read['D5']).toEqual(['inlineStr', '{"nested":1}']);
  });

  it('leaves the header out when asked, and writes the older shape’s values as they are (its mask already emptied them)', async () => {
    const { xml } = await workbook([{ name: null, amount: 1, _masked: ['name'] }], { headerRow: false, legacy: true });
    const read = cells(xml);
    expect(read['A1']).toBeUndefined();
    expect(read['B1']).toEqual(['n', '1']);
  });

  it('stops at the sheet’s limit and says it was cut', async () => {
    const { xml, sheet } = await workbook([{ name: 'a' }, { name: 'b' }, { name: 'c' }, { name: 'd' }], { rowsMax: 3 });
    expect(sheet.rows).toBe(2);
    expect(sheet.truncated).toBe(true);
    expect(Object.keys(cells(xml)).filter((ref) => ref.startsWith('A'))).toEqual(['A1', 'A2', 'A3']);
  });

  it('hands its bytes on as it goes, never holding the sheet', async () => {
    const delivered: number[] = [];
    const sheet = new XlsxSheet(async (chunk) => void delivered.push(chunk.length), COLUMNS);
    await sheet.start();
    for (let n = 0; n < 200_000; n += 1) {
      await sheet.row({ name: `customer ${String(n)} with a name long enough to matter`, amount: n, at: new Date(Date.UTC(2026, 0, 1) + n * 60_000), ok: n % 2 === 0 });
    }
    const beforeEnd = delivered.length;
    const bytesBeforeEnd = delivered.reduce((sum, size) => sum + size, 0);
    await sheet.finish();
    // Most of the file has left before the last row: the writer holds a slice, not the sheet.
    expect(beforeEnd).toBeGreaterThan(20);
    expect(bytesBeforeEnd / delivered.reduce((sum, size) => sum + size, 0)).toBeGreaterThan(0.9);
    expect(sheet.rows).toBe(200_000);
  }, 60_000);
});
