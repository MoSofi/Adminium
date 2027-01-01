// SPDX-License-Identifier: MIT
/**
 * AN APP'S OWN INVOICES (`books.invoices`), on every engine: tables built on
 * no shape, issued as a shape's are. One original each, no number before it
 * can be made, a credit note that takes a part back; and, before anything is
 * saved, what would hold the original of such a row back.
 */
import { SELLER_NUMBERS_FLOOR } from '@adminium/manifest';
import { addOnSettingsRepo, documentProfilesRepo, documentsRepo, legalTextsRepo, manifestsRepo, originalDuesRepo, permissionsRepo, rolesRepo, settingsRepo, usersRepo, type DocumentProfile, type EnqueueJobInput } from '@adminium/meta';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { buildServer, type AdminiumServer } from '../src/app.js';
import type { WriteContext } from '../src/crud/write-context.js';
import { UndoStore } from '../src/crud/undo.js';
import { createDocumentPipeline } from '../src/documents/compose.js';
import { createDuesWatch, makeDue, type DuesDeps } from '../src/documents/dues.js';
import { issuingTable } from '../src/documents/originals.js';
import { renderDocument, type RenderDeps } from '../src/documents/render.js';
import { installsOf } from '../src/installs/resolve.js';
import { identityOf, sellerNumbersOf } from '../src/legal/identity.js';
import { legalInstallOf } from '../src/legal/store.js';
import { rbacPlugin } from '../src/plugins/rbac.js';
import { dataRoutes } from '../src/routes/data/index.js';
import type { UnsavedRows } from '../src/routes/data/unsaved.js';
import { documentRoutes } from '../src/routes/documents/index.js';
import { addOnManifest } from './app-add-ons.helpers.js';
import { installStudio, NOON, type StudioHarness } from './app-documents.helpers.js';
import { withoutDefaultDataGrants } from './builtin-grants.js';
import { creditsManifest, creditsShape, drawingAddOn, HELD, HINTS, REASONS, SAMPLE } from './document-originals.helpers.js';
import { makeEnv } from './helpers.js';
import { LEGS, writerFor } from './invoicing-install.helpers.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';

vi.mock('../src/version.js', async (original) => ({ ...(await original<typeof import('../src/version.js')>()), APP_VERSION: (await import('@adminium/manifest')).SELLER_NUMBERS_FLOOR }));

type Values = Record<string, unknown>;

const WORDS = {
  table: 'invoices',
  document: { number: 'number', day: 'issued_on', currency: 'currency', when: { column: 'status', in: ['sent'] }, void: { column: 'status', in: ['void'] }, net: 'subtotal', tax: 'tax', total: 'total', rate: 'tax_rate' },
  credits: { part: 'credit_notes', number: 'number', day: 'issued_on', amount: 'amount', rate: 'tax_rate' },
};

/** The studio with tables of its own: built on nothing, so its documents say every slot themselves. */
function manifest(says = true): Values {
  const made = creditsManifest();
  const { tables } = made['requiredSchema'] as { tables: (Values & { ref: string; columns: Values[] })[] };
  for (const table of tables) {
    delete table['builtOn'];
    delete table['part'];
  }
  const invoices = tables.find((table) => table.ref === 'invoices')!;
  invoices.columns.push({ ref: 'billed_town', type: 'text', maxLength: 80, nullable: true });
  invoices['states'] = { column: 'status', initial: 'draft', moves: { draft: ['sent', 'void'], sent: ['void'] }, lock: { when: ['sent', 'void'] } };
  const lines = { collection: { table: 'invoice_lines', via: 'invoice_id', orderBy: 'position', columns: { description: 'description', amount: 'amount' } } };
  const documents = made['documents'] as (Values & { kind: string; table: string; mapping: Values })[];
  const invoice = documents.find((one) => one.kind === 'invoice')!;
  Object.assign(invoice, { issuedTo: { column: 'client_id' } });
  Object.assign(invoice.mapping, { number: { column: 'number' }, total: { column: 'total' }, clientTown: { column: 'billed_town' }, lines });
  Object.assign(documents.find((one) => one.table === 'credit_notes')!.mapping, {
    number: { column: 'number' },
    amount: { column: 'amount' },
    invoiceNumber: { via: 'invoice_id', column: 'number' },
  });
  for (const entry of made['publicAccess'] as Values[]) if (entry['table'] === 'payments') delete entry['documents'];
  made['compatibility'] = { minAdminiumVersion: SELLER_NUMBERS_FLOOR };
  Object.assign(made['outbox'] as Values, { classes: { 'invoice-sent': 'service', note: 'service', 'invoice-maybe': 'service' } });
  tables.find((table) => table.ref === 'settings')!.columns.push({ ref: 'studio_name', type: 'text', maxLength: 80, nullable: true }, { ref: 'studio_address', type: 'text', maxLength: 200, nullable: true }, { ref: 'studio_tax', type: 'text', maxLength: 40, nullable: true }, { ref: 'studio_vat', type: 'text', maxLength: 40, nullable: true });
  made['legal'] = { kinds: ['legal_notice'], identity: { table: 'settings', name: 'studio_name', address: ['studio_address'], taxNumber: 'studio_tax', vatId: 'studio_vat' } };
  if (says) made['books'] = { invoices: WORDS };
  return made;
}

describe.each(LEGS)('an app that keeps its invoices in tables of its own, on %s', (dialect, reachable) => {
  let h: StudioHarness;
  let store: MetaHandle;
  let pipeline: RenderDeps;
  let writer: Awaited<ReturnType<typeof writerFor>>;
  let deps: DuesDeps;
  let app: AdminiumServer;
  let clock = NOON;
  let [invoice, note]: DocumentProfile[] = [];
  let queued: EnqueueJobInput[] = [];
  const people: Record<string, string> = {};
  const addOn = drawingAddOn();
  const RULE: WriteContext = { origin: 'automation', hops: 1, actor: { kind: 'automation', id: 'rule_1', label: 'Send on the first' }, request: null };

  const draft = async (more: Values = {}): Promise<number> => {
    const id = Number((await writer.create('invoices', { client_id: 1, billed_to: 'Ann Ltd', total: '100', currency: 'EUR', ...more }))['id']);
    await writer.create('invoice_lines', { invoice_id: id, position: 1, description: 'Design', amount: '100' });
    return id;
  };
  const send = async (id: number, context?: WriteContext) => await writer.update('invoices', id, { status: 'sent', issued_on: '2026-09-10' }, context);
  const row = async (id: number, ref = 'invoices'): Promise<Values> => (await h.rows(`select * from ${h.real(ref)} where id = ${String(id)}`))[0]!;
  const digits = async (id: number): Promise<number> => Number(/\d+$/.exec(String((await row(id))['number']))![0]);
  const owed = async (id: number, profile = invoice!) => await originalDuesRepo(h.meta).ofRow(h.connectionId, { table: profile.table, pk: { id } });
  const originals = async (id: number, profile = invoice!) => (await documentsRepo(h.meta).originalsOf(h.connectionId, { table: profile.table, pk: { id } })).filter((one) => one.kind === profile.kind);
  const work = async (): Promise<void> => {
    const jobs = queued;
    queued = [];
    for (const job of jobs) for (const id of (job.payload as { ids: string[] }).ids) await makeDue(deps, id, 'job_1');
  };
  const say = async (says: boolean): Promise<void> => {
    clock += 1_000_000;
    await h.meta.db.updateTable('adminium_manifests').set({ manifest: JSON.stringify(manifest(says)), updatedAt: clock }).where('manifestKey', '=', 'studio').execute();
    // What is known of a table's words is used for a second before it is read again.
    await new Promise((resolve) => setTimeout(resolve, 1_100));
  };
  const check = async (body: Values, who = 'desk') => await app.inject({ method: 'POST', url: '/api/v1/apps/studio/documents/check', headers: { 'x-test-user-id': people[who]! }, payload: { ref: 'invoices', kind: 'invoice', ...body } });
  /** Everything a look must leave as it was. */
  const kept = async () => {
    const count = async (table: string) => Number((await h.meta.db.selectFrom(table as never).select(h.meta.db.fn.countAll().as('n') as never).executeTakeFirstOrThrow() as { n: unknown }).n);
    return {
      rows: await Promise.all(['invoices', 'invoice_lines', 'credit_notes'].map(async (ref) => Number((await h.rows(`select count(*) as n from ${h.real(ref)}`))[0]!['n']))),
      meta: await Promise.all(['adminium_audit_log', 'adminium_documents', 'adminium_original_dues', 'adminium_files'].map(count)),
      sequences: await h.meta.db.selectFrom('adminium_document_sequences').selectAll().execute(),
      jobs: queued.length,
    };
  };

  beforeAll(async () => {
    if (!reachable) return;
    store = await META_ENGINES.find((one) => one.name === dialect)!.make();
    h = await installStudio(dialect, manifest(), async (meta) => {
      await manifestsRepo(meta, { encrypt: (v) => v, decrypt: (v) => v }).install({ manifestKey: 'invoices', version: '1.0.0', kind: 'add-on', source: 'file', document: addOnManifest('invoices', { compatibility: { minAdminiumVersion: SELLER_NUMBERS_FLOOR, requires: [] }, settings: [{ key: 'vat_id', type: 'string', label: { key: 'invoices.vat', fallback: 'VAT ID' } }], addOn: { attaches: [{ app: 'studio' }], slots: [], shapes: [creditsShape()] } }) });
    }, undefined, store.meta, { 'seeds/studio.sample.json': JSON.stringify(SAMPLE) });
    pipeline = { ...createDocumentPipeline({ meta: h.meta, manager: h.manager, storage: h.storage, runtime: () => addOn.now }), now: () => (clock += 10) };
    Object.assign(h.pipeline, pipeline);
    deps = { meta: h.meta, manager: h.manager, pipeline, enqueue: (job) => Promise.resolve(void queued.push(job)), now: () => clock };
    h.manager.watchCommits(createDuesWatch(deps));
    writer = await writerFor(h);
    const profiles = await documentProfilesRepo(h.meta).listOwnedBy(h.connectionId, 'studio');
    const of = (kind: string, ref: string) => profiles.find((one) => one.kind === kind && one.table === writer.targetOf(ref).table.id)!;
    [invoice, note] = [of('invoice', 'invoices'), of('credit-note', 'credit_notes')];
    await h.sql(`insert into ${h.real('clients')} (id, email, name, company) values (1, 'ann@north-studio.dev', 'Ann', 'Ann Ltd')`);
    if ((await h.rows(`select id from ${h.real('settings')}`)).length === 0) await writer.create('settings', {});

    // The staff routes as the server registers them, and people with rights of their own.
    await withoutDefaultDataGrants(h.meta);
    const table = (ref: string) => `${h.connectionId}/${writer.targetOf(ref).table.id}`;
    const all = ['clients', 'invoices', 'invoice_lines', 'credit_notes', 'payments', 'settings', 'proposals'];
    for (const [name, creates] of [['desk', ['invoices', 'invoice_lines', 'credit_notes']], ['reader', []], ['heads', ['invoices']]] as const) {
      const user = await usersRepo(h.meta).create({ email: `${name}@north-studio.dev`, name, status: 'active' });
      const role = await rolesRepo(h.meta).create({ slug: `${name}-role`, name });
      await rolesRepo(h.meta).assignToUser(user.id, role.id);
      for (const ref of all) await permissionsRepo(h.meta).grant(role.id, 'table', table(ref), { read: true, create: (creates as readonly string[]).includes(ref), update: false, delete: false, export: false, import: false, read_pii: true } as never);
      people[name] = user.id;
    }
    app = await buildServer({ env: makeEnv(), logger: false });
    app.addHook('onRequest', async (request) => {
      const user = await usersRepo(h.meta).findById(String(request.headers['x-test-user-id']));
      if (user !== null) Object.assign(request, { user: { id: user.id, name: user.name, email: user.email }, session: { id: 'ses_test' } });
    });
    await app.register(rbacPlugin, { meta: h.meta });
    const unsaved: UnsavedRows = { tryRow: null };
    await app.register(async (api) => {
      await api.register(dataRoutes({ manager: h.manager, meta: h.meta, undoStore: new UndoStore(Date.now), writes: writer.writes, unsaved }));
      await api.register(documentRoutes({ meta: h.meta, storage: h.storage, runtime: () => addOn.now, enqueue: () => Promise.resolve({ id: 'job_1' }), pipeline, unsaved }));
    }, { prefix: '/api/v1' });
    await app.ready();
  }, 180_000);

  beforeEach(() => {
    queued = [];
    Object.assign(addOn.state, { credits: true, first: true, on: true, held: false, needsAddress: false, needsTown: true, fails: false, hints: false, inputs: [], checks: [] });
  });

  afterAll(async () => {
    if (!reachable) return;
    await app.close();
    await h.close();
    await store.destroy();
  });

  it.skipIf(!reachable)('its invoice has one original, made of what was said when it was sent', async () => {
    const id = await draft({ billed_town: 'Annville' });
    expect(await owed(id)).toEqual([]);
    await send(id);
    expect(await owed(id)).toHaveLength(1);
    await h.sql(`update ${h.real('invoice_lines')} set description = 'Changed' where invoice_id = ${String(id)}`);
    await work();
    const [made, ...others] = await originals(id);
    expect([made, others]).toMatchObject([{ kind: 'invoice', number: (await row(id))['number'] }, []]);
    expect(JSON.stringify(made!.subject)).toContain('Design');
    expect(await renderDocument(pipeline, { profileId: invoice!.id, pk: { id }, actorKind: 'user', reuse: true })).toMatchObject({ status: 'rendered', reused: true, document: { id: made!.id } });
  });

  it.skipIf(!reachable)('one whose document cannot be made is refused at the desk, and its number is the next one’s', async () => {
    const good = await draft({ billed_town: 'Annville' });
    await send(good);
    const last = await digits(good);
    const id = await draft();
    await expect(send(id)).rejects.toMatchObject({ statusCode: 422, code: 'DOCUMENT_HELD_BACK', message: expect.stringContaining(HELD['en-US']) });
    expect(await row(id)).toMatchObject({ status: 'draft' });
    expect(await owed(id)).toEqual([]);
    await writer.update('invoices', id, { billed_town: 'Annville' });
    await send(id);
    expect(await digits(id)).toBe(last + 1);
    // A rule cannot put anything right: issued, and held.
    const ruled = await draft();
    await send(ruled, RULE);
    expect([await row(ruled), await owed(ruled)]).toMatchObject([{ status: 'sent' }, [{}]]);
  });

  it.skipIf(!reachable)('a credit note on it has its original after the invoice’s own', async () => {
    const id = await draft({ billed_town: 'Annville' });
    await send(id);
    const credit = Number((await writer.create('credit_notes', { invoice_id: id, number: `CN-${String(id)}`, issued_on: '2026-09-12', amount: '20' }))['id']);
    await work();
    expect(await originals(credit, note)).toMatchObject([{ kind: 'credit-note', number: `CN-${String(id)}` }]);
    const asked = addOn.state.inputs.filter((one) => one.kind === 'credit-note' && one.original !== undefined);
    expect(asked[0]!.original!.others).toEqual([{ kind: 'invoice', format: 'zugferd', profile: 'en16931', number: (await row(id))['number'] }]);
  });

  it.skipIf(!reachable)('without the word its invoices are plain papers, and those of before stay so once an update says it', async () => {
    await say(false);
    expect(await issuingTable(h.meta, h.connectionId, writer.targetOf('invoices').table, 'studio')).toBeNull();
    const early = await draft();
    await send(early);
    expect(await row(early)).toMatchObject({ status: 'sent' });
    expect([await owed(early), queued.length]).toEqual([[], 0]);
    expect((await check({ values: { client_id: 1, total: '100' } })).json()).toEqual({ reasons: [], hints: [] });
    await say(true);
    expect(await issuingTable(h.meta, h.connectionId, writer.targetOf('invoices').table, 'studio')).toMatchObject({ part: 'document' });
    const drawn = await renderDocument(pipeline, { profileId: invoice!.id, pk: { id: early }, actorKind: 'user', reuse: true });
    expect(drawn).toMatchObject({ status: 'rendered' });
    expect([await originals(early), await owed(early)]).toEqual([[], []]);
  });

  it.skipIf(!reachable)('with the add-on switched off for the app it is owed nothing, so no mail waits for a document', async () => {
    const off = async (at: number | null) => await h.meta.db.updateTable('adminium_manifest_attachments').set({ disabledAt: at }).where('attachedTo', '=', 'studio').execute();
    await off(clock);
    // Not asked either: what it lacks for a document nobody draws holds nothing back.
    const id = await draft();
    try {
      await send(id);
    } finally {
      await off(null);
    }
    expect([await row(id), await owed(id), queued]).toMatchObject([{ status: 'sent' }, [], []]);
    const next = await draft({ billed_town: 'Annville' });
    await send(next);
    expect(await owed(next)).toHaveLength(1);
  });

  describe('who sells, on a document whose add-on was told no name', () => {
    const sellerOf = async (id: number) => (await originals(id))[0]!.subject as { business: Values };
    const sent = async (): Promise<number> => {
      const id = await draft({ billed_town: 'Annville' });
      await send(id);
      return id;
    };
    const typed = async (values: Values): Promise<void> => {
      const install = (await installsOf(h.meta).listByKey('invoices'))[0]!;
      await addOnSettingsRepo(h.meta).patch({ manifestId: install.row.id, addOnKey: 'invoices' }, values, [{ key: 'business_name', type: 'string' }, { key: 'business_lines', type: 'string[]' }, { key: 'tax_number', type: 'string' }, { key: 'vat_id', type: 'string' }] as never);
    };

    it.skipIf(!reachable)('the app’s own name and address, as they were when it was issued', async () => {
      await h.sql(`update ${h.real('settings')} set studio_name = 'North Studio', studio_address = 'Hill Road 4'`);
      const id = await sent();
      await h.sql(`update ${h.real('settings')} set studio_name = 'South Studio', studio_address = null`);
      await work();
      expect((await sellerOf(id)).business).toEqual({ name: 'North Studio', lines: ['Hill Road 4'] });
      // One that is made stays as it is.
      const again = await renderDocument(pipeline, { profileId: invoice!.id, pk: { id }, actorKind: 'user', reuse: true });
      expect(again).toMatchObject({ status: 'rendered', reused: true });
      expect((await sellerOf(id)).business['name']).toBe('North Studio');
    });

    it.skipIf(!reachable)('what was typed for the add-on comes before it', async () => {
      await h.sql(`update ${h.real('settings')} set studio_name = 'North Studio', studio_address = 'Hill Road 4'`);
      await typed({ business_name: 'North Studio Ltd', business_lines: ['Office 9'] });
      const id = await sent();
      await work();
      await typed({ business_name: '', business_lines: [] });
      expect((await sellerOf(id)).business).toEqual({ name: 'North Studio Ltd', lines: ['Office 9'] });
    });

    it.skipIf(!reachable)('the workspace’s name where the app has none, and nobody rather than Adminium', async () => {
      await h.sql(`update ${h.real('settings')} set studio_name = null, studio_address = null`);
      const nobody = await sent();
      await settingsRepo(h.meta).set('branding.appName', 'Northside');
      const workspace = await sent();
      await settingsRepo(h.meta).set('branding.appName', 'Adminium');
      await work();
      expect((await sellerOf(nobody)).business['name']).toBe('');
      expect((await sellerOf(workspace)).business['name']).toBe('Northside');
    });

    describe('and no tax number or VAT ID', () => {
      /** What the add-on was handed for the original: the number its letterhead prints, and the VAT ID an e-invoice is made with. */
      const handed = async (id: number): Promise<{ printed: unknown; data: unknown }> => {
        const number = (await row(id))['number'];
        const input = addOn.state.inputs.find((one) => one.original !== undefined && JSON.stringify(one.subject).includes(String(number)))!;
        return { printed: (input.subject as unknown as { business: Values }).business['taxNumber'], data: input.settings?.['vat_id'] || undefined };
      };
      const app = async (tax: string | null, vat: string | null): Promise<void> => {
        const said = (value: string | null) => (value === null ? 'null' : `'${value}'`);
        await h.sql(`update ${h.real('settings')} set studio_name = 'North Studio', studio_tax = ${said(tax)}, studio_vat = ${said(vat)}`);
      };
      afterEach(async () => {
        if (!reachable) return;
        await typed({ business_name: '', tax_number: '', vat_id: '' });
        await app(null, null);
      });

      it.skipIf(!reachable)('the app’s own, as they were when it was issued', async () => {
        await app(' 12/345/67890 ', 'DE123456789');
        const id = await sent();
        await app('99/999/99999', 'DE999999999');
        await work();
        expect(await handed(id)).toEqual({ printed: '12/345/67890', data: 'DE123456789' });
      });

      it.skipIf(!reachable)('the app’s own also under a name typed for the add-on', async () => {
        await app('12/345/67890', null);
        await typed({ business_name: 'North Studio Ltd' });
        const id = await sent();
        await work();
        expect((await sellerOf(id)).business).toMatchObject({ name: 'North Studio Ltd', taxNumber: '12/345/67890' });
      });

      it.skipIf(!reachable)('none of the app’s beside another business typed for the add-on', async () => {
        await app('12/345/67890', 'DE123456789');
        await typed({ business_name: 'Harbour Print' });
        const id = await sent();
        await work();
        expect((await sellerOf(id)).business).toMatchObject({ name: 'Harbour Print' });
        expect(await handed(id)).toEqual({ printed: undefined, data: undefined });
      });

      it.skipIf(!reachable)('one typed for the add-on comes before it, and stands alone', async () => {
        await app('12/345/67890', 'DE123456789');
        await typed({ tax_number: '55/555/55555' });
        const tax = await sent();
        await typed({ tax_number: '', vat_id: 'DE555555555' });
        const vat = await sent();
        await work();
        expect(await handed(tax)).toEqual({ printed: '55/555/55555', data: undefined });
        expect(await handed(vat)).toEqual({ printed: undefined, data: 'DE555555555' });
      });

      it.skipIf(!reachable)('none where neither says one: no empty line is drawn', async () => {
        await app('  ', null);
        const id = await sent();
        await work();
        expect(await handed(id)).toEqual({ printed: undefined, data: undefined });
        expect((await sellerOf(id)).business).not.toHaveProperty('taxNumber');
      });

      it.skipIf(!reachable)('the VAT ID the owner wrote under Legal texts before the app’s, and the tax number on no page of customers', async () => {
        await app('12/345/67890', 'DE123456789');
        const install = (await installsOf(h.meta).listByKey('studio'))[0]!;
        const deps = { meta: h.meta, dataFor: async () => (await h.manager.data(h.connectionId)).db };
        expect(await identityOf(deps, legalInstallOf(install))).toEqual({ source: 'app', identity: { name: 'North Studio', vatId: 'DE123456789' } });
        const texts = legalTextsRepo(h.meta);
        const { scope } = await texts.ensureInstall({ installId: install.row.id, appKey: 'studio', address: 'studio', connectionId: h.connectionId });
        await texts.setIdentity(scope, { name: 'North Studio Ltd', vatId: 'DE777777777' }, null);
        try {
          expect(await sellerNumbersOf(deps, legalInstallOf(install))).toEqual({ taxNumber: '12/345/67890', vatId: 'DE777777777' });
        } finally {
          await texts.setIdentity(scope, null, null);
        }
      });
    });

    it.skipIf(!reachable)('an add-on’s own papers keep the workspace’s name, and no number of the app’s', async () => {
      await h.sql(`update ${h.real('settings')} set studio_name = 'North Studio', studio_tax = '12/345/67890', studio_vat = 'DE123456789'`);
      await settingsRepo(h.meta).set('branding.appName', 'Northside');
      try {
        for (const ownerApp of ['invoices', null]) {
          const where = { installId: null, connectionId: h.connectionId, ownerApp };
          expect(await pipeline.business('invoices', where)).toEqual({ name: 'Northside', lines: [] });
          expect((await pipeline.settingsFor('invoices', where))['vat_id'] ?? '').toBe('');
        }
        expect(await pipeline.business('invoices', { installId: null, connectionId: h.connectionId, ownerApp: 'studio' })).toMatchObject({ name: 'North Studio', taxNumber: '12/345/67890' });
      } finally {
        await settingsRepo(h.meta).set('branding.appName', 'Adminium');
        await h.sql(`update ${h.real('settings')} set studio_tax = null, studio_vat = null`);
      }
    });

    it.skipIf(!reachable)('nobody where the app’s settings cannot be read, and the invoice is issued all the same', async () => {
      const table = h.real('settings');
      await h.sql(`alter table ${table} rename column studio_address to studio_gone`);
      try {
        const id = await sent();
        expect(await row(id)).toMatchObject({ status: 'sent' });
        expect(await digits(id)).toBeGreaterThan(0);
        expect(await owed(id)).toHaveLength(1);
        await work();
        expect((await sellerOf(id)).business['name']).toBe('');
      } finally {
        await h.sql(`alter table ${table} rename column studio_gone to studio_address`);
      }
    });
  });

  describe('asked about before it is saved', () => {
    const values = { client_id: 1, billed_to: 'Ann Ltd', total: '100', currency: 'EUR' };
    const relation = () => writer.view.model.relations.find((one) => one.from.tableId === writer.targetOf('invoice_lines').table.id && one.to.tableId === writer.targetOf('invoices').table.id)!.id;
    const withLine = (more: Values = {}) => ({ values: { ...values, ...more }, children: { [relation()]: [{ values: { position: 1, description: 'Unsaved work', amount: '100' } }] } });

    it.skipIf(!reachable)('answers what would hold it back, of the row with its lines, and leaves nothing behind', async () => {
      addOn.state.hints = true;
      const before = await kept();
      const { hint: _, ...said } = HINTS[0]!;
      const res = await check(withLine());
      expect(res.statusCode, res.body).toBe(200);
      expect(res.json()).toEqual({ reasons: REASONS, hints: [said] });
      const asked = addOn.state.checks.at(-1)!;
      expect(asked).toMatchObject({ kind: 'invoice', original: { others: [], first: true } });
      // A number of nobody's, so that only what can be put right is said.
      expect((asked.subject['fields'] as Values)['number'] ?? asked.subject['number']).toMatch(/^[0-9a-f]{12}$/);
      expect(JSON.stringify(asked.subject)).toContain('Unsaved work');
      expect((await check(withLine({ billed_town: 'Annville' }))).json()).toEqual({ reasons: [], hints: [said] });
      expect(await kept()).toEqual(before);
    });

    it.skipIf(!reachable)('takes no number: the next one sent has the next', async () => {
      const first = await draft({ billed_town: 'Annville' });
      await send(first);
      for (let n = 0; n < 3; n += 1) expect((await check(withLine())).statusCode).toBe(200);
      const next = await draft({ billed_town: 'Annville' });
      await send(next);
      expect(await digits(next)).toBe((await digits(first)) + 1);
    });

    it.skipIf(!reachable)('is a create, tried: who may not create the row, or a line of it, is told nothing', async () => {
      const before = await kept();
      for (const [who, body] of [['reader', { values }], ['heads', withLine()]] as const) {
        const res = await check(body, who);
        expect(res.statusCode, res.body).toBe(403);
        expect(res.body).not.toContain(HELD['en-US']);
      }
      expect(addOn.state.checks).toEqual([]);
      expect((await check({ values }, 'heads')).statusCode).toBe(200);
      const after = await kept();
      expect({ ...after, meta: after.meta.slice(1) }).toEqual({ ...before, meta: before.meta.slice(1) });
      // A refusal is on the record, as a refused create's is: which right was missing, and nothing of the row.
      const refusals = await h.meta.db.selectFrom('adminium_audit_log').selectAll().where('action', '=', 'permission.denied').execute();
      expect(refusals.length).toBe(after.meta[0]! - before.meta[0]!);
      expect(JSON.stringify(refusals)).not.toMatch(/Ann Ltd|Unsaved work/);
    });

    it.skipIf(!reachable)('refuses what a create refuses, and a row said twice or not at all', async () => {
      const before = await kept();
      expect((await check({ values: { ...values, no_such_column: 1 } })).statusCode).toBeGreaterThanOrEqual(400);
      expect((await check({ values: { ...values, client_id: 999 } })).statusCode).toBeGreaterThanOrEqual(400);
      const id = await draft();
      for (const body of [{}, { pk: { id }, values }, { pk: { id }, children: {} }]) expect((await check(body)).statusCode).toBe(422);
      expect((await check({ pk: { id } })).json()).toMatchObject({ reasons: REASONS });
      const after = await kept();
      expect([after.meta, after.jobs]).toEqual([before.meta, before.jobs]);
    });

    it.skipIf(!reachable)('of a credit note, knows the invoice it is written on', async () => {
      const id = await draft({ billed_town: 'Annville' });
      await send(id);
      await work();
      addOn.state.held = true;
      const before = await kept();
      const res = await check({ ref: 'credit_notes', kind: 'credit-note', values: { invoice_id: id, issued_on: '2026-09-12', amount: '20' } });
      expect(res.statusCode, res.body).toBe(200);
      expect(res.json()).toMatchObject({ reasons: REASONS });
      expect(addOn.state.checks.at(-1)).toMatchObject({ kind: 'credit-note', original: { others: [{ kind: 'invoice', number: (await row(id))['number'] }] } });
      expect(await kept()).toEqual(before);
    });
  });
});
