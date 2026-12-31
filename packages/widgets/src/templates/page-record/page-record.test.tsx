// SPDX-License-Identifier: MIT
// @vitest-environment happy-dom
import { render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';

import { PageRecord } from './PageRecord.js';
import type {
  PageRecordProps,
  PageRecordRelated,
  RecordActivityFeed,
  RecordAttachment,
} from './PageRecord.js';
import type { CrudApi, CrudReferenceCount, CrudRow } from '../page-crud/crud-api.js';
import { gridColumnSpecSchema } from '../../families/tables/column-spec.js';
import { parseCrudForm } from '../../page-config/index.js';
import type { GridColumnSpecInput } from '../../families/tables/column-spec.js';

const spec = (input: GridColumnSpecInput) => gridColumnSpecSchema.parse(input);

const columns = [
  spec({ name: 'id', label: 'ID', logicalType: 'integer', primaryKey: true, hasDefault: true, nullable: false, hidden: true }),
  spec({ name: 'number', label: 'Number', logicalType: 'varchar', nullable: false, isDisplay: true }),
  spec({ name: 'status', label: 'Status', logicalType: 'enum', semantic: 'status-workflow', enumValues: ['paid', 'draft'], enumTones: { paid: 'pos', draft: 'muted' }, nullable: false }),
  spec({ name: 'email', label: 'Email', logicalType: 'varchar', semantic: 'email', pii: true }),
  spec({ name: 'total', label: 'Total', logicalType: 'decimal', semantic: 'money' }),
];

const RECORD: CrudRow = {
  id: 7,
  number: 'INV-1007',
  status: 'paid',
  email: null,
  total: '412.50',
  _masked: ['email'],
};

const REFERENCES: CrudReferenceCount[] = [
  { relationId: 'rel_items', table: 'public.invoice_items', column: 'invoice_id', count: 3 },
];

const RELATED_ROWS: CrudRow[] = [
  { item_id: 21, invoice_id: 7, description: 'Design retainer', amount: '250' },
  { item_id: 22, invoice_id: 7, description: 'Hosting', amount: '162.50' },
];

const relatedColumns = [
  spec({ name: 'item_id', label: 'Item', logicalType: 'integer', primaryKey: true }),
  spec({ name: 'description', label: 'Description', logicalType: 'varchar', isDisplay: true }),
  spec({ name: 'amount', label: 'Amount', logicalType: 'decimal', semantic: 'money' }),
];

function makeApi(): CrudApi {
  return {
    list: vi.fn(async () => ({ data: [RECORD], cursor: { next: null } })),
    get: vi.fn(async () => ({ data: RECORD, inboundCounts: REFERENCES })),
    create: vi.fn(async () => ({ data: null, undoToken: null })),
    update: vi.fn(async () => ({ data: null, undoToken: 'undo_update' })),
    remove: vi.fn(async (_recordId: string, options?: { dryRun?: boolean | undefined; confirm?: boolean | undefined }) => {
      if (options?.dryRun === true) return { references: REFERENCES, requiresConfirm: true };
      return { data: null, undoToken: 'undo_delete' };
    }),
    references: vi.fn(async () => REFERENCES),
    undo: vi.fn(async () => ({ restoredIds: [7] })),
  };
}

function makeRelated(overrides: Partial<PageRecordRelated> = {}): PageRecordRelated {
  return {
    list: vi.fn(async () => ({ data: RELATED_ROWS, cursor: { next: null } })),
    resolve: vi.fn(async () => ({
      columns: relatedColumns,
      defaultSort: { column: 'item_id', dir: 'desc' as const },
    })),
    linkable: vi.fn(() => true),
    ...overrides,
  };
}

const TABS = [{ table: 'public.invoice_items', fkColumn: 'invoice_id', label: 'Invoice items' }];

function renderRecord(api: CrudApi, extra: Partial<PageRecordProps> = {}) {
  return render(
    <PageRecord
      api={api}
      columns={columns}
      source={{ connectionId: 'conn_1', table: 'public.invoices' }}
      recordId="7"
      keyField="number"
      tabs={TABS}
      {...extra}
    />,
  );
}

describe('PageRecord', () => {
  it('renders the key-field hero, status meta, and the field grid', async () => {
    renderRecord(makeApi(), { related: makeRelated() });
    // Hero = keyField value; the entity noun + record id sit under it.
    expect((await screen.findByRole('heading', { level: 2 })).textContent).toBe('INV-1007');
    expect(screen.getByText('invoice')).toBeDefined();
    expect(screen.getByText('7')).toBeDefined();
    // Field grid renders every visible column's label; hidden PK stays out.
    const fields = document.querySelector('[data-part="record-fields"]') as HTMLElement;
    expect(within(fields).getByText('Number')).toBeDefined();
    expect(within(fields).getByText('Total')).toBeDefined();
    expect(within(fields).queryByText('ID')).toBeNull();
    // A field is named as the business calls it, never with the database's type of it ("varchar", "decimal").
    expect(within(fields).queryByText('varchar')).toBeNull();
    expect(within(fields).queryByText('decimal')).toBeNull();
    // One column that may shrink below its text: a long unbroken value (a key, a token) is cut short, and never widens the page on a phone.
    expect(fields.className.split(' ')).toContain('grid-cols-1');
    // The masked column renders the masked treatment, exactly as the grid
    // would: the row's _masked marker drives it.
    expect(fields.querySelector('[data-part="cell-masked"]')).not.toBeNull();
  });

  it('falls back to the display value when keyField is absent', async () => {
    renderRecord(makeApi(), { keyField: null, related: makeRelated() });
    expect((await screen.findByRole('heading', { level: 2 })).textContent).toBe('INV-1007');
  });

  it("heads a record whose title is a choice with the choice's word, not the stored value", async () => {
    const worded = [...columns, spec({ name: 'kind', label: 'Drawn from', logicalType: 'enum', enumValues: ['lettering'], enumLabels: { lettering: 'The lettering' } })];
    const api = makeApi();
    api.get = vi.fn(async () => ({ data: { ...RECORD, kind: 'lettering' }, inboundCounts: REFERENCES }));
    renderRecord(api, { columns: worded, keyField: 'kind', related: makeRelated() });
    expect((await screen.findByRole('heading', { level: 2 })).textContent).toBe('The lettering');
  });

  it('renders the keyField value even when the list cap dropped its column spec', async () => {
    // Generation's ~8-column cap routinely excludes the display column (a
    // free-text company name) from `config.columns` while still naming it in
    // `keyField` — the hero reads the RECORD, not the specs.
    const api = makeApi();
    api.get = vi.fn(async () => ({
      data: { ...RECORD, company: 'Drift & Fern' },
      inboundCounts: REFERENCES,
    }));
    renderRecord(api, { keyField: 'company', related: makeRelated() });
    expect((await screen.findByRole('heading', { level: 2 })).textContent).toBe('Drift & Fern');
  });

  it('related tab: real grid rows via the fk filter, count pill as total', async () => {
    const related = makeRelated();
    renderRecord(makeApi(), { related });

    // The tab is count-pilled from referenceCounts and its grid loads with
    // the fk equality filter + the related table's own default sort.
    expect(await screen.findByRole('tab', { name: /Invoice items/ })).toBeDefined();
    await screen.findByText('Design retainer');
    expect(related.list).toHaveBeenCalledWith(
      'public.invoice_items',
      expect.objectContaining({
        where: { column: 'invoice_id', op: 'eq', value: 7 },
        order: [{ column: 'item_id', dir: 'desc' }],
      }),
    );
  });

  it('related rows emit record-open with the TARGET table when linkable', async () => {
    const user = userEvent.setup();
    const onEvent = vi.fn();
    renderRecord(makeApi(), { related: makeRelated(), onEvent });
    await user.click(await screen.findByText('Design retainer'));
    expect(onEvent).toHaveBeenCalledWith({
      type: 'record-open',
      connectionId: 'conn_1',
      table: 'public.invoice_items',
      recordId: '21',
    });
  });

  it('related rows stay un-linked when the table has no page (D5 degradation)', async () => {
    const user = userEvent.setup();
    const onEvent = vi.fn();
    renderRecord(makeApi(), {
      related: makeRelated({
        resolve: vi.fn(async () => null),
        linkable: vi.fn(() => false),
      }),
      onEvent,
    });
    // Derived columns render the raw keys; clicking a row emits nothing.
    await user.click(await screen.findByText('Design retainer'));
    expect(onEvent).not.toHaveBeenCalled();
  });

  it('readOnly: no Edit, no Delete, anywhere', async () => {
    renderRecord(makeApi(), { readOnly: true, related: makeRelated() });
    await screen.findByRole('heading', { level: 2 });
    expect(screen.queryByRole('button', { name: 'Edit' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
  });

  it('the Activity tab is ABSENT without a feed, present with one', async () => {
    const { unmount } = renderRecord(makeApi(), { related: makeRelated() });
    await screen.findByRole('heading', { level: 2 });
    expect(screen.queryByRole('tab', { name: 'Activity' })).toBeNull();
    unmount();

    const user = userEvent.setup();
    const feed: RecordActivityFeed = {
      list: vi.fn(async () => ({
        entries: [
          { id: 'aud_1', actorLabel: 'Ava Reyes', action: 'record.update', at: 1_750_000_000_000, changedFields: 2 },
        ],
        nextCursor: null,
      })),
    };
    renderRecord(makeApi(), { related: makeRelated(), activity: feed });
    await user.click(await screen.findByRole('tab', { name: 'Activity' }));
    expect(await screen.findByText('Ava Reyes updated this record')).toBeDefined();
    expect(screen.getByText('2 fields changed')).toBeDefined();
  });

  it('activity empty state says "No activity recorded", never "nothing happened"', async () => {
    const user = userEvent.setup();
    const feed: RecordActivityFeed = { list: vi.fn(async () => ({ entries: [], nextCursor: null })) };
    renderRecord(makeApi(), { related: makeRelated(), activity: feed });
    await user.click(await screen.findByRole('tab', { name: 'Activity' }));
    expect(await screen.findByText('No activity recorded')).toBeDefined();
  });

  it('edit saves through the existing RecordForm flow and refetches', async () => {
    const user = userEvent.setup();
    const api = makeApi();
    renderRecord(api, { related: makeRelated() });
    await user.click(await screen.findByRole('button', { name: 'Edit' }));
    const dialog = await screen.findByRole('dialog');
    const submit = within(dialog).getByRole('button', { name: 'Save changes' });
    await user.click(submit);
    await waitFor(() => {
      expect(api.update).toHaveBeenCalled();
    });
    // The record as the page loaded it rides beside the change: the state the person saw.
    expect((api.update as unknown as { mock: { calls: unknown[][] } }).mock.calls[0]?.[4]).toEqual(RECORD);
    expect(await screen.findByText('Changes saved.')).toBeDefined();
    // The page refetches the record so the new values render.
    expect(api.get).toHaveBeenCalledTimes(2);
  });

  it('delete: preflight consequences, type-to-confirm, then onDeleted(undoToken)', async () => {
    const user = userEvent.setup();
    const api = makeApi();
    const onDeleted = vi.fn();
    renderRecord(api, { related: makeRelated(), onDeleted });

    await user.click(await screen.findByRole('button', { name: 'Delete' }));
    await waitFor(() => {
      expect(api.remove).toHaveBeenCalledWith('7', { dryRun: true });
    });
    // By the name people know the table by, and how many of its rows.
    await waitFor(() => expect(document.querySelector('[data-part="delete-consequences"]')?.textContent).toBe('Invoice items3 rows'));

    const confirmInput = document.querySelector('[data-part="confirm-input"]') as HTMLInputElement;
    const confirmDialog = confirmInput.closest('[role="dialog"]') as HTMLElement;
    const confirmButton = within(confirmDialog).getByRole('button', { name: 'Delete' }) as HTMLButtonElement;
    expect(confirmButton.disabled).toBe(true);
    await user.type(confirmInput, 'INV-1007');
    await user.click(confirmButton);

    await waitFor(() => {
      expect(api.remove).toHaveBeenCalledWith('7', { confirm: true });
    });
    // The host navigates and owns the undo toast.
    expect(onDeleted).toHaveBeenCalledWith('undo_delete');
  });

  it('a 404 reports onMissing instead of rendering an error card', async () => {
    const api = makeApi();
    api.get = vi.fn(async () => {
      throw Object.assign(new Error('Not found'), { status: 404 });
    });
    const onMissing = vi.fn();
    renderRecord(api, { related: makeRelated(), onMissing });
    await waitFor(() => {
      expect(onMissing).toHaveBeenCalled();
    });
    expect(screen.queryByText('Failed to load the record.')).toBeNull();
  });
});

describe('in-tab create (30 follow-up — "Add item")', () => {
  const fkSpec = spec({
    name: 'invoice_id',
    label: 'Invoice',
    logicalType: 'integer',
    nullable: false,
    fk: { table: 'public.invoices', column: 'id' },
  });

  function makeChildApi(): CrudApi {
    const child = makeApi();
    child.create = vi.fn(async () => ({ data: null, undoToken: null }));
    return child;
  }

  function creatableRelated(childApi: CrudApi, overrides: Partial<PageRecordRelated> = {}): PageRecordRelated {
    return makeRelated({
      resolve: vi.fn(async () => ({
        columns: [...relatedColumns, fkSpec],
        defaultSort: null,
        canCreate: true,
      })),
      api: vi.fn(() => childApi),
      ...overrides,
    });
  }

  it('creates a child born attached: FK injected at submit, never rendered as a field', async () => {
    const user = userEvent.setup();
    const api = makeApi();
    const childApi = makeChildApi();
    const related = creatableRelated(childApi);
    renderRecord(api, { related });

    await user.click(await screen.findByRole('button', { name: 'New row' }));
    // The implied FK is not a choice — "add to THIS invoice" must not invite
    // picking another one: the form renders every other column, never the FK.
    const form = document.getElementById('page-record-add-public.invoice_items') as HTMLElement;
    expect(form).not.toBeNull();
    expect(within(form).queryByLabelText(/Invoice$/)).toBeNull();
    await user.type(within(form).getByLabelText(/Description/), 'Follow-up sprint');
    // The dialog's own word for the action: "Create {entity}".
    await user.click(screen.getByRole('button', { name: 'Create invoice item' }));

    await waitFor(() => {
      expect(childApi.create).toHaveBeenCalledTimes(1);
    });
    expect(childApi.create).toHaveBeenCalledWith(
      expect.objectContaining({ description: 'Follow-up sprint', invoice_id: 7 }),
    );
    // The tab refetches its rows and the parent reloads (fresh count pills).
    await waitFor(() => {
      expect(related.list).toHaveBeenCalledTimes(2);
      expect(api.get).toHaveBeenCalledTimes(2);
    });
  });

  it('a refused new row is said in its window, and gone once that is closed', async () => {
    const user = userEvent.setup();
    const childApi = makeChildApi();
    childApi.create = vi.fn(async () => Promise.reject(Object.assign(new Error('The row was refused.'), { fieldIssues: { description: { code: 'duplicate' } } })));
    renderRecord(makeApi(), { related: creatableRelated(childApi) });
    await user.click(await screen.findByRole('button', { name: 'New row' }));
    await user.type(within(screen.getByRole('dialog')).getByLabelText(/Description/), 'Follow-up sprint');
    await user.click(screen.getByRole('button', { name: 'Create invoice item' }));
    expect(await within(screen.getByRole('dialog')).findByText('Already added.')).toBeDefined();
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Cancel' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    await user.click(screen.getByRole('button', { name: 'New row' }));
    expect(within(await screen.findByRole('dialog')).queryByText('Already added.')).toBeNull();
  });

  it("draws the table page's own create form: its designed fields, a column the list leaves out, a choice in its words, a file's upload", async () => {
    // A proof made from its invoice's page: the list shows the description alone, the page's form asks for more.
    const user = userEvent.setup();
    const childApi = makeChildApi();
    const all = [
      ...relatedColumns,
      fkSpec,
      spec({ name: 'kind', label: 'Kind', logicalType: 'enum', enumValues: ['lettering', 'design'] }),
      spec({ name: 'picture', label: 'Picture', logicalType: 'varchar', file: { ref: 'id', accept: ['png'], maxBytes: 1024 } } as GridColumnSpecInput),
      spec({ name: 'note', label: 'Note', logicalType: 'text' }),
    ];
    const formColumns = all.map((column, ordinal) => ({ spec: column as never, ordinal, writable: true, filledBy: column.name === 'item_id' ? ('database' as const) : null, required: false }));
    const upload = vi.fn(async () => ({ ref: 'file_1', file: { id: 'file_1' } as never }));
    const related = creatableRelated(childApi, {
      resolve: vi.fn(async () => ({
        columns: [relatedColumns[1]!, fkSpec],
        defaultSort: null,
        canCreate: true,
        form: parseCrudForm({ form: { v: 2, sections: [{ id: 'main', fields: [{ column: 'kind' }, { column: 'picture' }, { column: 'note' }, { column: 'invoice_id' }] }] } }),
        formColumns,
        facts: { kind: { filledBy: null, required: false, writable: true, enumLabels: { lettering: 'The lettering', design: 'The design' } } },
        files: { resolve: vi.fn(async () => new Map()), upload },
      })),
    });
    renderRecord(makeApi(), { related });

    await user.click(await screen.findByRole('button', { name: 'New row' }));
    const form = document.getElementById('page-record-add-public.invoice_items') as HTMLElement;
    // The designed fields, the note the list leaves out among them; the link to this invoice never a field.
    expect(within(form).getByLabelText(/Note/)).toBeTruthy();
    expect(within(form).queryByLabelText(/Invoice$/)).toBeNull();
    expect(within(form).queryByLabelText(/Description/)).toBeNull();
    // A choice in the app's words, not its stored values.
    expect(within(form).getAllByText('The lettering').length).toBeGreaterThan(0);
    expect(within(form).queryByText('lettering')).toBeNull();
    // The picture is a file field: an upload, not a box for an id.
    expect(within(form).queryByRole('textbox', { name: /Picture/ })).toBeNull();
    expect(form.querySelector('input[type="file"]')).not.toBeNull();
  });

  it('offers nothing without the capability, without the api, or on a readOnly page', async () => {
    // canCreate absent (an older host, or a viewer's target page) → no button.
    const absent = renderRecord(makeApi(), {
      related: makeRelated({ api: vi.fn(() => makeChildApi()) }),
    });
    await screen.findByText('Design retainer');
    expect(screen.queryByRole('button', { name: 'New row' })).toBeNull();
    absent.unmount();

    // Capability present but the PARENT page is readOnly → no write
    // affordance anywhere, tabs included.
    const readOnly = renderRecord(makeApi(), {
      related: creatableRelated(makeChildApi()),
      readOnly: true,
    });
    await screen.findByText('Design retainer');
    expect(screen.queryByRole('button', { name: 'New row' })).toBeNull();
    readOnly.unmount();

    // Capability present but no write api wired → read-only tab, as before.
    renderRecord(makeApi(), {
      related: makeRelated({
        resolve: vi.fn(async () => ({ columns: relatedColumns, defaultSort: null, canCreate: true })),
      }),
    });
    await screen.findByText('Design retainer');
    expect(screen.queryByRole('button', { name: 'New row' })).toBeNull();
  });

  it('the empty tab offers the same door — the first child starts here', async () => {
    const related = creatableRelated(makeChildApi(), {
      list: vi.fn(async () => ({ data: [], cursor: { next: null } })),
    });
    renderRecord(makeApi(), { related });
    expect(await screen.findByText('No related records')).toBeDefined();
    expect(screen.getByRole('button', { name: 'New row' })).toBeDefined();
  });

  it('a tab says its own empty words, where its page gave some', async () => {
    const related = creatableRelated(makeChildApi(), { list: vi.fn(async () => ({ data: [], cursor: { next: null } })) });
    renderRecord(makeApi(), { related, tabs: TABS.map((tab) => ({ ...tab, empty: { title: 'Nothing done yet', body: 'A top up shows here.' } })) });
    expect(await screen.findByText('Nothing done yet')).toBeDefined();
    expect(screen.getByText('A top up shows here.')).toBeDefined();
    expect(screen.queryByText('No related records')).toBeNull();
  });

  it('no New row where rows are made elsewhere, empty or not', async () => {
    const empty = creatableRelated(makeChildApi(), { list: vi.fn(async () => ({ data: [], cursor: { next: null } })) });
    const first = renderRecord(makeApi(), { related: empty, tabs: TABS.map((tab) => ({ ...tab, noNew: true })) });
    expect(await screen.findByText('No related records')).toBeDefined();
    expect(screen.queryByRole('button', { name: 'New row' })).toBeNull();
    first.unmount();
    // With rows in it: the same tab without the flag offers New, with it does not.
    renderRecord(makeApi(), { related: creatableRelated(makeChildApi()), tabs: TABS.map((tab) => ({ ...tab, noNew: true })) });
    await screen.findByRole('heading', { name: 'INV-1007' });
    // The tab's rows are in: this is where a tab with rows offers New.
    await waitFor(() => expect(document.querySelectorAll('[role="row"]').length).toBeGreaterThan(1));
    expect(screen.queryByRole('button', { name: 'New row' })).toBeNull();
  });
});

describe('what the host has to say about the record', () => {
  it('is drawn between the heading and the fields, announced as it appears, and absent when there is nothing to say', async () => {
    const quiet = renderRecord(makeApi(), { related: makeRelated() });
    await screen.findByRole('heading', { name: 'INV-1007' });
    expect(screen.queryByRole('alert')).toBeNull();
    quiet.unmount();
    const { container } = renderRecord(makeApi(), { related: makeRelated(), notice: <p>Add at least 1 row of order lines first.</p> });
    const notice = await screen.findByRole('alert');
    expect(notice.textContent).toBe('Add at least 1 row of order lines first.');
    const fields = container.querySelector('[data-part="record-fields"]')!;
    // Before the fields, in document order.
    expect(notice.compareDocumentPosition(fields) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

// --- attachments panel ------------------

describe('PageRecord — the Attachments panel', () => {
  const attachment = (over: Partial<RecordAttachment> = {}): RecordAttachment => ({
    id: 'file_01M1Q2R3S4T5V6W7X8Y9Z0ABCD',
    filename: 'contract.pdf',
    mime: 'application/pdf',
    sizeBytes: 4096,
    createdAt: 1_750_000_000_000,
    contentPath: '/api/v1/files/file_01M1Q2R3S4T5V6W7X8Y9Z0ABCD/content',
    ...over,
  });

  it('does not render without the adapter', async () => {
    renderRecord(makeApi());
    await screen.findByRole('heading', { level: 2 });
    // The same rule `related` and `activity` follow: absent ⇒ no tab at all,
    // so a page whose `config.attachments` is off is untouched.
    expect(screen.queryByRole('tab', { name: /files/i })).toBeNull();
  });

  it('lists what the adapter returns', async () => {
    const attachments = {
      list: vi.fn().mockResolvedValue([attachment()]),
      upload: vi.fn(),
      remove: vi.fn(),
    };
    renderRecord(makeApi(), { attachments, canAttach: true });
    await userEvent.setup().click(await screen.findByRole('tab', { name: /files/i }));
    expect(await screen.findByText('contract.pdf')).toBeTruthy();
  });

  it('upload GROWS the list: the new file joins the ones already there', async () => {
    // The done-when clause "upload -> list grows". Growth, not presence: the
    // panel appends the server's row to the state it already holds
    // (`setItems([...current, uploaded])`) rather than re-listing, so a handler
    // that REPLACED `items` with the single uploaded row would still satisfy
    // "the new filename is on screen" while silently dropping every file the
    // record already had. Both halves are asserted below.
    const user = userEvent.setup();
    const added = attachment({
      id: 'file_02N2P3Q4R5S6T7U8V9W0XYZABC',
      filename: 'signed-addendum.pdf',
      sizeBytes: 8192,
      contentPath: '/api/v1/files/file_02N2P3Q4R5S6T7U8V9W0XYZABC/content',
    });
    const attachments = {
      list: vi.fn().mockResolvedValue([attachment()]),
      upload: vi.fn().mockResolvedValue(added),
      remove: vi.fn(),
    };
    renderRecord(makeApi(), { attachments, canAttach: true });
    await user.click(await screen.findByRole('tab', { name: /files/i }));
    await screen.findByText('contract.pdf');

    const panel = document.querySelector('[data-part="record-attachments"]') as HTMLElement;
    expect(panel.querySelectorAll('[data-part="attachment-row"]').length).toBe(1);
    await user.upload(
      panel.querySelector('input[type="file"]') as HTMLInputElement,
      // DIFFERENT from the adapter's `filename` on purpose. With both named
      // the same, a panel that synthesised a row from the local `File` would
      // pass this test identically to one that appended the server's answer —
      // and only the second is correct, because the server is what renames,
      // de-duplicates and assigns the id the download link needs.
      new File(['%PDF-1.7'], 'local-scan.pdf', { type: 'application/pdf' }),
    );

    expect(await screen.findByText('signed-addendum.pdf')).toBeTruthy();
    expect(within(panel).queryByText('local-scan.pdf')).toBeNull();
    // Grew, not replaced: the record's existing file survives its own upload.
    expect(within(panel).getByText('contract.pdf')).toBeTruthy();
    await waitFor(() => {
      expect(panel.querySelectorAll('[data-part="attachment-row"]').length).toBe(2);
    });
    expect(attachments.upload).toHaveBeenCalledWith(
      expect.objectContaining({ file: expect.objectContaining({ name: 'local-scan.pdf' }) }),
    );
  });

  it('keeps the dropzone on a READ-ONLY source, which is what the sidecar is for', async () => {
    // The regression this pins: the panel used to receive `writable && canAttach`,
    // so a read-only source hid the dropzone — on exactly the connections the
    // sidecar mode exists to serve. The server never asked for
    // that AND: `routes/pages/index.ts` computes `canAttach` from the table's
    // `:update` grant and says in its own comment that deriving it from
    // `canUpdate` "would hide the panel on exactly the connections it exists
    // for". `readOnly` is stamped on every `read-only-analytics` page the
    // engine generates, so this combination is reachable in the product.
    const attachments = {
      list: vi.fn().mockResolvedValue([attachment()]),
      upload: vi.fn(),
      remove: vi.fn(),
    };
    renderRecord(makeApi(), { attachments, canAttach: true, readOnly: true });
    await userEvent.setup().click(await screen.findByRole('tab', { name: /files/i }));
    await screen.findByText('contract.pdf');
    expect(document.querySelector('input[type="file"]')).not.toBeNull();
  });

  it('hides the dropzone when the server said this caller cannot attach', async () => {
    const attachments = {
      list: vi.fn().mockResolvedValue([attachment()]),
      upload: vi.fn(),
      remove: vi.fn(),
    };
    renderRecord(makeApi(), { attachments, canAttach: false });
    await userEvent.setup().click(await screen.findByRole('tab', { name: /files/i }));
    await screen.findByText('contract.pdf');
    // `canAttach` comes from the page reply, so the panel never offers
    // an affordance the server would refuse.
    expect(document.querySelector('input[type="file"]')).toBeNull();
  });

  it('removes optimistically and offers Undo', async () => {
    const user = userEvent.setup();
    const attachments = {
      list: vi.fn().mockResolvedValue([attachment()]),
      upload: vi.fn(),
      remove: vi.fn().mockResolvedValue(undefined),
      restore: vi.fn().mockResolvedValue(undefined),
    };
    renderRecord(makeApi(), { attachments, canAttach: true });
    await user.click(await screen.findByRole('tab', { name: /files/i }));
    await screen.findByText('contract.pdf');

    // Scoped to the panel: the page's own Delete-record button matches too.
    const panel = document.querySelector('[data-part="record-attachments"]') as HTMLElement;
    await user.click(within(panel).getByRole('button', { name: /delete/i }));
    expect(attachments.remove).toHaveBeenCalledWith(attachment().id);
    // Trash, not delete: a confirm dialog in front of a reversible action
    // is a dialog nobody reads, so the panel offers Undo instead.
    await user.click(await screen.findByRole('button', { name: /undo/i }));
    expect(attachments.restore).toHaveBeenCalledWith(attachment().id);
  });
});

describe('PageRecord — the record’s Files tab', () => {
  const PHOTO = 'file_01M1Q2R3S4T5V6W7X8Y9Z0ABCD';
  const SCAN = 'file_01M1Q2R3S4T5V6W7X8Y9Z0ABCE';
  const withPhoto = [...columns, spec({ name: 'photo', label: 'Photo', logicalType: 'varchar', file: { ref: 'url', accept: ['png', 'jpeg', 'webp', 'gif'] } })];
  const file = (id: string, filename: string): RecordAttachment => ({ id, filename, mime: 'image/jpeg', sizeBytes: 1200, createdAt: 0, contentPath: `/api/v1/files/${id}/content` });
  function apiWithPhoto(): CrudApi {
    const api = makeApi();
    api.get = vi.fn(async () => ({ data: { ...RECORD, photo: `https://admin.example.com/api/v1/files/${PHOTO}/content` }, inboundCounts: REFERENCES }));
    return api;
  }

  it('counts what the record holds, says what the tab is, and links the Files page for those who can open it', async () => {
    const attachments = { list: vi.fn(async () => [file(PHOTO, 'wings.jpg'), file(SCAN, 'allergens.pdf')]), upload: vi.fn(), remove: vi.fn(), allFilesHref: '/files' };
    renderRecord(apiWithPhoto(), { columns: withPhoto, attachments: attachments as never, canAttach: true });
    const tab = await screen.findByRole('tab', { name: /Files/ });
    await waitFor(() => expect(tab.textContent).toContain('2'));
    await userEvent.click(tab);
    expect(await screen.findByText('Files kept with this record.')).toBeTruthy();
    expect(screen.getByRole('link', { name: 'All files are on the Files page' }).getAttribute('href')).toBe('/files');
  });

  it('a file a column names says so, with no Delete; a file kept beside the record keeps its Delete', async () => {
    const attachments = { list: vi.fn(async () => [file(PHOTO, 'wings.jpg'), file(SCAN, 'allergens.pdf')]), upload: vi.fn(), remove: vi.fn(async () => undefined) };
    renderRecord(apiWithPhoto(), { columns: withPhoto, attachments: attachments as never, canAttach: true });
    await userEvent.click(await screen.findByRole('tab', { name: /Files/ }));
    const rows = await screen.findAllByRole('listitem');
    const photo = rows.find((row) => row.textContent?.includes('wings.jpg'))!;
    const scan = rows.find((row) => row.textContent?.includes('allergens.pdf'))!;
    expect(within(photo).getByText('In Photo')).toBeTruthy();
    expect(within(photo).getByText("Change it in the record's Photo field.")).toBeTruthy();
    expect(within(photo).queryByRole('button', { name: 'Delete' })).toBeNull();
    expect(within(scan).getByRole('button', { name: 'Delete' })).toBeTruthy();
    // No link for someone who cannot open the Files page.
    expect(screen.queryByRole('link', { name: 'All files are on the Files page' })).toBeNull();
  });

  it('the panel’s own column (its files kept in a column of the record) keeps Delete on every file', async () => {
    const api = makeApi();
    api.get = vi.fn(async () => ({ data: { ...RECORD, docs: JSON.stringify([SCAN]) }, inboundCounts: REFERENCES }));
    const attachments = { list: vi.fn(async () => [file(SCAN, 'allergens.pdf')]), upload: vi.fn(), remove: vi.fn(), column: 'docs' };
    renderRecord(api, { columns: [...columns, spec({ name: 'docs', label: 'Docs', logicalType: 'text', file: { ref: 'id', multiple: true } })], attachments: attachments as never, canAttach: true });
    await userEvent.click(await screen.findByRole('tab', { name: /Files/ }));
    const row = (await screen.findAllByRole('listitem')).find((item) => item.textContent?.includes('allergens.pdf'))!;
    expect(within(row).getByRole('button', { name: 'Delete' })).toBeTruthy();
    expect(within(row).queryByText('In Docs')).toBeNull();
  });
});
