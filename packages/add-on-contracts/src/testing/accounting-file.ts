// SPDX-License-Identifier: MIT
/**
 * The `accounting-file@1` conformance suite: what every writer must keep,
 * whatever its file looks like. An add-on runs it in its own tests beside the
 * ones that read its columns.
 */
import { describe, expect, it } from 'vitest';

import { guardAccountingFile, type AccountingFileDocument, type AccountingFileInput, type AccountingFileSettings, type AccountingFileWriter } from '../accounting-file.js';

export interface AccountingFileConformanceOptions {
  name: string;
  writer: AccountingFileWriter;
  /** Settings with nothing wrong in them. */
  settings: AccountingFileSettings;
  /** What a line and a way of paying are matched to. */
  match: { sales: string; tax: { code: string | null; rateBp: number }; money: string };
  currency: string;
}

/** One document of each kind, for the first days of a month. */
export function accountingFileDocuments({ match, currency }: Pick<AccountingFileConformanceOptions, 'match' | 'currency'>): AccountingFileDocument[] {
  const net = 10_000;
  const tax = Math.round((net * match.tax.rateBp) / 10_000);
  const total = net + tax;
  const base = { day: '2026-03-02', due: null, currency, decimals: 2, customer: null, on: null, net, tax, total };
  const lines = [{ text: 'Conformance work', account: match.sales, taxCode: match.tax.code, net, tax }];
  const money = [{ account: match.money, amount: total }];
  return [
    { ...base, key: 'k1', kind: 'invoice', number: 'CONF-1', due: '2026-03-16', lines, money: [] },
    { ...base, key: 'k2', kind: 'credit', number: 'CONF-2', on: 'CONF-1', lines, money: [] },
    { ...base, key: 'k3', kind: 'takings', number: 'CONF-3', lines, money },
    { ...base, key: 'k4', kind: 'payment', number: 'CONF-4', on: 'CONF-1', lines: [], money, net: total, tax: 0 },
    { ...base, key: 'k5', kind: 'refund', number: 'CONF-5', on: 'CONF-1', lines: [], money, net: total, tax: 0 },
  ];
}

export function accountingFileConformance(options: AccountingFileConformanceOptions): void {
  const { writer, settings } = options;
  const inputs = (): AccountingFileInput[] => {
    const about = writer.about(settings);
    return about.files.map((kinds) => ({ settings, from: '2026-03-01', to: '2026-03-31', madeAt: '2026-04-02T08:00:00.000Z', part: 1, documents: accountingFileDocuments(options).filter((one) => kinds.includes(one.kind)) }));
  };
  const guarded = guardAccountingFile(writer);

  describe(`accounting-file@1 — ${options.name}`, () => {
    it('says whose books they are, and that every kind of document has its file', () => {
      const about = guarded.about(settings);
      expect(about).not.toBeNull();
      expect(about!.company).not.toBeNull();
      expect(about!.problems).toEqual([]);
    });

    it('names what is wrong where nothing is filled in, and throws nothing', () => {
      const about = guarded.about({});
      expect(about).not.toBeNull();
      expect(about!.company === null || about!.problems.length > 0).toBe(true);
    });

    it('writes each document of a good month, on a line of its own, under a name of its own for each kind of file', () => {
      const names = new Set<string>();
      for (const input of inputs()) {
        const file = guarded.build(input);
        expect(file).not.toBeNull();
        expect(file!.problems).toEqual([]);
        expect(new Set(file!.placed.map((one) => one.line)).size).toBe(input.documents.length);
        expect(file!.lines).toBeGreaterThanOrEqual(input.documents.length);
        names.add(file!.name);
      }
      expect(names.size).toBe(inputs().length);
    });

    it('gives the same bytes for the same question', () => {
      for (const input of inputs()) expect(guarded.build(input)).toEqual(guarded.build(input));
    });

    it('gives an addition another name, so that it does not lie over the first file', () => {
      for (const input of inputs()) expect(guarded.build({ ...input, part: 2 })!.name).not.toBe(guarded.build(input)!.name);
    });

    it('is handed nothing of a customer but what it says it needs, and does without where a field is empty', () => {
      const whole = { name: 'Zyxwvut-name', email: 'zyxwvut-email@example.com', taxNumber: 'zyxwvut-taxNumber', address: ['Zyxwvut-address 1'], country: null };
      const wants = writer.about(settings).customer;
      for (const input of inputs()) {
        const file = guarded.build({ ...input, documents: input.documents.map((one) => (one.kind === 'takings' ? one : { ...one, customer: whole })) });
        expect(file).not.toBeNull();
        const text = new TextDecoder().decode(file!.bytes).toLowerCase();
        for (const field of ['name', 'email', 'address', 'taxNumber'] as const) if (!wants.includes(field)) expect(text).not.toContain(`zyxwvut-${field.toLowerCase()}`);
        expect(guarded.build({ ...input, documents: input.documents.map((one) => (one.kind === 'takings' ? one : { ...one, customer: { name: 'A', email: null, taxNumber: null, address: [], country: null } })) })).not.toBeNull();
      }
    });

    it('writes a number that looks like a formula, or holds what divides a table, so that nothing runs and nothing is made up', () => {
      const count = (file: { bytes: Uint8Array }) => new TextDecoder().decode(file.bytes).split(/\r\n|\r|\n/).length;
      for (const input of inputs()) {
        const good = guarded.build(input)!;
        const odd = guarded.build({ ...input, documents: input.documents.map((one, i) => ({ ...one, number: `=1+${String(i)};"x` })) });
        expect(odd).not.toBeNull();
        // Named as a problem, or written in as many lines, with no cell a table program would run.
        if (odd!.problems.length > 0) continue;
        expect(count(odd!)).toBe(count(good));
        expect(new TextDecoder().decode(odd!.bytes)).not.toMatch(/(^|[;,\t\r\n])"?=1\+/);
      }
    });
  });
}
