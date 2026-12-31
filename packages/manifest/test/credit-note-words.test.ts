// SPDX-License-Identifier: MIT
/** A document that lists the rows of the one its row hangs on (`collection.of`), and a credit note that says which rate it takes back. */
import { describe, expect, it } from 'vitest';

import { CREDIT_NOTES_FLOOR, shapeBooksSchema, type ShapeBooks } from '../src/index.js';
import { shapeBooksIssues } from '../src/books.js';
import { addOnManifest, issuesText, valid, type Doc } from './invoicing-fixture.js';

const lines = (more: Doc = {}): Doc => ({ collection: { table: 'invoice_lines', via: 'document_id', of: 'document_id', orderBy: 'position', columns: { description: 'description' }, ...more } });

/** The fixture app, whose payments have a document that lists the lines of the invoice they are for. */
function app(source: Doc, floor = CREDIT_NOTES_FLOOR): string {
  const m = valid();
  (m['compatibility'] as Doc)['minAdminiumVersion'] = floor;
  (m['documents'] as Doc[]).push({ kind: 'receipt', addOn: 'invoices', table: 'payments', name: 'Receipt', mapping: { lines: source } });
  return issuesText(m);
}

describe('the rows of the one a document’s row hangs on', () => {
  it('are listed by the link that leads to it', () => {
    expect(app(lines())).not.toContain('mapping.lines');
    expect(app({ collections: [(lines() as { collection: Doc }).collection] })).not.toContain('mapping.lines');
  });

  it('are refused where the link is none, or the rows hang on something else', () => {
    expect(app(lines({ of: 'amount' }))).toContain('"amount" is not a foreign key of "payments"');
    expect(app(lines({ of: 'nope' }))).toContain('"nope" is not a foreign key of "payments"');
    expect(app(lines({ table: 'invoices', via: 'client_id', orderBy: undefined, columns: { description: 'number' } }))).toContain('"invoices.client_id" does not point at "invoices"');
    // Without the word they are the row's own.
    expect(app(lines({ of: undefined }))).toContain('"invoice_lines.document_id" does not point at "payments"');
  });

  it('need the first Adminium that reads them, in an app and in a shape', () => {
    const says = `"documents.of" is read by Adminium ${CREDIT_NOTES_FLOOR} and later`;
    expect(app(lines(), '0.4.32')).toContain(says);
    expect(app(lines())).not.toContain(says);
    const shaped = (floor: string): string => {
      const m = addOnManifest();
      (m['compatibility'] as Doc)['minAdminiumVersion'] = floor;
      ((((m['addOn'] as Doc)['shapes'] as Doc[])[0]!)['documentProfiles'] as Doc[]).push({ kind: 'receipt', part: 'payments', name: 'Receipt', mapping: { lines: { collection: { table: 'lines', via: 'document_id', of: 'document_id', columns: { description: 'description' } } } } });
      return issuesText(m);
    };
    expect(shaped('0.4.32')).toContain(says);
    expect(shaped(CREDIT_NOTES_FLOOR)).toBe('');
  });
});

describe('the rate a credit note takes back', () => {
  const books = (rate?: string): Doc => ({
    document: { number: 'number', day: 'day', currency: 'currency', when: { column: 'status', in: ['sent'] }, void: { column: 'status', in: ['void'] }, net: 'net', tax: 'tax', total: 'total', rate: 'rate' },
    credits: { part: 'credits', number: 'number', day: 'day', amount: 'amount', ...(rate === undefined ? {} : { rate }) },
  });
  const column = (ref: string, type = 'decimal', more: Doc = {}) => ({ ref, type, ...more });
  const parts = {
    document: { columns: [column('number', 'text'), column('day', 'date'), column('currency', 'text'), column('status', 'enum', { enum: ['sent', 'void'] }), ...['net', 'tax', 'total', 'rate'].map((ref) => column(ref))] },
    credits: { columns: [column('number', 'text'), column('day', 'date'), column('amount'), column('tax_rate')] },
  };
  const wrong = (rate?: string): string => shapeBooksIssues(shapeBooksSchema.parse(books(rate)) as ShapeBooks, parts as never, 'document').map((one) => `${one.path.join('.')}: ${one.message}`).join('\n');

  it('is a number of the credit note’s own', () => {
    expect([wrong(), wrong('tax_rate')]).toEqual(['', '']);
    expect(wrong('nope')).toBe('books.credits.rate: "nope" is not a column of the part "credits"');
    expect(wrong('number')).toContain('books.credits.rate');
  });

  it('stands beside an invoice whose tax is worked out by rate, which a text of the invoice says', () => {
    const lined = (taxBy: string): string => {
      const doc = books('tax_rate');
      const { rate: _, ...document } = doc['document'] as Doc;
      const said = { ...doc, document: { ...document, lines: { part: 'lines', net: 'net', tax: 'tax', rate: 'rate', taxBy } } };
      return shapeBooksIssues(shapeBooksSchema.parse(said) as ShapeBooks, { ...parts, lines: { columns: ['net', 'tax', 'rate'].map((ref) => column(ref)) } } as never, 'document').map((one) => `${one.path.join('.')}: ${one.message}`).join('\n');
    };
    expect(lined('number')).toBe('');
    expect(lined('nope')).toBe('books.document.lines.taxBy: "nope" is not a column of the part "document"');
  });

  it('needs the first Adminium that reads it', () => {
    const shaped = (floor: string): string => {
      const m = addOnManifest();
      (m['compatibility'] as Doc)['minAdminiumVersion'] = floor;
      Object.assign(((m['addOn'] as Doc)['shapes'] as Doc[])[0]!, { books: books('tax_rate') });
      return issuesText(m);
    };
    expect(shaped('0.4.32')).toContain(`"addOn.shapes.books.credits.rate" is read by Adminium ${CREDIT_NOTES_FLOOR} and later`);
    expect(shaped(CREDIT_NOTES_FLOOR)).not.toContain('is read by Adminium');
  });
});
