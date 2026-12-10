// SPDX-License-Identifier: AGPL-3.0-only
/**
 * An Excel workbook (`.xlsx`), written as the rows come (plan 89 R2, N4, FP-15).
 *
 * One sheet. The workbook is a zip of XML parts; the sheet's part is the one
 * that grows, and it is deflated through fflate's streaming `Zip` (already a
 * dependency) a 64 KiB slice at a time, each zipped chunk handed straight to
 * the file store. The sheet is never held whole, so a 500,000-row export costs
 * what a CSV of it costs.
 *
 * The rules a spreadsheet holds a stranger's text to:
 *
 * - every text is an inline string (`t="inlineStr"`): no shared-strings table
 *   to keep in memory, and a text that starts with `=`, `+`, `-` or `@` is
 *   text, never a formula (so, unlike the CSV, no quote is put before it);
 * - the characters XML 1.0 forbids (controls but tab, line feed and carriage
 *   return; U+FFFE, U+FFFF; a lone surrogate) are taken out, or Excel calls the
 *   file damaged;
 * - a cell holds at most 32,767 characters, the rest cut;
 * - a sheet holds at most 1,048,576 rows: the header and 1,048,575 rows; the
 *   rows after it are not written and the file says it was cut
 *   ({@link XlsxSheet.truncated});
 * - a number is a number where it reads as one (a JS number, or a numeric
 *   column's plain decimal of at most 15 significant digits, what a cell
 *   keeps); a longer one stays text rather than lose digits;
 * - a date (a `Date`) is a day number with one date-and-time style, counted
 *   from 1899-12-30 as Excel counts (its 1900 leap-year quirk included); one
 *   before 1 March 1900 is written as text.
 */

import { Zip, ZipDeflate } from 'fflate';

import type { Row } from '../crud/mask.js';
import { csvValue, MASKED_CELL, maskedKeysOf, type WriterColumn } from './writer.js';

export const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

/** The most rows a sheet holds, its header included. */
export const XLSX_ROWS_MAX = 1_048_576;
/** The most characters a cell holds. */
export const XLSX_CELL_MAX = 32_767;
/** How much sheet XML is gathered before it is zipped and handed on. */
const SLICE_BYTES = 64 * 1024;

/** Characters XML 1.0 does not allow, and lone surrogates. */
// eslint-disable-next-line no-control-regex -- the control characters are what this takes out
const ILLEGAL_XML = /[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]|[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

/** Text as a cell may hold it: no character XML forbids, at most {@link XLSX_CELL_MAX}, escaped. */
export function cellXml(text: string): string {
  let clean = text.replace(ILLEGAL_XML, '');
  if (clean.length > XLSX_CELL_MAX) {
    clean = clean.slice(0, XLSX_CELL_MAX);
    // Never cut a pair in two.
    if (/[\uD800-\uDBFF]$/.test(clean)) clean = clean.slice(0, -1);
  }
  return clean.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

/** A plain decimal a cell keeps exactly: at most 15 significant digits. */
const PLAIN_DECIMAL = /^-?\d+(?:\.\d+)?$/;
function keepsDigits(text: string): boolean {
  const digits = text.replace(/^-/, '').replace('.', '').replace(/^0+/, '');
  return digits.length <= 15;
}

/** Excel's day number for an instant (UTC), or null before 1 March 1900. */
export function excelSerial(at: Date): number | null {
  const ms = at.getTime();
  if (!Number.isFinite(ms) || ms < Date.UTC(1900, 2, 1)) return null;
  // 25,569 is 1970-01-01 counted from 1899-12-30, which already holds the fictitious 29 February 1900.
  return ms / 86_400_000 + 25_569;
}

/** A column's letters: 0 → A, 25 → Z, 26 → AA. */
export function columnLetters(index: number): string {
  let n = index + 1;
  let out = '';
  while (n > 0) {
    const rest = (n - 1) % 26;
    out = String.fromCharCode(65 + rest) + out;
    n = Math.floor((n - 1) / 26);
  }
  return out;
}

const INLINE = (ref: string, text: string, style = ''): string => `<c r="${ref}"${style} t="inlineStr"><is><t xml:space="preserve">${cellXml(text)}</t></is></c>`;

/** One value as a cell; nothing for an empty one. */
function cell(ref: string, value: unknown, numeric: boolean): string {
  if (value === null || value === undefined || value === '') return '';
  if (typeof value === 'number') return Number.isFinite(value) ? `<c r="${ref}"><v>${String(value)}</v></c>` : INLINE(ref, String(value));
  if (typeof value === 'boolean') return `<c r="${ref}" t="b"><v>${value ? 1 : 0}</v></c>`;
  if (typeof value === 'bigint') return keepsDigits(value.toString()) ? `<c r="${ref}"><v>${value.toString()}</v></c>` : INLINE(ref, value.toString());
  if (value instanceof Date) {
    const serial = excelSerial(value);
    return serial === null ? INLINE(ref, Number.isFinite(value.getTime()) ? value.toISOString() : '') : `<c r="${ref}" s="1"><v>${String(serial)}</v></c>`;
  }
  if (typeof value === 'object') return INLINE(ref, JSON.stringify(value));
  const text = String(value);
  if (numeric && PLAIN_DECIMAL.test(text) && keepsDigits(text)) return `<c r="${ref}"><v>${text}</v></c>`;
  return INLINE(ref, text);
}

const CONTENT_TYPES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/></Types>`;
const ROOT_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>`;
const WORKBOOK_RELS = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/></Relationships>`;
/** Two cell styles: 0 plain, 1 a date and time (format 22, `m/d/yy h:mm`, shown in the reader's own way). */
const STYLES = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="22" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>`;

/** A sheet's name as Excel takes it: at most 31 characters, none of `[]:*?/\`. */
export function sheetName(name: string): string {
  const clean = name.replace(ILLEGAL_XML, '').replace(/[[\]:*?/\\]/g, ' ').trim().slice(0, 31);
  return clean === '' ? 'Sheet1' : clean;
}

const workbook = (name: string): string =>
  `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><bookViews><workbookView/></bookViews><sheets><sheet name="${cellXml(sheetName(name))}" sheetId="1" r:id="rId1"/></sheets></workbook>`;

const encoder = new TextEncoder();
/** Zip entries carry a fixed time, so the same rows make the same file. */
const ZIP_TIME = new Date(Date.UTC(2000, 0, 1));

export interface XlsxSheetOptions {
  /** The sheet's name (the table's); `Sheet1` with none. */
  name?: string | undefined;
  /** Write the header row. Default true. */
  headerRow?: boolean | undefined;
  /** The pre-definition shape: masked cells empty rather than `•••••` (`writer.ts`). */
  legacy?: boolean | undefined;
  /** The most rows, the header included: {@link XLSX_ROWS_MAX} (a test sets fewer). */
  rowsMax?: number | undefined;
}

/**
 * One workbook of one sheet, streamed into `sink`: `start()`, `row()` per
 * record, `finish()` (or `abort()`). Each awaited call hands on whatever the
 * zip has made so far.
 */
export class XlsxSheet {
  readonly #sink: (chunk: Uint8Array) => Promise<void>;
  readonly #columns: readonly WriterColumn[];
  readonly #options: XlsxSheetOptions;
  readonly #zip: Zip;
  #pending: Uint8Array[] = [];
  #failure: Error | null = null;
  #sheet: ZipDeflate | null = null;
  #buffer = '';
  #rows = 0;
  #written = 0;
  #truncated = false;

  constructor(sink: (chunk: Uint8Array) => Promise<void>, columns: readonly WriterColumn[], options: XlsxSheetOptions = {}) {
    this.#sink = sink;
    this.#columns = columns;
    this.#options = options;
    this.#zip = new Zip((error, chunk) => {
      if (error !== null) {
        this.#failure = error;
        return;
      }
      this.#pending.push(chunk);
    });
  }

  /** How many records were written (the header aside). */
  get rows(): number {
    return this.#written;
  }

  /** Whether records were left out at the sheet's limit. */
  get truncated(): boolean {
    return this.#truncated;
  }

  async #drain(): Promise<void> {
    if (this.#failure !== null) throw this.#failure;
    while (this.#pending.length > 0) {
      const chunk = this.#pending.shift()!;
      await this.#sink(chunk);
    }
  }

  #file(path: string, text: string): void {
    const entry = new ZipDeflate(path, { level: 6 });
    entry.mtime = ZIP_TIME;
    this.#zip.add(entry);
    entry.push(encoder.encode(text), true);
  }

  async #slice(final: boolean): Promise<void> {
    this.#sheet!.push(encoder.encode(this.#buffer), final);
    this.#buffer = '';
    await this.#drain();
  }

  async start(): Promise<void> {
    this.#file('[Content_Types].xml', CONTENT_TYPES);
    this.#file('_rels/.rels', ROOT_RELS);
    this.#file('xl/workbook.xml', workbook(this.#options.name ?? 'Sheet1'));
    this.#file('xl/_rels/workbook.xml.rels', WORKBOOK_RELS);
    this.#file('xl/styles.xml', STYLES);
    const sheet = new ZipDeflate('xl/worksheets/sheet1.xml', { level: 6 });
    sheet.mtime = ZIP_TIME;
    this.#zip.add(sheet);
    this.#sheet = sheet;
    this.#buffer =
      '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>';
    if (this.#options.headerRow !== false) {
      this.#rows = 1;
      const cells = this.#columns.map((column, index) => INLINE(`${columnLetters(index)}1`, column.header, ' s="2"')).join('');
      this.#buffer += `<row r="1">${cells}</row>`;
    }
    await this.#drain();
  }

  /** One record; past the sheet's limit it is left out and the sheet says it was cut. */
  async row(record: Row): Promise<void> {
    if (this.#rows >= (this.#options.rowsMax ?? XLSX_ROWS_MAX)) {
      this.#truncated = true;
      return;
    }
    this.#rows += 1;
    this.#written += 1;
    const r = this.#rows;
    const masked = this.#options.legacy === true ? null : maskedKeysOf(record);
    let cells = '';
    this.#columns.forEach((column, index) => {
      const ref = `${columnLetters(index)}${String(r)}`;
      if (masked?.has(column.key) === true) {
        cells += INLINE(ref, MASKED_CELL);
        return;
      }
      cells += cell(ref, csvValue(record[column.key], column), column.numeric);
    });
    this.#buffer += `<row r="${String(r)}">${cells}</row>`;
    if (this.#buffer.length >= SLICE_BYTES) await this.#slice(false);
  }

  async finish(): Promise<void> {
    this.#buffer += '</sheetData></worksheet>';
    await this.#slice(true);
    this.#zip.end();
    await this.#drain();
  }

  /** Stop: nothing more is made. */
  abort(): void {
    this.#zip.terminate();
    this.#pending = [];
  }
}
