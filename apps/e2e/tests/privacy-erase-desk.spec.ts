// SPDX-License-Identifier: MIT
/**
 * A customer with requests at a support desk, erased from the Privacy page to
 * the end. What an erasure takes and leaves comes from three places at once:
 * the desk's own rows of theirs, which the server names by a key and the page
 * words; an add-on's passes, one used up and one still good; and contracts the
 * law keeps, a record class of the app. Every line of the dialog is read as a
 * person reads it, then they are erased, and what stayed is said again.
 *
 * The desk is the smallest one the manifest takes, and the add-on is made
 * here: neither has a screen of its own.
 */
import { expect, test, type APIRequestContext, type APIResponse } from '@playwright/test';

import { deskManifest, deskTables } from '../../../packages/manifest/test/ticket-desk-fixture.js';
import { bundleOf } from './appBundle.js';
import { seededConnectionId, signIn } from './helpers.js';

type Doc = Record<string, unknown>;

const APP = 'e2e-helpdesk';
const ADD_ON = 'e2e-passes';
const VERSION = '1.0.0';
const BRAM = 'bram.devries@fieldmail.example';
const id = { ref: 'id', type: 'int', role: 'pk' };

/** The desk's tables, a request linked to its customer, and the contracts. */
const tables = (): Doc[] => [
  ...deskTables().map((table) =>
    table['ref'] !== 'tickets'
      ? table
      : { ...table, columns: (table['columns'] as { ref: string }[]).map((column) => (column.ref === 'customer_id' ? { ref: 'customer_id', type: 'fk', references: 'customers', nullable: true } : column)) },
  ),
  { ref: 'contracts', keyField: 'title', keep: { law: 'contract' }, columns: [id, { ref: 'customer_id', type: 'fk', references: 'customers' }, { ref: 'title', type: 'text', maxLength: 80, nullable: true }, { ref: 'signed_on', type: 'date', nullable: true }] },
];

const APP_MANIFEST: Doc = {
  ...deskManifest({
    tables: tables(),
    floor: '0.4.0',
    extra: {
      people: [
        {
          table: 'customers',
          kind: 'people',
          email: 'email',
          name: 'name',
          copies: [
            { table: 'tickets', column: 'name', holds: 'name', via: 'customer_id' },
            { table: 'tickets', column: 'email', holds: 'email', via: 'customer_id' },
          ],
        },
      ],
      recordClasses: [{ key: 'contracts', label: { 'en-US': 'Contracts' }, tables: ['contracts'], person: { contracts: 'customer_id' }, keep: { n: 6, unit: 'years', from: ['signed_on'] }, then: 'delete', law: 'contract' }],
      sampleData: { file: 'seeds/desk.sample.json' },
    },
  }),
  key: APP,
  name: 'E2E Help desk',
  version: VERSION,
};

const bram = { '@ref': 'bram' };
const SAMPLE = {
  format: 'adminium.sample/1',
  app: APP,
  tables: [
    { ref: 'customers', rows: [{ '@label': 'bram', name: 'Bram de Vries', email: BRAM }, { '@label': 'olly', name: 'Olly Fen', email: 'olly.fen@fieldmail.example' }] },
    { ref: 'customer_emails', rows: [{ customer_id: bram, address: BRAM, state: 'confirmed' }] },
    {
      ref: 'tickets',
      rows: [
        { '@label': 'kettle', code: 'S-1', subject: 'Kettle broke', body: 'My kettle broke.', name: 'Bram de Vries', email: BRAM, customer_id: bram, source: 'email', state: 'open' },
        { '@label': 'lid', code: 'S-2', subject: 'Lid squeaks', name: 'Olly Fen', email: 'olly.fen@fieldmail.example', customer_id: { '@ref': 'olly' }, source: 'email', state: 'open' },
      ],
    },
    { ref: 'ticket_messages', rows: [{ ticket_id: { '@ref': 'kettle' }, side: 'customer', body: 'It leaks, too.', source: 'email' }, { ticket_id: { '@ref': 'kettle' }, side: 'customer', body: 'Any news?', source: 'email' }] },
    { ref: 'ticket_chat_lines', rows: [{ ticket_id: { '@ref': 'kettle' }, chat_message_id: 'c1', side: 'visitor', body: 'Hello?' }] },
    { ref: 'ticket_people', rows: [{ ticket_id: { '@ref': 'lid' }, address: BRAM, state: 'kept' }] },
    { ref: 'held_mail', rows: [{ reason: 'spam', address: BRAM, subject: 'Win', state: 'held' }] },
    { ref: 'contracts', rows: [{ customer_id: bram, title: 'Repairs', signed_on: { '@day': -40 } }, { customer_id: bram, title: 'Rental', signed_on: { '@day': -20 } }] },
  ],
};

const ADD_ON_MANIFEST: Doc = {
  kind: 'add-on',
  manifestVersion: 1,
  key: ADD_ON,
  name: 'E2E Passes',
  version: VERSION,
  publisher: { id: 'adminium', name: 'Adminium', url: 'https://adminium.dev' },
  license: 'MIT',
  description: { key: 'addon.e2e-passes.line', fallback: 'Sells passes.' },
  categories: ['data'],
  compatibility: { minAdminiumVersion: '0.3.71', requires: [] },
  addOn: { attaches: [{ app: '*' }], connect: { kind: 'none' } },
  requiredSchema: {
    prefixed: true,
    tables: [
      {
        ref: 'passes',
        holders: { live: { status: 'status', open: ['issued'], left: 'uses_left' }, people: [{ email: 'holder_email', name: 'holder_name', key: 'holder_key', forgotten: 'holder_forgotten' }] },
        columns: [
          id,
          { ref: 'status', type: 'enum', enum: ['issued', 'used'], default: 'issued' },
          { ref: 'uses_left', type: 'int', nullable: true },
          { ref: 'holder_email', type: 'text', maxLength: 254, nullable: true, rules: { personal: true, normalize: 'email' } },
          { ref: 'holder_key', type: 'text', maxLength: 64, nullable: true, rules: { customerKey: { of: 'holder_email' } } },
          { ref: 'holder_name', type: 'text', maxLength: 80, nullable: true },
          { ref: 'holder_forgotten', type: 'bool', default: false },
        ],
      },
    ],
  },
};

async function ok<T = Doc>(reply: APIResponse): Promise<T> {
  expect(reply.ok(), `${reply.url()} ${String(reply.status())} ${(await reply.text()).slice(0, 600)}`).toBe(true);
  return (await reply.json()) as T;
}

async function upload(staff: APIRequestContext, kind: 'add-ons' | 'apps', files: Record<string, string>): Promise<void> {
  const bundle = bundleOf(files);
  await ok(await staff.post(`/api/v1/${kind}/upload?expectedSha512=${encodeURIComponent(bundle.integrity)}`, { headers: { 'content-type': 'application/octet-stream' }, data: bundle.buffer }));
}

async function takeAway(staff: APIRequestContext): Promise<void> {
  await staff.delete(`/api/v1/add-ons/${ADD_ON}`, { data: { dropTables: true, confirmKey: ADD_ON } }).catch(() => undefined);
  await staff.delete(`/api/v1/apps/${APP}`, { data: { dropTables: true, confirmKey: APP } }).catch(() => undefined);
}

test.describe('a customer of a support desk, erased from the Privacy page', () => {
  let connectionId = '';
  /** An app's or add-on's table on the connection, by the end of its name. */
  const tableOf = async (staff: APIRequestContext, ends: string): Promise<string> => {
    const { model } = await ok<{ model: { tables: { id: string; name: string }[] } }>(await staff.get(`/api/v1/connections/${connectionId}/schema`));
    return model.tables.find((table) => table.name.endsWith(ends))!.id;
  };
  const rowsOf = async (staff: APIRequestContext, ends: string): Promise<Doc[]> => (await ok<{ data: Doc[] }>(await staff.get(`/api/v1/data/${connectionId}/${encodeURIComponent(await tableOf(staff, ends))}`))).data;

  test.beforeAll(async ({ browser }) => {
    test.setTimeout(240_000);
    const page = await browser.newPage();
    await signIn(page);
    const staff = page.request;
    connectionId = await seededConnectionId(page);
    // A run that stopped part way leaves nothing to trip on.
    await takeAway(staff);
    await upload(staff, 'apps', { 'package.json': JSON.stringify({ name: `@adminium-apps/${APP}`, version: VERSION }), 'manifest.json': JSON.stringify(APP_MANIFEST), 'seeds/desk.sample.json': JSON.stringify(SAMPLE), 'staff/index.html': '<!doctype html><html lang="en"><head><title>Desk</title></head><body></body></html>' });
    const install = { key: APP, version: VERSION, connectionId };
    const { plan } = await ok<{ plan: { checksum: string } }>(await staff.post('/api/v1/apps/plan', { data: install }));
    await ok(await staff.post('/api/v1/apps/install', { data: { ...install, planChecksum: plan.checksum } }));
    await ok(await staff.post(`/api/v1/apps/${APP}/sample-data`));
    await expect.poll(async () => (await ok<{ loaded: boolean }>(await staff.get(`/api/v1/apps/${APP}/sample-data`))).loaded, { timeout: 60_000, intervals: [500] }).toBe(true);

    await upload(staff, 'add-ons', { 'package.json': JSON.stringify({ name: `@adminiumjs/add-on-${ADD_ON}`, version: VERSION }), 'manifest.json': JSON.stringify(ADD_ON_MANIFEST) });
    await ok(await staff.post('/api/v1/add-ons', { data: { key: ADD_ON, version: VERSION, attachTo: [], connectionId } }));
    const passes = encodeURIComponent(await tableOf(staff, 'passes'));
    for (const values of [{ status: 'issued', uses_left: 3 }, { status: 'used', uses_left: 0 }]) await ok(await staff.post(`/api/v1/data/${connectionId}/${passes}`, { data: { values: { ...values, holder_email: BRAM, holder_name: 'Bram de Vries' } } }));
    await page.close();
  });

  test.afterAll(async ({ browser }) => {
    const page = await browser.newPage();
    await takeAway(page.request);
    await page.close();
  });

  test('says each thing that goes and stays in words, erases them, and says again what stayed', async ({ page }) => {
    const crashed: string[] = [];
    page.on('pageerror', (error) => crashed.push(error.message));
    await signIn(page);
    await page.goto('/studio/privacy?tab=person');
    await page.getByLabel('E-mail address').fill(BRAM);
    await page.getByTestId('privacy-person-find').click();
    await expect(page.getByTestId('privacy-result')).toContainText('Bram de Vries');

    await page.getByTestId('privacy-erase').click();
    const dialog = page.getByRole('dialog', { name: 'Erase everything about this person?' });
    const goes = dialog.getByTestId('erase-goes');
    for (const line of [
      '1 e-mail address the help desk keeps',
      '1 request’s subject and text',
      '2 messages they wrote in their requests',
      '1 chat line of theirs in a request',
      'their address in copy on 1 request',
      '1 e-mail from them that the help desk held back',
      '1 thing they hold in',
    ])
      await expect(goes).toContainText(line);
    // Nothing the page has no words for.
    await expect(goes).not.toContainText('other entr');
    const stays = dialog.getByTestId('erase-stays');
    for (const line of ['because a contract needs them.', 'still with a balance, so the holder can use it.']) await expect(stays).toContainText(line);
    await expect(stays).not.toContainText('ther entr');
    // The request still open is said before anything is typed.
    await expect(dialog.getByTestId('erase-desk')).toContainText('1 request of theirs is still open: S-1.');

    await dialog.getByLabel('Type the address to confirm').fill(BRAM);
    await dialog.getByTestId('erase-for-good').click();
    await expect(page.getByTestId('privacy-erased')).toContainText('Erased. Saved in the audit log.');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(page.getByTestId('privacy-kept')).toContainText('2 rows in');
    await expect(page.getByTestId('privacy-kept')).toContainText('because a contract needs them.');

    // And it is so: their request and their address are gone from the desk, the other customer's and the contracts stand.
    const said = JSON.stringify([await rowsOf(page.request, '_tickets'), await rowsOf(page.request, 'ticket_messages'), await rowsOf(page.request, 'held_mail'), await rowsOf(page.request, 'ticket_people'), await rowsOf(page.request, 'customer_emails')]);
    for (const gone of [BRAM, 'Kettle broke', 'My kettle broke.', 'It leaks, too.']) expect(said).not.toContain(gone);
    expect(said).toContain('Lid squeaks');
    expect((await rowsOf(page.request, 'contracts')).map((row) => row['title']).sort()).toEqual(['Rental', 'Repairs']);
    expect(crashed).toEqual([]);
  });
});
