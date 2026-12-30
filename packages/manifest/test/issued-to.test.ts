// SPDX-License-Identifier: MIT
/** Whom an issued row is for (`documents[].issuedTo`): what an app may name, what says it already, and an app that says nothing. */
import { describe, expect, it } from 'vitest';

import { ISSUED_TO_FLOOR, issuedToOf, shapeConformanceIssues, shapeKey, validateManifest, type ShapeDefinitionView } from '../src/index.js';
import { addOnManifest, issuesText, tableOf, valid, type Doc } from './invoicing-fixture.js';

const NOBODY = 'nothing says to whom';

/** The fixture app with an invoice of its own, whose customer `issuedTo` names. */
function app(issuedTo?: Doc, change?: (m: Doc) => void): Doc {
  const m = valid();
  (m['compatibility'] as Doc)['minAdminiumVersion'] = ISSUED_TO_FLOOR;
  m['people'] = [{ table: 'clients', kind: 'people', email: 'email' }];
  (tableOf(m, 'invoices')['columns'] as Doc[]).push({ ref: 'buyer_email', type: 'text', maxLength: 254, nullable: true, semantic: 'email' }, { ref: 'remark', type: 'text', maxLength: 80, nullable: true });
  (m['documents'] as Doc[]).push({ kind: 'invoice', addOn: 'invoices', table: 'invoices', name: 'Invoice', mapping: {}, ...(issuedTo === undefined ? {} : { issuedTo }) });
  change?.(m);
  return m;
}

/** The add-on's shape, with or without what says that its rows are issued. */
function shapes(issued = true): Map<string, ShapeDefinitionView> {
  const shape = structuredClone(((addOnManifest()['addOn'] as Doc)['shapes'] as Doc[])[0]!) as unknown as ShapeDefinitionView;
  return new Map([[shapeKey('invoices', shape), issued ? { ...shape, books: { document: {} } } : shape]]);
}
const conformance = (m: Doc, issued = true): string => shapeConformanceIssues(m as never, shapes(issued)).map((one) => one.message).join('\n');

describe('whom an issued row is for', () => {
  it('is a person of the app or an address, on the row or on one it points at', () => {
    for (const named of [{ column: 'client_id' }, { column: 'buyer_email' }]) {
      const m = app(named);
      expect(validateManifest(m).ok ? '' : issuesText(m)).not.toContain('issuedTo');
      expect(issuedToOf(m as never, 'invoices')).toEqual(named);
      expect(conformance(m)).not.toContain(NOBODY);
    }
    const above = app({ via: 'client_id', column: 'email' }, (m) => Object.assign((tableOf(m, 'clients')['columns'] as Doc[]).find((one) => one['ref'] === 'email')!, { semantic: 'email' }));
    expect(validateManifest(above).ok ? '' : issuesText(above)).not.toContain('issuedTo');
    expect(issuedToOf(above as never, 'invoices')).toEqual({ via: 'client_id', column: 'email' });
  });

  it.each([
    [{ column: 'nope' }, '"invoices" has no column "nope"'],
    [{ column: 'remark' }, '"invoices.remark" says of nobody who they are'],
    [{ column: 'number' }, '"invoices.number" says of nobody who they are'],
    [{ via: 'number', column: 'email' }, '"number" is not a foreign key of "invoices" to a table of this app'],
    [{ via: 'client_id', column: 'nope' }, '"clients" has no column "nope"'],
  ])('is refused as %j', (named, says) => {
    expect(issuesText(app(named))).toContain(says);
  });

  it('is one person for a table, whichever of its documents says it', () => {
    const two = app({ column: 'client_id' }, (m) => (m['documents'] as Doc[]).push({ kind: 'credit-note', addOn: 'invoices', table: 'invoices', name: 'Cancellation', mapping: {}, issuedTo: { column: 'buyer_email' } }));
    expect(issuesText(two)).toContain('another document of "invoices" names somebody else');
  });

  it('is said already where every entry that hands out the documents is claimed by one column', () => {
    const entry = (more: Doc): Doc => ({ table: 'invoices', methods: ['GET'], select: ['id'], documents: ['invoice'], ...more });
    const by = (column: string): Doc => ({ claimedBy: { table: 'clients', column } });
    const said = (...entries: Doc[]) => issuedToOf({ publicAccess: entries } as never, 'invoices');
    expect(said(entry(by('client_id')), entry(by('client_id')))).toEqual({ column: 'client_id' });
    // An entry that hands out no document says nothing of them.
    expect(said(entry(by('client_id')), entry({ ...by('contact_id'), documents: undefined }))).toEqual({ column: 'client_id' });
    expect(said(entry(by('client_id')), entry(by('contact_id')))).toBeNull();
    expect(said(entry(by('client_id')), entry({ claim: { by: 'token', column: 'share_code' } }))).toBeNull();
    expect(said(entry({ visibleWith: { table: 'orders', via: 'order_id' } }))).toBeNull();
    expect(said()).toBeNull();
  });

  it('must be said by an app whose rows are issued and have a document', () => {
    const silent = app(undefined, (m) => (m['publicAccess'] = []));
    expect(conformance(silent)).toContain(`the rows of "invoices" are issued to somebody, and ${NOBODY}`);
    expect(conformance(silent, false)).not.toContain(NOBODY);
    // One made for an Adminium before the word is not refused for a word it could not say.
    expect(conformance(app(undefined, (m) => Object.assign(m, { publicAccess: [], compatibility: { minAdminiumVersion: '0.4.15' } })))).not.toContain(NOBODY);
    // Its word on the document is all it takes.
    expect(conformance(app({ column: 'client_id' }, (m) => (m['publicAccess'] = [])))).not.toContain(NOBODY);
  });

  it('needs the first Adminium that reads it', () => {
    const early = app({ column: 'client_id' }, (m) => ((m['compatibility'] as Doc)['minAdminiumVersion'] = '0.4.25'));
    expect(issuesText(early)).toContain(ISSUED_TO_FLOOR);
  });
});
