// SPDX-License-Identifier: MIT
/**
 * The host for a page an ADD-ON owns: `/add-ons/<key>/<ref>`.
 *
 * One route serves every add-on page there will ever be, so this component
 * answers three questions before it renders anything: does this add-on
 * contribute pages at all, does it have one at this address, and can its module
 * be fetched and checked. Each of those has its own sentence on screen, because
 * each has a different answer — install it, check the URL, or something is
 * wrong with the package.
 *
 * **A blank screen is the one outcome this route may never produce.** It is
 * also the default outcome of getting any of this subtly wrong: a bundle that
 * brought its own react-query hangs in an empty provider, a module whose
 * integrity fails imports as nothing, and a page component that throws takes
 * the shell down with it if nothing catches it. Hence the named states, the
 * error boundary, and the runtime installed BEFORE the import
 * (`ensureAddOnRuntime`, awaited inside `loadAddOnModule`).
 *
 * The rail's `addOnNav` is the source of truth for what exists — it already
 * lists every page an enabled add-on declares — and the add-ons list reply
 * supplies the URL and the integrity to pin for the module.
 */
import { Component, Suspense, use, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useNavigate, useParams } from '@tanstack/react-router';
import { useQuery, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { Button, EmptyState, Spinner } from '@adminium/ui';

import { ApiError, scopeInstall } from '../app/api.js';
import { addOnNavOf, appSectionsOf, bootstrapQuery, flattenNav, type AddOnNavPage } from '../app/bootstrap.js';
import { splitAddress } from '../apps/installAddress.js';
import { RetiredAddress } from '../apps/RetiredAddress.js';
import { addOnsQuery } from '../studio/add-ons/addOnsApi.js';
import { t } from '../i18n/t.js';
import { useAppToasts } from '../pages/toasts.js';
import { PageActions } from '../shell/PageActionsProvider.js';
import { addOnMessagesReady } from './addOnMessages.js';
import { isComponent, loadAddOnModule } from './client.js';
import { bundleOf } from '../offline/open.js';
import { AddOnInstallContext, AddOnKeyContext, AddOnKeptContext, type AddOnPageKept } from './data-kit/context.js';

/** What an add-on page module's default export must be: a component. */
type PageComponent = (props: Record<string, never>) => ReactNode;

type MountState =
  | { status: 'loading' }
  | { status: 'ready'; Component: PageComponent; kept: AddOnPageKept | null }
  | { status: 'failed'; error: Error }
  /** The code loaded and ran, then stopped: the page's own crash, or a request of its refused. */
  | { status: 'crashed'; error: Error };

/**
 * A page's own crash, kept off the shell.
 *
 * A class component because that is still the only way to catch a render
 * error in React, and the code being caught here is code this repository did
 * not write.
 */
class PageBoundary extends Component<{ children: ReactNode; onError: (error: Error) => void }, { crashed: boolean }> {
  override state = { crashed: false };

  static getDerivedStateFromError(): { crashed: boolean } {
    return { crashed: true };
  }

  override componentDidCatch(error: Error): void {
    this.props.onError(error);
  }

  override render(): ReactNode {
    return this.state.crashed ? null : this.props.children;
  }
}

function Failed({ title, body, onRetry }: { title: string; body: string; onRetry?: () => void }) {
  return (
    <EmptyState
      title={title}
      body={body}
      actions={
        onRetry === undefined ? undefined : (
          <Button onClick={onRetry}>{t('addOns:retry', 'Try again')}</Button>
        )
      }
    />
  );
}

/**
 * Loads the module for one page and renders it, or says why it cannot.
 *
 * `useQuery`, not `useSuspenseQuery`: this component is already rendering a
 * spinner for the module load, so a second suspension would need a boundary
 * above it for no gain — and a suspending read with no boundary renders
 * NOTHING at all, which is the failure this file exists to avoid.
 */
function MountedPage({ page, address, install }: { page: AddOnNavPage; address: string; install: string | null }) {
  const client = useQueryClient();
  const addOns = useQuery(addOnsQuery);
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<MountState>({ status: 'loading' });
  const { refetch } = addOns;
  /** The files that did not come and were looked up once more: an add-on updated under an open page has a new address. */
  const askedAgain = useRef(new Set<string>());

  const installed = addOns.data?.find((addOn) => addOn.key === page.addOnKey);
  const listed = bundleOf(installed, page);
  // A page that works without a signal runs on from the file it began with: a newer one is offered by the page, never put in its place under a save.
  const [began, setBegan] = useState<typeof listed>(undefined);
  if (page.offline !== undefined && began === undefined && listed !== undefined) setBegan(listed);
  const bundle = page.offline === undefined ? listed : (began ?? listed);

  useEffect(() => {
    if (bundle === undefined) return;
    let alive = true;
    setState({ status: 'loading' });
    Promise.all([
      loadAddOnModule({ url: bundle.url, integrity: bundle.integrity, hostApi: installed?.hostApi }),
      // What keeps the page on this phone: fetched for a page that says so, and for no other.
      page.offline === undefined || installed === undefined ? null : import('../offline/page.js').then((module) => module.keepAddOnPage(client, { page, address, install, addOn: installed })).catch(() => null),
    ]).then(
      ([value, kept]) => {
        if (!alive) return;
        if (!isComponent(value)) {
          setState({
            status: 'failed',
            error: new Error(`${page.client} does not export a component as its default export.`),
          });
          return;
        }
        setState({ status: 'ready', Component: value as PageComponent, kept });
      },
      (error: unknown) => {
        if (!alive) return;
        setState({ status: 'failed', error: error instanceof Error ? error : new Error(String(error)) });
        // The list this page read may be older than the add-on: where it names another file now, that one is loaded.
        const file = `${bundle.url} ${bundle.integrity}`;
        if (askedAgain.current.has(file)) return;
        askedAgain.current.add(file);
        // The file that did not come is not the one a page without a signal began with.
        void refetch().then(() => setBegan(undefined));
      },
    );
    return () => {
      alive = false;
    };
  }, [bundle?.url, bundle?.integrity, installed?.hostApi, attempt, refetch]);
  const kept = state.status === 'ready' ? state.kept : null;
  const { push } = useAppToasts();
  useEffect(
    () =>
      kept?.watch((saves) =>
        push({
          variant: 'warning',
          duration: null,
          title: t('addOns:kept.stranded.title', 'Some saves can’t be sent any more'),
          description: t('addOns:kept.stranded.body', '{count, plural, one {# save on this device was} other {# saves on this device were}} made on a page that is no longer in your menu. Nothing sends them now. They are deleted when you sign out.', { count: saves }),
        }),
      ),
    [kept, push],
  );

  // Still asking which bundles this add-on ships.
  if (addOns.isPending) {
    return (
      <div className="flex justify-center py-16">
        <Spinner />
      </div>
    );
  }

  /*
   * The LIST failed, which is a different thing from the package being wrong —
   * and telling them apart matters, because this one is worth retrying and the
   * other is not. Found the honest way: a test stub shaped the reply one level
   * too deep, the query resolved to nothing, and the screen blamed the add-on
   * for not shipping a file it ships perfectly well.
   */
  if (addOns.isError && (page.offline === undefined || addOns.data === undefined)) {
    return (
      <Failed
        title={t('addOns:failed.title', 'This page could not be loaded')}
        body={t(
          'addOns:listFailed.body',
          'The list of installed add-ons could not be read, so there is no way to tell which file this page should load.',
        )}
        onRetry={() => void addOns.refetch()}
      />
    );
  }

  /*
   * The manifest names a module the package does not serve. The server refuses
   * any path the manifest does not declare, so the honest reading is a broken
   * or half-written package rather than a missing file — and an upgrade is what
   * fixes it, which is why this does not offer a retry.
   */
  if (bundle === undefined) {
    return (
      <Failed
        title={t('addOns:noBundle.title', 'This page could not be loaded')}
        body={t(
          'addOns:noBundle.body',
          'The add-on declares this page but does not ship the file it points at. Installing it again, or updating it, is what fixes this.',
        )}
      />
    );
  }

  /*
   * The page was built for a newer Adminium than this one: for a host API this
   * dashboard does not publish, or a data kit newer than its own. Said as what
   * it is — an update opens it, a retry does not — and never as a broken file.
   */
  if (state.status === 'failed' && state.error.name === 'AddOnHostTooOld') {
    return (
      <Failed
        title={t('addOns:tooOld.title', 'This page needs a newer Adminium')}
        body={t(
          'addOns:tooOld.body',
          'This add-on\'s page was built for a newer version of Adminium than this one. Updating Adminium is what opens it; nothing from the page has been run.',
        )}
      />
    );
  }

  /*
   * The code was fetched, checked and ran; then the page stopped. Usually a
   * request of its own was refused (the server's sentence says why), and the
   * fingerprint has nothing to do with it, so it is not blamed.
   */
  if (state.status === 'crashed') {
    const reason = state.error.message;
    return (
      <Failed
        title={t('addOns:failed.title', 'This page could not be loaded')}
        body={
          state.error instanceof ApiError
            ? t('addOns:refused.body', 'The page’s code loaded, but the server refused something it asked for: {reason}', { reason })
            : t('addOns:crashed.body', 'The page’s code loaded, but stopped with an error: {reason}', { reason })
        }
        onRetry={() => setAttempt((value) => value + 1)}
      />
    );
  }

  if (state.status === 'failed') {
    return (
      <Failed
        title={t('addOns:failed.title', 'This page could not be loaded')}
        body={t(
          'addOns:failed.body',
          'The add-on’s code could not be fetched, or it did not match the fingerprint recorded when it was installed. Nothing from it has been run.',
        )}
        onRetry={() => setAttempt((value) => value + 1)}
      />
    );
  }

  if (state.status === 'loading') {
    return (
      <div className="flex justify-center py-16">
        <Spinner />
      </div>
    );
  }

  const Page = state.Component;
  return (
    <PageBoundary
      onError={(error) => {
        setState({ status: 'crashed', error });
      }}
    >
      <Suspense
        fallback={
          <div className="flex justify-center py-16">
            <Spinner />
          </div>
        }
      >
        {/* Whose page this is: the data kit's hooks read it to know whose tables a short name means. */}
        <AddOnKeyContext.Provider value={page.addOnKey}>
          <AddOnKeptContext.Provider value={kept}>
            <Page />
          </AddOnKeptContext.Provider>
        </AddOnKeyContext.Provider>
      </Suspense>
    </PageBoundary>
  );
}

/**
 * The namespace these states are written in is deferred (`addOnMessages.ts`),
 * so it is awaited before anything here renders a sentence. Without this the
 * first paint of "this add-on is not installed" would be the English fallback
 * even for a reader whose language has it translated.
 */
export function AddOnPageHost() {
  return (
    <Suspense
      fallback={
        <div className="flex justify-center py-16">
          <Spinner />
        </div>
      }
    >
      <AddOnPageHostMessages />
    </Suspense>
  );
}

function AddOnPageHostMessages() {
  use(addOnMessagesReady());
  return <ResolvedAddOnPage />;
}

/**
 * While a page of one copy of an add-on is open, every call it makes to its
 * add-on's routes names that copy (`X-Adminium-Install`): the page's own code
 * cannot know which database it was opened for. The page is drawn only once
 * the scope is set, so its first request already carries it.
 */
function InstallScoped({ addOnKey, installId, children }: { addOnKey: string; installId: string | null; children: ReactNode }) {
  const [ready, setReady] = useState(installId === null);
  useLayoutEffect(() => {
    if (installId === null) return undefined;
    const off = scopeInstall(`/api/v1/add-ons/${encodeURIComponent(addOnKey)}`, installId);
    setReady(true);
    return off;
  }, [addOnKey, installId]);
  return ready ? <>{children}</> : null;
}

/**
 * Pages an add-on has since named otherwise: the ref a link still says, and
 * the one it is now. An add-on cannot lead on by itself (its code is loaded
 * only once its page is found), and a link stays in mails and bookmarks for
 * years, so an entry is never taken out.
 */
const RENAMED_PAGES: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  invoices: { documents: 'invoices' },
};

/** A page under the name it had: on to the one it has now, with the rest of the address, its query and its hash. */
function RenamedPage({ address, splat }: { address: string; splat: string }) {
  const navigate = useNavigate();
  useEffect(() => {
    void navigate({ to: '/add-ons/$key/$', params: { key: address, _splat: splat }, search: true, hash: true, replace: true });
  }, [navigate, address, splat]);
  return null;
}

function ResolvedAddOnPage() {
  const { key: address, _splat } = useParams({ from: '/app/add-ons/$key/$' });
  const bootstrap = useSuspenseQuery(bootstrapQuery());
  // `invoices~kiln` is a later copy's address: the pages are the add-on's, the install is that copy.
  const { key } = splitAddress(address);
  const all = addOnNavOf(bootstrap.data).pages.filter((page) => page.addOnKey === key);
  // A row naming a copy opens that copy alone: the pages here are this address's own, and those every copy shares.
  const pages = all.filter((page) => page.address === undefined || page.address === address);
  const sections = appSectionsOf(bootstrap.data).filter((section) => section.kind === 'add-on' && splitAddress(section.appKey).key === key);
  const section = sections.find((candidate) => candidate.appKey === address) ?? null;

  /*
   * The first segment of the splat is the page ref; the rest belongs to the
   * page itself (`documents/42`). An empty splat means the add-on's own root,
   * which resolves to its first declared page — the behaviour `/a/$appKey`
   * already has for a hosted app.
   */
  const ref = (_splat ?? '').split('/')[0] ?? '';
  const page = ref === '' ? pages[0] : pages.find((candidate) => candidate.ref === ref);
  // The copy the page asks: its own row's, else its section's.
  const installId = page?.installId ?? (section as { installId?: string | undefined } | null)?.installId ?? null;

  // A plain address whose copy is gone, while other copies stay: it says where they are, and opens none by itself.
  if (all.length > 0 && section === null && sections.length > 0) {
    return (
      <RetiredAddress
        appName={sections[0]?.label ?? key}
        copies={sections.map((copy) => ({ key, address: copy.appKey, connectionName: connectionNameOf(bootstrap.data, copy as { connectionId?: string | null }) }))}
        linkTo="add-on"
        rest={_splat ?? ''}
      />
    );
  }

  // An address of no copy this reader has (a copy gone, or one of another database's), while they have others: where those are.
  if (pages.length === 0 && all.length > 0) {
    const copies = [...new Map(all.map((row) => [row.address ?? key, row] as const)).values()];
    return (
      <RetiredAddress
        appName={t(copies[0]!.labelKey, copies[0]!.fallback)}
        copies={copies.map((copy) => ({ key, address: copy.address ?? key, connectionName: copy.connectionName ?? null }))}
        linkTo="add-on"
        rest={_splat ?? ''}
      />
    );
  }

  if (pages.length === 0) {
    return (
      <EmptyState
        title={t('addOns:notInstalled.title', 'This add-on is not installed')}
        body={t(
          'addOns:notInstalled.body',
          'The page you followed belongs to an add-on this server does not have installed, or that has been switched off. An administrator can install it from Admin.',
        )}
      />
    );
  }

  if (page === undefined) {
    // Only on to a page that is there: an older version of the add-on still has the old one, and is found above.
    const renamed = Object.hasOwn(RENAMED_PAGES, key) && Object.hasOwn(RENAMED_PAGES[key]!, ref) ? RENAMED_PAGES[key]![ref]! : null;
    if (renamed !== null && pages.some((candidate) => candidate.ref === renamed)) {
      return <RenamedPage address={address} splat={`${renamed}${(_splat ?? '').slice(ref.length)}`} />;
    }
    return (
      <EmptyState
        title={t('addOns:unknown.title', 'No such page')}
        body={t(
          'addOns:unknown.body',
          'This add-on is installed, but it does not have a page at this address.',
        )}
      />
    );
  }

  // Keyed by page: switching between two pages of one add-on is a different
  // module, not a re-render of the same one with new props.
  return (
    <>
      {/* The page's name in the top bar and the browser tab: the shell only knows `/p/…`, and answers "Home" for the rest. */}
      <PageActions title={t(page.labelKey, page.fallback)} />
      <InstallScoped key={address} addOnKey={key} installId={installId}>
        <AddOnInstallContext.Provider value={installId}>
          <MountedPage key={`${address}/${page.ref}`} page={page} address={address} install={installId} />
        </AddOnInstallContext.Provider>
      </InstallScoped>
    </>
  );
}

/** The database a copy's section is for, by name: read off the menu's pages of that database. */
function connectionNameOf(bootstrap: Parameters<typeof appSectionsOf>[0], section: { connectionId?: string | null | undefined }): string | null {
  const id = section.connectionId;
  if (typeof id !== 'string') return null;
  return flattenNav(bootstrap.nav).find((item) => item.connectionId === id && item.connectionName !== null)?.connectionName ?? null;
}
