// SPDX-License-Identifier: MIT
/**
 * A studio whose issued invoices have one original: built on the invoices
 * add-on's shape, with a cancellation beside the invoice, and the stand-in for
 * the add-on that draws both. Every draw it makes prints another file, so "the
 * same bytes" is only ever the same file.
 */
import type { AddOnRuntimeState } from '../src/add-ons/runtime.js';
import { invoiceShape, manifestWithOutbox, studioManifest } from './app-documents.helpers.js';

const BOOKS_COLUMNS = [
  { ref: 'status', type: 'enum', enum: ['draft', 'sent', 'void'], default: 'draft' },
  { ref: 'issued_on', type: 'date', nullable: true },
  { ref: 'tax_rate', type: 'decimal', scale: 3, nullable: true },
  { ref: 'subtotal', type: 'decimal', scale: 'currency', nullable: true },
  { ref: 'tax', type: 'decimal', scale: 'currency', nullable: true },
];

/** The stand-in's shape, saying what an issued invoice is. */
export function booksShape(): Record<string, unknown> {
  const shape = invoiceShape() as { parts: { document: { columns: unknown[] } } };
  shape.parts.document.columns.push(...BOOKS_COLUMNS);
  return {
    ...shape,
    books: { document: { number: 'number', day: 'issued_on', currency: 'currency', when: { column: 'status', in: ['sent'] }, void: { column: 'status', in: ['void'] }, net: 'subtotal', tax: 'tax', total: 'total', rate: 'tax_rate' } },
  };
}

/**
 * The studio: its invoice columns the shape's own, and a cancellation beside
 * the invoice. `workedOut`: what has one is a column the server works out,
 * not the state itself.
 */
export function originalsManifest({ workedOut = false } = {}): Record<string, unknown> {
  const manifest = studioManifest();
  const tables = (manifest['requiredSchema'] as { tables: { ref: string; columns: Record<string, unknown>[]; states?: unknown }[] }).tables;
  const invoices = tables.find((table) => table.ref === 'invoices')!;
  // These tests write their rows directly: the columns carry the shape's words and no rules.
  (tables.find((table) => table.ref === 'clients')!.columns as unknown[]).push({ ref: 'place', type: 'text', maxLength: 200, nullable: true }, { ref: 'town', type: 'text', maxLength: 80, nullable: true });
  invoices.columns = invoices.columns.map((column) => BOOKS_COLUMNS.find((own) => own.ref === column['ref']) ?? column).map((column) => (column['ref'] === 'due_on' ? { ref: 'due_on', type: 'date', nullable: true } : column));
  if (workedOut) invoices.columns.push({ ref: 'sent_at', type: 'timestamptz', nullable: true, rules: { stamp: { set: 'now', on: { column: 'status', values: ['sent'] } } } }, { ref: 'voided_at', type: 'timestamptz', nullable: true, rules: { stamp: { set: 'now', on: { column: 'status', values: ['void'] } } } }, { ref: 'cancelled', type: 'int', nullable: true, rules: { formula: { if: [{ isNull: 'issued_on' }, 0, { if: [{ eq: ['status', 'void'] }, 1, 0] }] } } });
  const documents = manifest['documents'] as Record<string, unknown>[];
  return manifestWithOutbox({
    ...manifest,
    sampleData: { file: 'seeds/studio.sample.json' },
    documents: [
      ...documents.map((one) => (one['kind'] === 'invoice' ? { ...one, mapping: { ...(one['mapping'] as object), clientAddress: { via: 'client_id', column: 'place' }, clientTown: { via: 'client_id', column: 'town' } } } : one)),
      {
        kind: 'credit-note',
        addOn: 'invoices',
        table: 'invoices',
        name: 'Cancellation',
        where: workedOut ? { column: 'cancelled', in: [1] } : { column: 'status', in: ['void'] },
        mapping: { clientName: { via: 'client_id', column: 'company' }, invoiceNumber: { column: 'number' } },
      },
    ],
  });
}

export const SAMPLE = {
  format: 'adminium.sample/1',
  app: 'studio',
  tables: [
    { ref: 'clients', rows: [{ '@label': 'sam', email: 'sam@sample.example', name: 'Sam', company: 'Sample & Sons' }] },
    { ref: 'invoices', rows: [{ '@label': 'one', client_id: { '@ref': 'sam' }, status: 'draft', currency: 'EUR', number_seq: null, number: null }] },
  ],
};

export type Input = { kind: string; subject: Record<string, unknown> & { number?: string | null; locale?: string }; formats: string[]; paper: string; settings?: Record<string, unknown>; data?: string[]; original?: { others: unknown[]; parted?: string[]; missing?: { notBefore: string } }; copy?: boolean };

/** How the stand-in answers with an e-invoice's XML: which files a mail leaves out, and whether the XML is the original itself, or comes unasked. */
export interface XmlAnswer {
  leftOut?: readonly ('pdf' | 'xml')[];
  isOriginal?: boolean;
  unasked?: boolean;
  none?: boolean;
  /** Bytes it comes to instead of its few. */
  bytes?: number;
}

export const HELD = { 'en-US': 'The customer has no address.', 'de-DE': 'Dem Kunden fehlt die Anschrift.' };
export const REASONS = [{ code: 'NO_ADDRESS', about: 'customer', text: HELD }];

export const lostOf = (number: string) => ({ 'en-US': `The original of ${number} is not here.`, 'de-DE': `Das Original zu ${number} fehlt.` });

export function drawingAddOn() {
  const state = { deaf: false, on: true, bySettings: false, held: false, needsAddress: false, needsTown: false, refusesOld: false, fails: false, wait: null as null | (() => Promise<void>), prints: null as null | ((input: Input) => string), asks: null as null | ((slots: unknown[]) => unknown[]), xml: null as null | XmlAnswer, inputs: [] as Input[], checks: [] as Input[] };
  const slots: Record<string, unknown[]> = {
    invoice: [
      { id: 'number', type: 'text', required: false },
      { id: 'clientName', type: 'text', required: true },
      { id: 'clientAddress', type: 'text', required: false },
      { id: 'clientTown', type: 'text', required: false },
      { id: 'issuedAt', type: 'date', required: true, default: 'now' },
      { id: 'total', type: 'money', required: false },
      { id: 'lines', type: 'collection', required: false, columns: [{ id: 'description', type: 'text' }, { id: 'amount', type: 'money' }] },
    ],
    'credit-note': [
      { id: 'number', type: 'text', required: false },
      { id: 'clientName', type: 'text', required: true },
      { id: 'invoiceNumber', type: 'text', required: false },
    ],
    receipt: [{ id: 'amount', type: 'money', required: true }],
    statement: [{ id: 'clientName', type: 'text', required: false }],
  };
  let printed = 0;
  /** As an add-on with a day it starts from: its own setting, and the day on the document. */
  const isOn = (input: Input): boolean => {
    const from = String(input.settings?.['originals_from'] ?? '');
    return from !== '' && String((input.subject['fields'] as Record<string, unknown>)['issuedAt'] ?? '9999') >= from;
  };
  const old = {
    key: 'invoices',
    kinds: () => Object.keys(slots).map((id) => ({ id, formats: ['pdf', 'html'] as const, paper: ['a4', 'letter'], ...(state.xml === null ? {} : { data: ['xml'] as const }) })),
    describe: (kind: string) => ({ slots: state.asks === null ? (slots[kind] ?? []) : state.asks(slots[kind] ?? []) }),
    render: async (input: Input) => {
      state.inputs.push(input);
      if (input.original !== undefined) {
        if (!state.on || (state.bySettings && !isOn(input))) return [];
        if (state.held || (state.refusesOld && JSON.stringify(input.subject).includes('Cara Makes')) || (state.needsAddress && input.kind === 'invoice' && !JSON.stringify(input.subject).includes('Road')) || (state.needsTown && input.kind === 'invoice' && !JSON.stringify(input.subject).includes('ville'))) return { code: 'HELD', detail: 'the customer has no address', says: HELD, reasons: REASONS };
        if (state.fails) throw new Error('the font could not be read');
        await state.wait?.();
      }
      printed += 1;
      const page = (format: 'pdf' | 'html') => ({
        format,
        filename: `${input.kind}.${format}`,
        mediaType: format === 'pdf' ? 'application/pdf' : 'text/html; charset=utf-8',
        bytes: new TextEncoder().encode(JSON.stringify({ printed, format, copy: input.copy === true, subject: input.subject })),
        locale: input.subject.locale ?? 'en-US',
        warnings: [],
        ...(format === 'pdf' && input.original !== undefined && state.xml?.isOriginal !== true ? { original: { format: 'zugferd', profile: 'en16931' } } : {}),
        ...(state.xml?.leftOut?.includes('pdf') === true ? { mailed: false as const } : {}),
        ...(state.prints === null ? {} : { number: state.prints(input) }),
      });
      const xml = state.xml !== null && state.xml.none !== true && (input.data?.includes('xml') === true || state.xml.unasked === true);
      const data = {
        format: 'xml' as const,
        filename: `${input.kind}.xml`,
        // What an add-on calls it decides nothing: a browser must never open it as a page.
        mediaType: 'text/html',
        bytes: state.xml?.bytes === undefined ? new TextEncoder().encode(`<Invoice>${String(printed)}</Invoice>`) : new Uint8Array(state.xml.bytes),
        locale: input.subject.locale ?? 'en-US',
        warnings: [],
        ...(state.xml?.isOriginal === true ? { original: { format: 'xrechnung', profile: 'xrechnung' } } : {}),
        ...(state.xml?.leftOut?.includes('xml') === true ? { mailed: false as const } : {}),
      };
      return [page('pdf'), page('html'), ...(xml ? [data] : [])];
    },
  };
  const module = {
    ...old,
    originals: () => [
      { kind: 'invoice', when: 'issued', together: { slots: [['clientAddress', 'clientTown']] } },
      { kind: 'credit-note', when: 'void' },
    ],
    check: (input: Input) => {
      state.checks.push(input);
      const { missing } = input.original ?? {};
      if (missing !== undefined && !state.deaf) {
        const from = String(input.settings?.['originals_from'] ?? '');
        const { issuedAt } = input.subject['fields'] as Record<string, unknown>;
        const lost = from !== '' && missing.notBefore > from && (issuedAt === undefined || String(issuedAt) > from);
        return Promise.resolve(lost ? [{ code: 'original-missing', about: 'invoice', text: lostOf(String(input.subject.number)) }] : []);
      }
      return Promise.resolve(state.held ? REASONS : []);
    },
  };
  const runtimeOf = (one: unknown) => ({ providers: new Map([['document-render@1', [{ addOnKey: 'invoices', contract: 'document-render', version: 1, module: one }]]]), slots: new Map(), conflicts: [], problems: [] }) as unknown as AddOnRuntimeState;
  return { state, now: runtimeOf(module), before: runtimeOf(old) };
}
