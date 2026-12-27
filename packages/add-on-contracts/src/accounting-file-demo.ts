// SPDX-License-Identifier: MIT
/**
 * The practice file: a plain table that anybody can open, for the demo and for
 * tests. No bookkeeping program reads it in, and it says so in its first line.
 */
import { ACCOUNTING_FILE_BYTES_MAX, type AccountingFileAnswer, type AccountingFileDocument, type AccountingFileWriter } from './accounting-file.js';

export const DEMO_ACCOUNTING_FILE_KEY = 'demo-file';

const HEAD = ['Practice file, not for real books', 'day;kind;number;belongs to;account;tax code;net;tax;amount'];
/**
 * A number is somebody's own text. It may hold what a table is divided by, a
 * line break, or a formula: whoever opens the file must see it, and no program
 * may run it. A text that begins as a formula does is written after a `'`.
 */
function cell(value: string): string {
  const line = value.replace(/[\r\n\t\v\f\u0085\u2028\u2029]+/g, ' ');
  const safe = /^\s*[=+\-@]/.test(line) ? `'${line}` : line;
  return /[;"]/.test(safe) ? `"${safe.replaceAll('"', '""')}"` : safe;
}
const amountOf = (value: number, decimals: number): string => {
  const digits = String(Math.abs(value)).padStart(decimals + 1, '0');
  const at = digits.length - decimals;
  return `${value < 0 ? '-' : ''}${digits.slice(0, at)}${decimals === 0 ? '' : `.${digits.slice(at)}`}`;
};

function rowsOf(document: AccountingFileDocument): string[] {
  const { day, kind, number, on, decimals, lines, money } = document;
  const start = [day, kind, cell(number), cell(on ?? '')];
  return [
    ...lines.map((one) => [...start, cell(one.account), cell(one.taxCode ?? ''), amountOf(one.net, decimals), amountOf(one.tax, decimals), amountOf(one.net + one.tax, decimals)].join(';')),
    ...money.map((one) => [...start, cell(one.account), '', '', '', amountOf(one.amount, decimals)].join(';')),
  ];
}

export const demoAccountingFile: AccountingFileWriter = {
  key: DEMO_ACCOUNTING_FILE_KEY,
  about(settings) {
    const company = typeof settings['company'] === 'string' ? settings['company'].trim() : '';
    return {
      company: company === '' ? null : { id: company.slice(0, 191), name: company.slice(0, 191), currency: 'EUR' },
      problems: company === '' ? [{ setting: 'company', code: 'missing' }] : [],
      files: [['invoice', 'credit'], ['takings'], ['payment', 'refund']],
      customer: [],
      accounts: [
        { id: '8400', code: '8400', name: 'Sales 19%', use: 'sales', active: true },
        { id: '8300', code: '8300', name: 'Sales 7%', use: 'sales', active: true },
        { id: '1000', code: '1000', name: 'Cash', use: 'money', active: true },
        { id: '1360', code: '1360', name: 'Money on its way', use: 'money', active: true },
        { id: '1718', code: '1718', name: 'Paid in advance', use: 'debt', active: true },
      ],
      taxCodes: [
        { id: '3', name: '19%', rateBp: 1900, active: true },
        { id: '2', name: '7%', rateBp: 700, active: true },
      ],
    };
  },
  build({ from, part, documents }): AccountingFileAnswer {
    const rows = [...HEAD];
    const placed: AccountingFileAnswer['placed'] = [];
    const problems: AccountingFileAnswer['problems'] = [];
    for (const document of documents) {
      if (document.currency !== 'EUR') problems.push({ document: document.key, code: 'currency', ref: document.currency });
      else {
        placed.push({ document: document.key, line: rows.length + 1 });
        rows.push(...rowsOf(document));
      }
    }
    const bytes = new TextEncoder().encode(`${rows.join('\r\n')}\r\n`);
    if (bytes.length > ACCOUNTING_FILE_BYTES_MAX) throw new Error('too much for one file');
    return { name: `practice_${from.slice(0, 7)}_${documents[0]?.kind ?? 'none'}_${String(part)}.csv`, bytes, lines: rows.length - HEAD.length, placed, problems };
  },
};
