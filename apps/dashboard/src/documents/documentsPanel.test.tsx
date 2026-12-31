// SPDX-License-Identifier: MIT
// @vitest-environment happy-dom
/**
 * The Documents panel and Make button (a11y half).
 *
 * ─── Accessibility is asserted HERE because nothing else can see this ──────
 *
 * `packages/ui/scripts/a11y-sweep.mjs` runs axe over the workspace Storybook,
 * whose globs are `packages/ui`, `packages/charts` and `packages/widgets` — no
 * `apps/dashboard` surface has ever been in it. So a dashboard screen's roles
 * and names are pinned by its own tests or by nothing at all. The names below
 * are the ones axe would check.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { bootstrapQuery } from '../app/bootstrap.js';
import { DocumentsPanel, MakeDocumentButton } from './DocumentsPanel.js';
import { entityKey, type DocumentRow } from './documentsApi.js';

const fetchDocumentsForEntity = vi.hoisted(() => vi.fn());
const renderDocumentFor = vi.hoisted(() => vi.fn());
vi.mock('./documentsApi.js', async (importOriginal) => ({
  ...(await importOriginal<typeof import('./documentsApi.js')>()),
  fetchDocumentsForEntity,
  renderDocumentFor,
}));

function row(over: Partial<DocumentRow> = {}): DocumentRow {
  return {
    id: 'doc_1',
    profileId: 'dpf_1',
    addOnKey: 'invoices',
    kind: 'invoice',
    connectionId: 'conn_1',
    entityTable: 'public.orders',
    entityId: 'id=1',
    subject: {},
    number: 'INV-1042',
    locale: 'en-US',
    format: 'pdf',
    status: 'rendered',
    error: null,
    delivery: null,
    renderedAt: 1,
    voidedAt: null,
    voidReason: null,
    createdAt: 1,
    redacted: false,
    hasContent: true,
    ...over,
  };
}

/** The panel for a person holding these. */
function signedIn(systemActions: string[]) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(bootstrapQuery().queryKey, { roles: [], systemActions } as never);
  return renderPanel(client);
}

function renderPanel(client = new QueryClient({ defaultOptions: { queries: { retry: false } } })) {
  return render(
    <QueryClientProvider client={client}>
      <DocumentsPanel entityTable="public.orders" entityId="id=1" />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  fetchDocumentsForEntity.mockReset();
  renderDocumentFor.mockReset();
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('the documents panel', () => {
  it('says so plainly when a record has none', async () => {
    fetchDocumentsForEntity.mockResolvedValue([]);
    renderPanel();
    expect(await screen.findByText(/no documents have been drawn/i)).toBeTruthy();
  });

  it('hands out an e-invoice’s XML beside the document, where there is one', async () => {
    fetchDocumentsForEntity.mockResolvedValue([row({ hasXml: true }), row({ id: 'doc_2', number: 'INV-1043', hasXml: false })]);
    renderPanel();
    const links = await screen.findAllByRole('link', { name: 'Download the e-invoice as XML' });
    expect(links.map((link) => link.getAttribute('href'))).toEqual(['/api/v1/documents/doc_1/content?format=xml']);
  });

  it('marks the original and a copy, and says why one was held back', async () => {
    fetchDocumentsForEntity.mockResolvedValue([
      row({ original: { format: 'zugferd', profile: 'en16931', madeAt: 1 } }),
      row({ id: 'doc_2', copy: true }),
      row({ id: 'doc_3', status: 'failed', hasContent: false, held: { says: { 'en-US': 'The customer has no address.' } } }),
    ]);
    renderPanel();
    expect(await screen.findByText(/· original/)).toBeTruthy();
    expect(screen.getByText(/· copy/)).toBeTruthy();
    expect(screen.getByText('The customer has no address.')).toBeTruthy();
  });

  it('says under a document that the original of its record is gone', async () => {
    fetchDocumentsForEntity.mockResolvedValue([row({ originalMissing: { 'en-US': 'Its e-invoice is not here.', 'de-DE': 'Die E-Rechnung fehlt.' } })]);
    renderPanel();
    expect(await screen.findByText('Its e-invoice is not here.')).toBeTruthy();
    expect(screen.getByRole('link', { name: /download/i })).toBeTruthy();
  });

  it('says when a document was deleted for its keeping time', async () => {
    fetchDocumentsForEntity.mockResolvedValue([row({ hasContent: false, clearedAt: Date.UTC(2026, 11, 4, 12) })]);
    renderPanel();
    expect(await screen.findByText(/Deleted on .*2026, when its keeping time ended\./)).toBeTruthy();
    expect(screen.getByText('INV-1042')).toBeTruthy();
    expect(screen.queryByRole('link', { name: /download/i })).toBeNull();
  });

  it('lists a drawn document by its number, with named links', async () => {
    fetchDocumentsForEntity.mockResolvedValue([row()]);
    renderPanel();
    expect(await screen.findByText('INV-1042')).toBeTruthy();
    // NAMED links, not two identical icon buttons. "Download" and "Print" are
    // what a screen reader announces; two unnamed anchors would be two
    // identical, meaningless stops.
    expect(screen.getByRole('link', { name: /download/i })).toBeTruthy();
    expect(screen.getByRole('link', { name: /print/i })).toBeTruthy();
  });

  it('shows a REDACTED row, and offers no download for it', async () => {
    /*
     * The row's existence is a fact the record page must not lie about, and
     * its contents are not this caller's to read. A download button here would
     * lead to a 403 the server is right to send — a worse answer than none.
     */
    fetchDocumentsForEntity.mockResolvedValue([row({ redacted: true, subject: null })]);
    renderPanel();
    expect(await screen.findByText('INV-1042')).toBeTruthy();
    expect(screen.getByText(/you may not read this one/i)).toBeTruthy();
    expect(screen.queryByRole('link', { name: /download/i })).toBeNull();
  });

  it('marks a voided document rather than hiding it', async () => {
    fetchDocumentsForEntity.mockResolvedValue([row({ status: 'voided' })]);
    renderPanel();
    expect(await screen.findByText(/voided/i)).toBeTruthy();
  });

  it('says why amounts have no currency, once, and how to set one', async () => {
    fetchDocumentsForEntity.mockResolvedValue([row({ noCurrency: true }), row({ id: 'doc_2', noCurrency: true })]);
    const manager = signedIn(['connections.manage']);
    expect(await screen.findAllByText('No currency is set for this connection')).toHaveLength(1);
    expect(screen.getByRole('link', { name: 'Open Data connections' }).getAttribute('href')).toBe('/studio');
    manager.unmount();
    // Whoever may not set it is told whom to ask, and is given no link that refuses them.
    signedIn([]);
    expect(await screen.findByText(/ask somebody who manages data connections/i)).toBeTruthy();
    expect(screen.queryByRole('link', { name: 'Open Data connections' })).toBeNull();
  });

  it('says nothing of it for documents that have theirs', async () => {
    fetchDocumentsForEntity.mockResolvedValue([row({ noCurrency: false })]);
    renderPanel();
    expect(await screen.findByText('INV-1042')).toBeTruthy();
    expect(screen.queryByTestId('documents-no-currency')).toBeNull();
  });

  it('opens the print view in a new tab WITHOUT handing it this one', async () => {
    // The print view is a sandboxed page of add-on-drawn HTML. A new tab that
    // kept `window.opener` could navigate the tab that opened it.
    fetchDocumentsForEntity.mockResolvedValue([row()]);
    renderPanel();
    const print = await screen.findByRole('link', { name: /print/i });
    expect(print.getAttribute('target')).toBe('_blank');
    expect(print.getAttribute('rel')).toContain('noopener');
  });
});

describe('the Make button', () => {
  const profile = {
    id: 'dpf_1',
    addOnKey: 'invoices',
    kind: 'invoice',
    name: 'Invoice',
    connectionId: 'conn_1',
    table: 'public.orders',
    enabled: true,
  };

  function renderButton(profiles: (typeof profile)[]) {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
      <QueryClientProvider client={client}>
        <MakeDocumentButton profiles={profiles} pk={{ id: 1 }} />
      </QueryClientProvider>,
    );
  }

  it('renders NOTHING when no mapping covers this table', () => {
    // An affordance that cannot do anything invites a click and then explains
    // itself.
    const { container } = renderButton([]);
    expect(container.querySelector('button')).toBeNull();
  });

  it('names what it will make when there is one mapping', async () => {
    renderButton([profile]);
    expect(screen.getByRole('button', { name: /make invoice/i })).toBeTruthy();
  });

  it('names EACH mapping when there are several', () => {
    /*
     * A menu would be tidier and is wrong at two items: it hides both behind a
     * click to save a few pixels on a topbar that has room, and it turns two
     * distinct named actions into one unnamed one.
     */
    renderButton([profile, { ...profile, id: 'dpf_2', name: 'Proforma' }]);
    expect(screen.getByRole('button', { name: 'Invoice' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Proforma' })).toBeTruthy();
  });

  it('asks the server to draw the mapping that was clicked', async () => {
    renderDocumentFor.mockResolvedValue({ jobId: 'job_1' });
    const user = userEvent.setup();
    renderButton([profile, { ...profile, id: 'dpf_2', name: 'Proforma' }]);
    await user.click(screen.getByRole('button', { name: 'Proforma' }));
    await waitFor(() =>
      expect(renderDocumentFor).toHaveBeenCalledWith({ profileId: 'dpf_2', pk: { id: 1 } }),
    );
  });
});

describe('a document that is kept nowhere', () => {
  const card = { id: 'dpf_card', addOnKey: 'offers', kind: 'gift-card', name: 'Gift card', connectionId: 'conn_1', table: 'public.offers_gift_cards', enabled: true };
  const renderCard = () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    return render(
      <QueryClientProvider client={client}>
        <MakeDocumentButton profiles={[card]} pk={{ id: 7 }} />
      </QueryClientProvider>,
    );
  };

  it('opens the address that prints it once, in a tab of its own — and a stored document opens none', async () => {
    const open = vi.spyOn(window, 'open').mockImplementation(() => null);
    renderDocumentFor.mockResolvedValue({ printUrl: '/api/v1/documents/print-once/tkt_1', ephemeral: true });
    const user = userEvent.setup();
    renderCard();
    await user.click(screen.getByRole('button', { name: /gift card/i }));
    await waitFor(() => expect(open).toHaveBeenCalledWith('/api/v1/documents/print-once/tkt_1', '_blank', 'noopener'));
    expect(open).toHaveBeenCalledTimes(1);
    // An invoice is a job: the register shows it when it is drawn, and nothing is opened.
    renderDocumentFor.mockResolvedValue({ jobId: 'job_1' });
    await user.click(screen.getByRole('button', { name: /gift card/i }));
    await waitFor(() => expect(renderDocumentFor).toHaveBeenCalledTimes(2));
    expect(open).toHaveBeenCalledTimes(1);
    open.mockRestore();
  });
});

describe('the register’s key for a source row', () => {
  it('is the same literal string the server writes', () => {
    /*
     * `entityKeyOf` in `packages/meta/src/repos/documents.ts` — pinned to this
     * exact string by `repos.documents.test.ts`. The two are restatements of
     * one format, so they are held to the literal rather than to each other:
     * the dashboard does not depend on `@adminium/meta`, and a test that
     * compared them would need to.
     */
    expect(entityKey({ order_id: 4118, line_no: 2 })).toBe('line_no=2|order_id=4118');
    // Sorted, because `jsonb` reorders keys on postgres and mysql.
    expect(entityKey({ line_no: 2, order_id: 4118 })).toBe(entityKey({ order_id: 4118, line_no: 2 }));
    // The single-key case every record page hits.
    expect(entityKey({ id: 7 })).toBe('id=7');
  });
});
