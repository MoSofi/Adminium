// SPDX-License-Identifier: MIT
/**
 * A DOWNLOAD HOLDS ONLY WHAT IS THAT PERSON'S, where two people are on one
 * record: on SQLite, Postgres and MySQL, through an app installed by the real
 * installer.
 *
 * Marta signs quotes made for Ben, and approves an invoice of his: she is on
 * those rows, and what Adminium keeps about them (the document and its file,
 * a payment, a rule's run, a notice to staff, a parcel) is his. What is made
 * out to her, or about a row nobody else is on, is hers. Where nothing tells,
 * the search names it for the owner to look at, and neither the staff's
 * download nor her own holds it.
 */
import { filesRepo, keptPaymentsRepo, newId, notificationsRepo, packJson, payableProfilesRepo, writeBool } from '@adminium/meta';
import { strFromU8, unzipSync } from 'fflate';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { createConsentService } from '../src/consent/index.js';
import { myDataOf } from '../src/privacy/my-data.js';
import { documentIsTheirs, namesOnly } from '../src/privacy/meta-sources.js';
import { findPerson } from '../src/privacy/sources.js';
import { whatStays } from '../src/privacy/what-stays.js';
import { TEST_SECRET } from './helpers.js';
import { LEGS, said, wholeServer, type Reply, type WholeServer } from './whole-server.helpers.js';

// The people word and the kept-by-law mark are read from the release to come.
vi.mock('../src/version.js', () => ({ APP_VERSION: '0.3.38' }));

const id = { ref: 'id', type: 'int', role: 'pk' };
const text = (ref: string, maxLength = 120, more: Record<string, unknown> = {}) => ({ ref, type: 'text', maxLength, nullable: true, ...more });
const fk = (ref: string, references: string) => ({ ref, type: 'fk', references, nullable: true });

const MARTA = 'marta.kovac@cobaltlegal.example';
const TYPED = '  Marta.KOVAC@CobaltLegal.example ';

function crm(): Record<string, unknown> {
  return {
    kind: 'app',
    manifestVersion: 1,
    key: 'crm',
    name: 'Sales CRM',
    version: '0.1.0',
    publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
    license: 'MIT',
    description: { key: 'mft.crm.desc', fallback: 'A CRM.' },
    categories: ['crm'],
    compatibility: { minAdminiumVersion: '0.3.38', engines: ['postgres', 'mysql', 'sqlite'] },
    navGroups: [{ key: 'sales', label: { 'en-US': 'Sales' }, order: 1 }],
    requiredSchema: {
      prefixed: true,
      tables: [
        { ref: 'companies', keyField: 'name', columns: [id, text('name', 80)] },
        { ref: 'contacts', keyField: 'name', columns: [id, text('name', 80), text('email', 254, { rules: { personal: true } }), fk('company_id', 'companies')] },
        { ref: 'enquiries', keyField: 'name', columns: [id, text('name', 80), text('email', 254, { rules: { personal: true } }), text('message', 400)] },
        { ref: 'quotes', keyField: 'number', keep: { law: 'contract' }, columns: [id, text('number', 20), text('to_email', 254), text('to_name', 80), fk('sent_to_contact_id', 'contacts'), { ref: 'total', type: 'int', nullable: true }] },
        { ref: 'invoices', keyField: 'number', keep: { law: 'tax' }, columns: [id, text('number', 20), fk('contact_id', 'contacts'), fk('approved_by', 'contacts'), { ref: 'amount', type: 'int', nullable: true }] },
        {
          ref: 'messages',
          columns: [
            id,
            { ref: 'kind', type: 'enum', enum: ['quote-sent'] },
            { ref: 'status', type: 'enum', enum: ['queued', 'sent', 'failed', 'skipped'], default: 'queued' },
            text('to_address', 254),
            fk('contact_id', 'contacts'),
            fk('quote_id', 'quotes'),
            text('error', 200),
            { ref: 'sent_at', type: 'timestamptz', nullable: true },
          ],
        },
      ],
    },
    people: [
      {
        table: 'contacts',
        kind: 'people',
        email: 'email',
        name: 'name',
        company: 'company_id',
        copies: [
          { table: 'quotes', column: 'to_email', holds: 'email', via: 'sent_to_contact_id' },
          { table: 'quotes', column: 'to_name', holds: 'name', via: 'sent_to_contact_id' },
        ],
      },
      { table: 'companies', kind: 'companies', name: 'name' },
      { table: 'enquiries', kind: 'people', email: 'email', name: 'name' },
    ],
    roles: [{ key: 'rep', name: 'Rep', permissions: ['table:@contacts:read', 'table:@contacts:read_pii', 'page:@crm-contacts:view'] }],
    pages: [{ ref: 'crm-contacts', template: 'page-crud', title: { key: 't.contacts', fallback: 'Contacts' }, nav: { group: 'sales', icon: 'list', order: 1 }, bindings: { rows: 'contacts' } }],
    outbox: {
      table: 'messages',
      columns: { kind: 'kind', status: 'status', to: 'to_address', error: 'error', sentAt: 'sent_at' },
      links: { quote: 'quote_id' },
      recipient: { via: 'contact_id', table: 'contacts', email: 'email', name: 'name' },
      kinds: { 'quote-sent': 'crm-quote-sent' },
      classes: { 'quote-sent': 'service' },
      producers: [{ kind: 'quote-sent', link: 'quote_id', onCreate: { table: 'quotes' } }],
    },
    emailTemplates: [{ key: 'crm-quote-sent', name: 'Quote sent', locales: { 'en-US': { subject: 'Your quote {{quote.number}}', blocks: [{ block: 'email.text', data: { text: 'Hello {{recipient.name}}.' } }] } } }],
    frontends: [{ side: 'staff', kind: 'spa', entry: 'index.html', routes: { desk: '/' } }],
  };
}

interface FoundView {
  sources: { id: string; count: number; keys: string[]; unsure?: true; names?: string[] }[];
  people: { holds: { kind: string; count: number; unsure?: true; names?: string[] }[] | null }[];
}

const dataOf = <T>(res: Reply): T => (res.json() as { data: T }).data;

describe('whom a document was drawn for', () => {
  const marta = { address: MARTA, name: 'Marta Kovac' };
  const paper = (fields: Record<string, unknown>) => ({ business: { name: 'Cobalt' }, fields });
  const toBen = { customerName: 'Ben Other', customerEmail: 'ben@other.example' };
  it.each([
    ['made of a row of hers alone, and it says nobody', {}, 'alone', false, true],
    ['of a row of hers alone, made out to her company', { customerName: 'Cobalt Legal' }, 'alone', false, true],
    ['of a row of hers alone, made out to another address', { customerName: 'Cobalt Legal', customerEmail: 'office@cobaltlegal.example' }, 'alone', false, null],
    ['…to an address she had before, in her name', { customerName: ' marta  KOVAC', customerEmail: 'old@cobaltlegal.example' }, 'alone', false, true],
    ['…to that address, with her as the contact of her company', { customerName: 'Cobalt Legal', customerContact: 'Marta Kovac', customerEmail: 'old@cobaltlegal.example' }, 'alone', false, true],
    ['of a row somebody else is on, and it says nobody', { total: 1 }, 'shared', false, null],
    ['…made out to somebody else', toBen, 'shared', false, false],
    ['…made out to somebody else, and naming her', { ...toBen, signedBy: MARTA }, 'shared', false, null],
    ['…made out to another address, and no name', { customerEmail: 'ben@other.example' }, 'shared', false, null],
    ['…made out to her address', { customerEmail: MARTA.toUpperCase() }, 'shared', false, true],
    ['…her address among the lines of the customer', { customerLines: ['Elm Row 1', MARTA] }, 'shared', false, true],
    ['…to the address she shares with whoever that row is of', { customerName: 'Kid Kovac', customerEmail: MARTA }, 'shared', true, null],
    ['…the same, in her name', { customerName: 'Marta Kovac', customerEmail: MARTA }, 'shared', true, true],
    ['of a row not known as hers, made out to her address', { supplierEmail: MARTA }, 'none', false, true],
    ['of a row not known as hers, only naming her address', { ...toBen, note: `Ask ${MARTA}` }, 'none', false, null],
    ['of a row not known as hers, in her name alone', { customerName: 'Marta Kovac' }, 'none', false, false],
  ] as const)('%s', (_name, fields, on, isElses, theirs) => {
    expect(documentIsTheirs(paper(fields), marta, on, isElses)).toBe(theirs);
  });
  it.each([
    ['in her name, to an address nobody on the record has', { customerName: 'Marta Kovac', customerEmail: 'old@cobaltlegal.example' }, ['Sam Desk', 'sam@meridian.example'], true],
    ['in her name, to the address of the other one', { customerName: 'Marta Kovac', customerEmail: 'Sam@meridian.example' }, ['Sam Desk', 'sam@meridian.example'], null],
    ['in her name, which the other one has too', { customerName: 'Marta Kovac', customerEmail: 'mother@cobaltlegal.example' }, ['marta kovac', 'mother@cobaltlegal.example'], null],
    ['in that name, with no address', { customerName: 'Marta Kovac' }, ['Marta Kovac'], null],
    ['to her address, the other one of her name', { customerName: 'Marta Kovac', customerEmail: MARTA }, ['Marta Kovac'], true],
    ['in her name, to another address, the other one not known', { customerName: 'Marta Kovac', customerEmail: 'old@cobaltlegal.example' }, [], null],
  ] as const)('of a row somebody else is on: %s', (_name, fields, elses, theirs) => {
    expect(documentIsTheirs(paper(fields), marta, 'shared', false, elses)).toBe(theirs);
  });
  it('by a name or a number alone: an empty address is nobody’s', () => {
    expect(documentIsTheirs(paper({ customerEmail: '' }), { address: '', name: null }, 'shared')).toBeNull();
    expect(documentIsTheirs(paper(toBen), { address: '', name: 'Ben Other' }, 'shared', false, ['Marta Kovac'])).toBe(true);
  });
});

describe('whether a text is about one person alone', () => {
  const marta = { address: MARTA, name: 'Marta Kovac' };
  it.each([
    ['her name', 'Quote Q-4 was signed by marta  kovac.', [], true],
    ['her address', `From Marta <${MARTA.toUpperCase()}>.`, [], true],
    ['nobody', 'Quote Q-4 was signed.', [], false],
    ['her name inside another', 'Signed by Marta Kovacs', [], false],
    ['another address beside her name', 'Marta Kovac wrote to ben@other.example', [], false],
    ['somebody else on the record beside her', 'Marta Kovac signed for BEN OTHER', ['Ben Other'], false],
    ['somebody of her name on the record', 'Marta Kovac paid', ['Marta  KOVAC'], false],
    ['the same, with her address', `Marta Kovac paid (${MARTA})`, ['Marta  KOVAC'], true],
  ])('%s', (_name, text, elses, isHers) => {
    expect(namesOnly(text, marta, elses)).toBe(isHers);
  });
  it('an address that serves somebody else there says nothing', () => {
    expect(namesOnly(`From ${MARTA}`, marta, [], true)).toBe(false);
  });
});

for (const [dialect, reachable] of LEGS) {
  describe.skipIf(!reachable)(`a person's download where two people are on a record, on ${dialect}`, () => {
    let s: WholeServer;
    const docs: Record<string, string> = {};
    const payments: Record<string, string> = {};
    const runs: Record<string, string> = {};
    const notices: Record<string, string> = {};
    const find = (who: string, address = TYPED) => s.send(who, 'POST', '/api/v1/privacy/find', { address });

    beforeAll(async () => {
      s = await wholeServer(dialect, crm(), { people: {}, smtp: true });
      await s.rows(`INSERT INTO crm_companies (id, name) VALUES (1, 'Cobalt Legal'), (2, 'Other Ltd'), (3, 'Meridian')`);
      await s.rows(`INSERT INTO crm_contacts (id, name, email, company_id) VALUES (1, 'Marta Kovac', '${MARTA}', 1), (2, 'Ben Other', 'ben@other.example', 2), (3, 'Sam Desk', 'sam@meridian.example', 3)`);
      // Contact 3 works here: invoices 4 and 5 are hers, approved by them. Quotes 4 to 6 were made for Ben, with her address on them; invoice 3 is his, approved by her.
      await s.rows(`INSERT INTO crm_quotes (id, number, to_email, to_name, sent_to_contact_id, total) VALUES (4, 'Q-4', '${MARTA}', 'Marta Kovac', 2, 9999), (5, 'Q-5', '${MARTA}', 'Marta Kovac', 2, 5), (6, 'Q-6', '${MARTA}', 'Marta Kovac', 2, 6)`);
      await s.rows(`INSERT INTO crm_invoices (id, number, contact_id, approved_by, amount) VALUES (1, 'INV-1', 1, NULL, 1200), (2, 'INV-2', 2, NULL, 800), (3, 'INV-3', 2, 1, 700), (4, 'INV-4', 1, 3, 40), (5, 'INV-5', 1, 3, 50)`);
      const draw = async (number: string, table: 'invoices' | 'quotes' | null, row: number, fields: Record<string, unknown>) => {
        const id = newId('doc');
        const real = table === null ? null : s.t(table);
        await s.meta.db
          .insertInto('adminium_documents')
          .values({
            id, profileId: null, addOnKey: 'invoices', kind: 'invoice', connectionId: table === null ? null : s.connectionId, entity: real === null ? null : packJson({ connectionId: s.connectionId, table: real, pk: { id: row }, label: String(row) }), entityTable: real, entityId: real === null ? null : `id=${String(row)}`,
            subject: packJson({ fields: { number, ...fields } }), number, fileId: null, htmlFileId: null, locale: 'en-US', format: 'pdf', status: 'rendered', error: null, delivery: 'sent', sentAt: 5,
            jobId: null, requestedBy: null, actorKind: 'system', claim: null, renderedAt: 5, voidedAt: null, voidReason: null, createdAt: 5, reuseKey: null,
          })
          .execute();
        docs[number] = id;
        if (real === null) return;
        const file = await filesRepo(s.meta).create({ filename: `${number}.pdf`, mime: 'application/pdf', sizeBytes: 1, sha256: 'a'.repeat(64), kind: 'document', uploadedBy: null, entity: { connectionId: s.connectionId, table: real, pk: { id: row }, label: String(row) } } as never);
        await s.meta.db.updateTable('adminium_documents').set({ fileId: file.id }).where('id', '=', id).execute();
        if (number !== 'INV-4') return;
        // An e-invoice: its XML names whom the PDF names.
        const xml = await filesRepo(s.meta).create({ filename: `${number}.xml`, mime: 'application/xml', sizeBytes: 1, sha256: 'b'.repeat(64), kind: 'document', uploadedBy: null, entity: { connectionId: s.connectionId, table: real, pk: { id: row }, label: String(row) } } as never);
        await s.meta.db.updateTable('adminium_documents').set({ xmlFileId: xml.id }).where('id', '=', id).execute();
      };
      const ben = { customerName: 'Ben Other', customerEmail: 'ben@other.example', customerLines: 'Hidden Lane 9' };
      await draw('INV-1', 'invoices', 1, { total: 1200 });
      await draw('INV-2', 'invoices', 2, ben);
      await draw('INV-3', 'invoices', 3, { deliverTo: 'Hidden Lane 9' });
      await draw('Q-4', 'quotes', 4, ben);
      await draw('Q-5', 'quotes', 5, { deliverTo: 'Hidden Lane 9' });
      await draw('Q-6', 'quotes', 6, { customerName: 'Marta Kovac', customerEmail: MARTA });
      await draw('N-7', null, 0, { ...ben, note: `Ask ${MARTA}` });
      await draw('INV-4', 'invoices', 4, { customerName: 'Marta Kovac', customerEmail: 'marta.old@cobaltlegal.example' });

      const staff = s.ids['owner']!;
      const on = (table: 'invoices' | 'quotes' | 'contacts', row: number) => ({ connectionId: s.connectionId, table: s.t(table), pk: { id: row }, label: String(row) });
      // A paper staff put on each invoice: a scan says nothing of whose it is.
      for (const row of [1, 2, 3, 4]) {
        await filesRepo(s.meta).create({ filename: `scan-${String(row)}.pdf`, mime: 'application/pdf', sizeBytes: 1, sha256: 'a'.repeat(64), kind: 'upload', uploadedBy: staff, entity: on('invoices', row) } as never);
      }
      // Quotes say who pays; an invoice doesn't.
      await payableProfilesRepo(s.meta).create({
        connectionId: s.connectionId,
        tableName: s.t('quotes'),
        mapping: { label: 'number', amount: { column: 'total', unit: null }, currency: { fixed: 'GBP' }, due: null, payments: { kind: 'kept' }, status: null, customerEmail: 'to_email', customerCountry: null, pageFields: [] },
        ownerApp: null,
        createdBy: null,
      });
      const pay = async (number: string, table: 'invoices' | 'quotes', row: number) => {
        const kept = await keptPaymentsRepo(s.meta).insert({ payable: { kind: 'profile', connectionId: s.connectionId, tableName: s.t(table), rowKey: String(row) }, number, amount: `${String(row)}.17`, currency: 'GBP', method: 'card', methodNote: null, provider: 'demo', mode: 'live', attemptId: null, approvalCode: null, cardLast4: null, note: null, paidOn: 5, recordedBy: 'system', recordedByUser: null } as never);
        payments[number] = kept!.id;
      };
      for (const [number, row] of [['P-1', 1], ['P-2', 2], ['P-3', 3], ['P-4', 4], ['P-5', 5]] as const) await pay(number, 'invoices', row);
      await pay('P-Q4', 'quotes', 4);

      const automation = newId('auto');
      await s.meta.db
        .insertInto('adminium_automations')
        .values({ id: automation, connectionId: s.connectionId, name: 'Tell the rep', description: null, enabled: writeBool(s.meta, true), trigger: packJson({}), graph: packJson({}), lastRunAt: null, nextRunAt: null, watchCursor: null, timeSavedMinutes: null, createdBy: null, managedBy: null, templateKey: null, module: null, contentHash: null, createdAt: 1, updatedAt: 1 } as never)
        .execute();
      const runOf = async (name: string, record: ReturnType<typeof on>, snapshot: Record<string, unknown>) => {
        const id = newId('arun');
        await s.meta.db
          .insertInto('adminium_automation_runs')
          .values({ id, automationId: automation, jobId: null, status: 'succeeded', triggerEvent: packJson({ event: 'record.updated', origin: 'dashboard', hops: 0, record, snapshot, occurredAt: 1 }), trace: null, error: null, dedupeKey: null, wakeAt: null, durationMs: 1, origin: 'dashboard', startedAt: 1, finishedAt: 2 } as never)
          .execute();
        runs[name] = id;
      };
      await runOf('hers', on('invoices', 1), { id: 1, note: 'one' });
      await runOf('his, she approved', on('invoices', 3), { id: 3, note: 'Hidden Lane 9' });
      await runOf('of his row, naming her', on('contacts', 2), { id: 2, name: 'Ben Other', email: 'ben@other.example', note: `Ask ${MARTA}` });

      const tell = async (name: string, title: string, entity: ReturnType<typeof on>) => {
        notices[name] = (await notificationsRepo(s.meta).create({ userId: staff, kind: 'automation', title, entity })).id;
      };
      await tell('hers', 'Invoice INV-1 is paid', on('invoices', 1));
      await tell('hers on a shared record', 'Marta Kovac approved INV-3', on('invoices', 3));
      await tell('about both', 'Marta Kovac approved INV-3 for Ben Other', on('invoices', 3));
      await tell('about nobody', 'INV-3 was approved', on('invoices', 3));
    }, 240_000);
    afterAll(async () => {
      await s?.close();
    });

    type Sources = readonly { id: string; keys: string[] }[];
    /** What a source holds, by the name each thing has here. */
    const named = (sources: Sources, id: string, names: Record<string, string>) => (sources.find((one) => one.id === id)?.keys ?? []).map((key) => Object.keys(names).find((name) => names[name] === key) ?? key).sort();
    const numbersOf = (sources: Sources, id: string) => named(sources, id, docs);
    const deps = () => ({ meta: s.meta, manager: s.manager, consent: createConsentService({ meta: s.meta, secret: TEST_SECRET }), secret: TEST_SECRET }) as never;
    const install = async () => new Set([(await s.meta.db.selectFrom('adminium_manifests').select('id').where('manifestKey', '=', 'crm').executeTakeFirstOrThrow()).id]);
    const staysIn = async () => {
      const items = await whatStays(s.meta, await findPerson(deps(), MARTA), true);
      return { items: Object.fromEntries(items.map((one) => [one.kind, one.count])) };
    };
    const his = ['ben@other.example', 'Ben Other', 'Hidden Lane 9'];

    it('the search lists what is hers, and what somebody has to look at by its number', async () => {
      const { sources, people } = dataOf<FoundView>(await find('owner'));
      expect(numbersOf(sources, 'documents')).toEqual(['INV-1', 'INV-4', 'Q-6']);
      expect(numbersOf(sources, 'documents-unsure')).toEqual(['INV-3', 'N-7', 'Q-5']);
      const [sure, unsure] = people[0]!.holds!.filter((one) => one.kind === 'documents');
      expect([sure!.count, sure!.unsure, sure!.names]).toEqual([3, undefined, undefined]);
      expect({ ...unsure, names: [...(unsure!.names ?? [])].sort() }).toMatchObject({ count: 3, unsure: true, names: ['INV-3', 'N-7', 'Q-5'] });
    });

    it('a payment, a run, a notice and a file go by the same rule', async () => {
      const { sources } = dataOf<FoundView>(await find('owner'));
      const both = (id: string, names: Record<string, string>) => [named(sources, id, names), named(sources, `${id}-unsure`, names)];
      // P-4's invoice was made out to her; the quote says that she pays. P-5's has nothing that says who.
      expect(both('payments', payments)).toEqual([['P-1', 'P-4', 'P-Q4'], ['P-3', 'P-5']]);
      expect(both('automation-runs', runs)).toEqual([['hers'], ['his, she approved', 'of his row, naming her']]);
      expect(both('notifications', notices)).toEqual([['hers', 'hers on a shared record'], ['about both', 'about nobody']]);
      const files = Object.fromEntries((await s.meta.db.selectFrom('adminium_files').select(['id', 'filename']).execute()).map((one) => [one.filename, one.id]));
      expect(both('files', files)).toEqual([
        ['INV-1.pdf', 'INV-4.pdf', 'INV-4.xml', 'Q-6.pdf', 'scan-1.pdf'],
        ['INV-3.pdf', 'Q-5.pdf', 'scan-3.pdf', 'scan-4.pdf'],
      ]);
      // Named by the record, never by the file's own name.
      const names = sources.find((one) => one.id === 'files-unsure')!.names!;
      expect(names.join()).not.toContain('scan');
      expect(names.some((one) => / 3$/.test(one))).toBe(true);
    });

    it('"Download everything" holds nothing of him, nor a word of those', async () => {
      const exportId = dataOf<{ id: string }>(await s.send('owner', 'POST', '/api/v1/privacy/exports', { address: TYPED })).id;
      await s.jobs();
      const file = await s.get('owner', `/api/v1/privacy/exports/${exportId}/download`);
      expect(file.statusCode).toBe(200);
      const zip = unzipSync(new Uint8Array(file.rawPayload));
      expect(Object.keys(zip)).toContain('documents.json');
      expect(Object.keys(zip).some((name) => name.includes('unsure'))).toBe(false);
      expect((JSON.parse(strFromU8(zip['documents.json']!)) as { number: string }[]).map((one) => one.number).sort()).toEqual(['INV-1', 'INV-4', 'Q-6']);
      expect((JSON.parse(strFromU8(zip['files.json']!)) as { filename: string }[]).map((one) => one.filename).sort()).toEqual(['INV-1.pdf', 'INV-4.pdf', 'INV-4.xml', 'Q-6.pdf', 'scan-1.pdf']);
      expect((JSON.parse(strFromU8(zip['payments.json']!)) as { number: string }[]).map((one) => one.number).sort()).toEqual(['P-1', 'P-4', 'P-Q4']);
      const everything = Object.values(zip).map((bytes) => strFromU8(bytes)).join('\n');
      for (const word of his) expect(everything, word).not.toContain(word);
      const { counts } = dataOf<{ id: string; counts: Record<string, number> }[]>(await s.get('owner', '/api/v1/privacy/exports')).find((one) => one.id === exportId)!;
      expect(counts).toMatchObject({ documents: 3 });
      expect(Object.keys(counts).some((one) => one.includes('unsure'))).toBe(false);
    });

    it('nor within one app alone, nor in what she downloads herself on a public page', async () => {
      const app = await findPerson(deps(), MARTA, await install());
      expect(numbersOf(app.sources, 'documents')).toEqual(['INV-1', 'INV-4', 'Q-6']);
      // The one of no row names only her address: no app's.
      expect(numbersOf(app.unsure, 'documents-unsure')).toEqual(['INV-3', 'Q-5']);
      const { found, byAddressAlone } = await myDataOf(deps(), { address: MARTA, own: { connectionId: s.connectionId, table: s.t('contacts'), key: '1' } }, await install());
      expect(numbersOf(found.sources, 'documents')).toEqual(['INV-1', 'INV-4', 'Q-6']);
      for (const word of his) expect(JSON.stringify(found.sources.map((one) => one.rows)), word).not.toContain(word);
      expect(JSON.stringify(byAddressAlone)).not.toContain('unsure');
    });

    it('an erasure says that what nobody can tell apart is kept too', async () => {
      const { items } = await staysIn();
      expect(items).toMatchObject({ documents: 6, payments: 5 });
    });

    it('he gets his own, and what was made out to her is for somebody to look at', async () => {
      const { sources, unsure } = await findPerson(deps(), 'ben@other.example');
      expect(numbersOf(sources, 'documents')).toEqual(['INV-2', 'N-7', 'Q-4', 'Q-5']);
      expect(numbersOf(unsure, 'documents-unsure')).toEqual(['INV-3', 'Q-6']);
      expect(named(sources, 'payments', payments)).toEqual(['P-2', 'P-Q4']);
      expect(named(unsure, 'payments-unsure', payments)).toEqual(['P-3']);
    });
  });
}
