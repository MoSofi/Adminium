// SPDX-License-Identifier: MIT
/**
 * Studio route factory — mounted under the authed app layout by
 * app/router.tsx. Routes this wave:
 *
 * - `/studio` → connections manager hub
 * - `/studio/connect` → connect wizard (/02/03)
 * - `/studio/pages` → page manager (lifecycle surface)
 * - `/studio/lists` → option lists: the answers a column accepts, named once
 * - `/studio/settings` → workspace settings hub
 * - `/studio/privacy` → privacy notice, a person's data, how long things are kept
 * - `/studio/legal` → the legal texts each app's customers read, per install, and its business identity
 * - `/studio/points` → what a lawyer or a tax adviser looks at, per app and add-on. LAZY like its siblings.
 * - `/studio/translations` → every package's words per language, a package's
 *   page (`/$scope`), its word editor (`/$scope/$tag`) and Export for Adminium
 *   (`/$scope/$tag/export`). LAZY, one chunk.
 * - `/studio/settings/project`       → the project folder this server runs, its
 *   hooks and actions (super admins). LAZY like its siblings.
 * - `/studio/settings/export`        → Export everything: one file with the whole
 *   installation, downloaded once (super admins). LAZY like its siblings.
 * - `/studio/public-api` → API keys & tokens: endpoints, and the keys that may
 *   call them. LAZY like its siblings — see the note below.
 * - `/studio/apps` → hosted app surfaces: placement + domain attachment. LAZY
 * like its siblings.
 * - `/studio/remap/$connectionId`    → schema remap editor — OWNED BY THE
 *   REMAP AGENT. Contract: `./remap/RemapEditor.tsx` exports
 *   `RemapEditor({ connectionId }: { connectionId: string })`. Loaded
 *   lazily via `import.meta.glob` so this wave builds before that file
 *   lands (a friendly placeholder renders meanwhile).
 *
 * All Studio surfaces are wrapped in `StudioGuard` (role ≥ Admin), narrowed
 * with `requires` to the `system:` key a surface's own routes check wherever
 * the Admin role alone does not open it — so a typed URL lands on the
 * forbidden state instead of a page whose every request 403s.
 */
import { Suspense, lazy, use, useState, type ComponentType, type ReactNode } from 'react';
import { createRoute, useNavigate, type AnyRoute } from '@tanstack/react-router';
import { Alert, Spinner } from '@adminium/ui';

import { t } from '../i18n/t.js';
import { PageSurface } from '../shell/PageSurface.js';
import { StudioGuard } from './StudioGuard.js';
import { studioMessagesReady } from './studioMessages.js';
import { takeBridgeTicket } from './connect/bridgeTicket.js';

// --- the four Studio surfaces, LAZY -------------------------------------------
//
// Same reasoning as `TranslationsPageLazy` in app/router.tsx: these are
// admin-only screens a handful of super-admins open occasionally, and static
// imports put every one of them — the multi-step connect wizard, the
// connections hub, the settings hub and the AI panel — in the synchronously
// loaded entry set for every user on every route. That is what pushed the build
// past `check-entry-budget`'s ratchet, and the gate prints the remedy: lazy-load
// the addition rather than raise the baseline (the v1.0 target is 350 KiB gz).
//
// `takeBridgeTicket` stays static: it is a tiny module read in a state
// initialiser before the wizard renders, so deferring it would race the ticket.
//
// Their STRINGS are deferred too, since: the `studio` message namespace
// is fetched by `StudioBody` below rather than bundled, which took the last
// ~15 KiB gz of admin-console text out of everybody else's first load. That is
// the half no amount of lazy-loading a component could reach — every en-US key
// used to land in the entry chunk no matter which chunk read it.

const ConnectWizardLazy = lazy(async () => {
  const mod = await import('./connect/ConnectWizard.js');
  return { default: mod.ConnectWizard };
});

const DocumentProfilesPageLazy = lazy(async () => {
  const mod = await import('./documents/DocumentProfilesPage.js');
  return { default: mod.DocumentProfilesPage };
});

const ConnectionsHubLazy = lazy(async () => {
  const mod = await import('./hub/ConnectionsHub.js');
  return { default: mod.ConnectionsHub };
});

const StudioSettingsPageLazy = lazy(async () => {
  const mod = await import('./settings/StudioSettingsPage.js');
  return { default: mod.StudioSettingsPage };
});

const TemplatesPageLazy = lazy(async () => {
  // The cards' Remix is the Designer's own, in its words: they come with the page.
  const [mod, words] = await Promise.all([import('./templates/TemplatesPage.js'), import('../designer/designerMessages.js')]);
  await words.designerMessagesReady();
  return { default: mod.TemplatesPage };
});
const AddOnsPageLazy = lazy(async () => {
  const mod = await import('./add-ons/AddOnsPage.js');
  return { default: mod.AddOnsPage };
});

// The endpoints-and-keys page replaces the scope editor at the same address.
const PublicApiPageLazy = lazy(async () => {
  const mod = await import('./api-keys/ApiKeysPage.js');
  return { default: mod.ApiKeysPage };
});

const AppSettingsPageLazy = lazy(async () => {
  const mod = await import('./apps/AppSettingsPage.js');
  return { default: mod.AppSettingsPage };
});

const HostedAppsPageLazy = lazy(async () => {
  const mod = await import('./apps/HostedAppsPage.js');
  return { default: mod.HostedAppsPage };
});

const OptionListsPageLazy = lazy(async () => {
  const mod = await import('./lists/OptionListsPage.js');
  return { default: mod.OptionListsPage };
});

const PaymentsPageLazy = lazy(async () => {
  const mod = await import('./payments/PaymentsPage.js');
  return { default: mod.PaymentsPage };
});

const ShippingPageLazy = lazy(async () => {
  const mod = await import('./shipping/ShippingPage.js');
  return { default: mod.ShippingPage };
});

// Studio › Translations: the matrix, a package's page and the word editor, one chunk.
const TranslationsPlaceLazy = lazy(async () => {
  const mod = await import('./translations/TranslationsPlace.js');
  return { default: mod.TranslationsPlace };
});

const LegalTextsPageLazy = lazy(async () => {
  const mod = await import('./legal/LegalTextsPage.js');
  return { default: mod.LegalTextsPage };
});

const PointsPageLazy = lazy(async () => {
  const mod = await import('./points/PointsPage.js');
  return { default: mod.PointsPage };
});

const StoragePageLazy = lazy(async () => {
  const mod = await import('./storage/StoragePage.js');
  return { default: mod.StoragePage };
});

const ProjectSettingsPageLazy = lazy(async () => {
  const mod = await import('./project/ProjectSettingsPage.js');
  return { default: mod.ProjectSettingsPage };
});

const ExportEverythingPageLazy = lazy(async () => {
  const mod = await import('./export/ExportEverythingPage.js');
  return { default: mod.ExportEverythingPage };
});

const StudioAiPageLazy = lazy(async () => {
  const mod = await import('./ai/StudioAiPage.js');
  return { default: mod.StudioAiPage };
});

const StudioPagesPageLazy = lazy(async () => {
  const mod = await import('./pages/StudioPagesPage.js');
  return { default: mod.StudioPagesPage };
});

const NewPageScreenLazy = lazy(async () => {
  const mod = await import('./pages/NewPageScreen.js');
  return { default: mod.NewPageScreen };
});

const EditPageScreenLazy = lazy(async () => {
  const mod = await import('./pages/EditPageScreen.js');
  return { default: mod.EditPageScreen };
});

// --- remap contract (file owned by the remap agent, may land later) ----------

interface RemapEditorModule {
  RemapEditor: ComponentType<{ connectionId: string }>;
}

const remapModules = import.meta.glob('./remap/RemapEditor.tsx');

// --- review contract (screen owned by T14, may land later) -------------------
// The LLM-run review-diff screen is delivered separately. We register
// its route here — the single registration point, mirroring the remap contract —
// so the run-history rows on Settings → AI can navigate to it. It is loaded
// lazily from `./llm-runs/ReviewScreen.tsx` exporting
// `ReviewScreen({ runId }: { runId: string })`; a friendly placeholder renders
// until that file lands.

interface ReviewScreenModule {
  ReviewScreen: ComponentType<{ runId: string }>;
}

const reviewModules = import.meta.glob('./llm-runs/ReviewScreen.tsx');

function RemapUnavailable() {
  return (
    <PageSurface width="narrow">
      <Alert
        tone="info"
        title={t('studio:remap.unavailableTitle', 'Schema remap editor not available')}
        body={t(
          'studio:remap.unavailableBody',
          'This build does not include the remap editor yet. Re-run generation after it lands to remap labels, types and relations.',
        )}
      />
    </PageSurface>
  );
}

const RemapEditorLazy = lazy(async (): Promise<{ default: ComponentType<{ connectionId: string }> }> => {
  const loader = remapModules['./remap/RemapEditor.tsx'];
  if (loader === undefined) return { default: RemapUnavailable };
  const mod = (await loader()) as RemapEditorModule;
  return { default: mod.RemapEditor };
});

function ReviewUnavailable() {
  return (
    <PageSurface width="narrow">
      <Alert
        tone="info"
        title={t('studio:review.unavailableTitle', 'Review screen not available')}
        body={t(
          'studio:review.unavailableBody',
          'This build does not include the enrichment review screen yet. It lands with the diff-and-apply flow.',
        )}
      />
    </PageSurface>
  );
}

const ReviewScreenLazy = lazy(async (): Promise<{ default: ComponentType<{ runId: string }> }> => {
  const loader = reviewModules['./llm-runs/ReviewScreen.tsx'];
  if (loader === undefined) return { default: ReviewUnavailable };
  const mod = (await loader()) as ReviewScreenModule;
  return { default: mod.ReviewScreen };
});

function CenteredSpinner() {
  return (
    <div className="flex items-center justify-center p-10">
      <Spinner size="md" />
    </div>
  );
}

/**
 * The lazy body of a Studio route, and the one place the `studio` message
 * namespace is loaded (./studioMessages.ts).
 *
 * Both waits share the SAME spinner on purpose: fetching the screen and
 * fetching its words are one thing to a person looking at the page, and
 * giving them separate fallbacks would flash a spinner, a page of English
 * fallbacks, then the real text. `StudioGuard` stays outside it, so a viewer
 * who cannot open the Studio at all gets `forbidden` without downloading the
 * console's strings to be told so.
 */
function StudioBody({ children }: { children: ReactNode }) {
  return (
    <Suspense fallback={<CenteredSpinner />}>
      <StudioMessages>{children}</StudioMessages>
    </Suspense>
  );
}

function StudioMessages({ children }: { children: ReactNode }) {
  use(studioMessagesReady());
  return <>{children}</>;
}

// --- route components ---------------------------------------------------------

function ConnectRouteComponent() {
  const navigate = useNavigate();
  // Read (and strip from history) once, in a state initialiser rather than an
  // effect: an effect would run after the first paint, so a fast re-render or a
  // StrictMode double-invoke could read a ticket the wizard had already spent.
  const [bridgeTicket] = useState(takeBridgeTicket);
  return (
    <StudioGuard requires="connections.manage">
      <StudioBody>
        <ConnectWizardLazy
          bridgeTicket={bridgeTicket}
          onOpenApp={() => void navigate({ to: '/' })}
          onCreatePage={() => void navigate({ to: '/studio/pages/new' })}
          onOpenReview={(runId) => void navigate({ to: '/studio/llm-runs/$runId/review', params: { runId } })}
        />
      </StudioBody>
    </StudioGuard>
  );
}

function HubRouteComponent() {
  const navigate = useNavigate();
  return (
    <StudioGuard requires="connections.manage">
      <StudioBody>
        <ConnectionsHubLazy
          onConnectNew={() => void navigate({ to: '/studio/connect' })}
          onOpenRemap={(connectionId) =>
            void navigate({ to: '/studio/remap/$connectionId', params: { connectionId } })
          }
          onOpenHostedApps={() => void navigate({ to: '/studio/apps' })}
          onSaveAsApp={(connectionId) => void navigate({ to: '/studio/apps', search: { save: connectionId } as never })}
        />
      </StudioBody>
    </StudioGuard>
  );
}

function PagesRouteComponent() {
  return (
    <StudioGuard requires="pages.manage">
      <StudioBody>
        <StudioPagesPageLazy />
      </StudioBody>
    </StudioGuard>
  );
}

function NewPageRouteComponent() {
  return (
    <StudioGuard requires="pages.manage">
      <StudioBody>
        <NewPageScreenLazy />
      </StudioBody>
    </StudioGuard>
  );
}

function ListsRouteComponent() {
  return (
    <StudioGuard>
      <StudioBody>
        <OptionListsPageLazy />
      </StudioBody>
    </StudioGuard>
  );
}

function SettingsRouteComponent() {
  const navigate = useNavigate();
  // A marketer's role holds `settings.manage` without being an Admin: their senders are set up here.
  return (
    <StudioGuard alsoFor="settings.manage">
      <StudioBody>
        <StudioSettingsPageLazy
          onOpenGlobalDefaults={() => void navigate({ to: '/settings/defaults' })}
          onOpenTranslations={() => void navigate({ to: '/studio/translations' })}
          onOpenAiSettings={() => void navigate({ to: '/studio/settings/ai' })}
          onOpenPages={() => void navigate({ to: '/studio/pages' })}
          onOpenStorage={() => void navigate({ to: '/studio/storage' })}
          onOpenPayments={() => void navigate({ to: '/studio/payments' })}
          onOpenShipping={() => void navigate({ to: '/studio/shipping' })}
          onOpenTexts={() => void navigate({ to: '/studio/texts' })}
          onOpenLists={() => void navigate({ to: '/studio/lists' })}
          onOpenAddOns={() => void navigate({ to: '/studio/add-ons' })}
          onOpenTemplates={() => void navigate({ to: '/studio/templates' })}
          onOpenDocuments={() => void navigate({ to: '/studio/documents' })}
          onOpenPublicApi={() => void navigate({ to: '/studio/public-api' })}
          onOpenProject={() => void navigate({ to: '/studio/settings/project' })}
          onOpenExport={() => void navigate({ to: '/studio/settings/export' })}
          onOpenPrivacy={() => void navigate({ to: '/studio/privacy' })}
          onOpenRecords={() => void navigate({ to: '/studio/privacy/records' })}
          onOpenLegal={() => void navigate({ to: '/studio/legal' })}
          onOpenPoints={() => void navigate({ to: '/studio/points' })}
        />
      </StudioBody>
    </StudioGuard>
  );
}

/**
 * Settings → Maps: its routes check `settings.manage`. The page comes with the
 * settings hub's chunk (`maps` picks it there): a lazy ref of its own would be
 * one more thing in everybody's first load, for a page a few people open.
 */
/** The do-not-email list (from the e-mail templates' ⋯ menu): it rides the settings hub's chunk, as Maps does. */
function DoNotEmailRouteComponent() {
  return (
    <StudioGuard requires="settings.manage">
      <StudioBody>
        <StudioSettingsPageLazy doNotEmail />
      </StudioBody>
    </StudioGuard>
  );
}

/**
 * Privacy & public pages: `privacy.manage` (the Super Admin's), or `privacy.people` alone — a person's data, as a shop's
 * owner holds it through their app's role — which opens the page on that tab only. It rides the settings hub's chunk, as
 * Maps does.
 */
function PrivacyRouteComponent() {
  return (
    <StudioGuard requires={['privacy.manage', 'privacy.people']}>
      <StudioBody>
        <StudioSettingsPageLazy privacy />
      </StudioBody>
    </StudioGuard>
  );
}

/** Record keeping: its own chunk, open to `privacy.records` or `privacy.manage`. */
const RecordKeepingPageLazy = lazy(async () => {
  const mod = await import('./privacy/records/RecordKeepingPage.js');
  return { default: mod.RecordKeepingPage };
});

function RecordKeepingRouteComponent() {
  return (
    <StudioGuard requires={['privacy.records', 'privacy.manage']}>
      <StudioBody>
        <RecordKeepingPageLazy />
      </StudioBody>
    </StudioGuard>
  );
}

function MapsSettingsRouteComponent() {
  return (
    <StudioGuard requires="settings.manage">
      <StudioBody>
        <StudioSettingsPageLazy maps />
      </StudioBody>
    </StudioGuard>
  );
}

function ErrorReportsRouteComponent() {
  return (
    <StudioGuard requires="settings.manage">
      <StudioBody>
        <StudioSettingsPageLazy errorReports />
      </StudioBody>
    </StudioGuard>
  );
}

function MediaSettingsRouteComponent() {
  return (
    <StudioGuard requires="settings.manage">
      <StudioBody>
        <StudioSettingsPageLazy media />
      </StudioBody>
    </StudioGuard>
  );
}

function MailboxesRouteComponent() {
  return (
    <StudioBody>
      <StudioSettingsPageLazy mailboxes />
    </StudioBody>
  );
}

function ProjectSettingsRouteComponent() {
  const navigate = useNavigate();
  return (
    <StudioGuard>
      <StudioBody>
        <ProjectSettingsPageLazy onOpenPages={() => void navigate({ to: '/studio/pages' })} />
      </StudioBody>
    </StudioGuard>
  );
}

function ExportEverythingRouteComponent() {
  return (
    <StudioGuard>
      <StudioBody>
        <ExportEverythingPageLazy />
      </StudioBody>
    </StudioGuard>
  );
}

function AddOnsRouteComponent() {
  return (
    <StudioGuard requires="manifests.manage">
      <StudioBody>
        <AddOnsPageLazy />
      </StudioBody>
    </StudioGuard>
  );
}

function TemplatesRouteComponent() {
  // Who manages add-ons decides what this server lists from adminium.dev; the list's routes check the same key.
  return (
    <StudioGuard requires="manifests.manage">
      <StudioBody>
        <TemplatesPageLazy />
      </StudioBody>
    </StudioGuard>
  );
}

function DocumentsRouteComponent() {
  return (
    <StudioGuard requires="manifests.manage">
      <StudioBody>
        <DocumentProfilesPageLazy />
      </StudioBody>
    </StudioGuard>
  );
}

function PublicApiRouteComponent() {
  return (
    <StudioGuard requires="api-keys.manage">
      <StudioBody>
        <PublicApiPageLazy />
      </StudioBody>
    </StudioGuard>
  );
}

/** `?upload=1` opens the install's upload step (an own app's "Upload a newer version"); `?save=<connection>` opens Save as app. */
function hostedAppsSearch(search: Record<string, unknown>): { upload?: boolean; save?: string } {
  const upload = search['upload'] === true || search['upload'] === '1' || search['upload'] === 'true';
  const save = typeof search['save'] === 'string' ? search['save'] : undefined;
  return { ...(upload ? { upload: true } : {}), ...(save === undefined ? {} : { save }) };
}

function HostedAppsRouteComponent() {
  return (
    // The permission the app routes themselves check: it was
    // `settings.manage`, which the server never asked for, so a role granted
    // app management could not open the page and one with settings could open
    // a page whose every call answered 403.
    <StudioGuard requires="manifests.manage">
      <StudioBody>
        <HostedAppsPageLazy />
      </StudioBody>
    </StudioGuard>
  );
}

function PaymentsRouteComponent() {
  const navigate = useNavigate();
  return (
    // Either payments key opens it: `payments.view` reads, `payments.manage` changes.
    <StudioGuard requires={['payments.manage', 'payments.view']}>
      <StudioBody>
        <PaymentsPageLazy onOpenSettings={() => void navigate({ to: '/studio/settings' })} />
      </StudioBody>
    </StudioGuard>
  );
}

/**
 * Texts: no `StudioGuard`, because the page gates on `sms.manage` (and a desk's
 * `privacy.people`) itself and tells anyone else who to ask. It rides the
 * settings hub's chunk, as Privacy does, so it adds no lazy ref to the entry.
 */
function TextsRouteComponent() {
  return (
    <StudioBody>
      <StudioSettingsPageLazy texts />
    </StudioBody>
  );
}

function ShippingRouteComponent() {
  // No `StudioGuard`: the page gates on `shipping.manage` itself, and tells anyone else who to ask.
  return (
    <StudioBody>
      <ShippingPageLazy />
    </StudioBody>
  );
}

/**
 * Legal texts: no `StudioGuard`. The page lists only what the server says this
 * person may write (this server's set under `privacy.manage`, an install under
 * its app role's `legal:<app>:edit`), so a shop owner's role opens it on their
 * own install, and anyone else reads that there is nothing to write.
 */
function LegalTextsRouteComponent() {
  return (
    <StudioBody>
      <LegalTextsPageLazy />
    </StudioBody>
  );
}

/** Points to check: no `StudioGuard` either; its list holds only the installs this person may mark. */
function PointsRouteComponent() {
  return (
    <StudioBody>
      <PointsPageLazy />
    </StudioBody>
  );
}

/**
 * Translations: no `StudioGuard`. The place refuses whoever lacks
 * `translations.manage` itself, naming the grant, and a translator holding only
 * that grant opens it without the Admin role.
 */
function TranslationsRouteComponent() {
  // The place draws its own refusal, naming the grant; it is what the guard shows to someone without it.
  const place = (
    <StudioBody>
      <TranslationsPlaceLazy />
    </StudioBody>
  );
  return (
    <StudioGuard requires="translations.manage" refused={place}>
      {place}
    </StudioGuard>
  );
}

function StorageRouteComponent() {
  return (
    <StudioGuard requires="storage.manage">
      <StudioBody>
        <StoragePageLazy />
      </StudioBody>
    </StudioGuard>
  );
}

function AiSettingsRouteComponent() {
  const navigate = useNavigate();
  return (
    <StudioGuard requires="llm.run">
      <StudioBody>
        <StudioAiPageLazy
          onOpenReview={(runId) =>
            void navigate({ to: '/studio/llm-runs/$runId/review', params: { runId } })
          }
        />
      </StudioBody>
    </StudioGuard>
  );
}

// --- factory -------------------------------------------------------------------

/**
 * Builds the Studio child routes for the given authed layout route.
 * Kept here so app/router.tsx only wires, never defines, Studio surfaces.
 */
export function studioRoutes(parent: AnyRoute): AnyRoute[] {
  const studioIndexRoute = createRoute({
    getParentRoute: () => parent,
    path: '/studio',
    component: HubRouteComponent,
  });

  const connectRoute = createRoute({
    getParentRoute: () => parent,
    path: '/studio/connect',
    component: ConnectRouteComponent,
  });

  const pagesRoute = createRoute({
    getParentRoute: () => parent,
    path: '/studio/pages',
    component: PagesRouteComponent,
  });

  // `/new` is registered BEFORE the `$pageId` param route so the literal wins.
  // Registered after, `new` would be matched as a page id and the create screen
  // would render "that page no longer exists".
  const newPageRoute = createRoute({
    getParentRoute: () => parent,
    path: '/studio/pages/new',
    component: NewPageRouteComponent,
  });

  const editPageRoute = createRoute({
    getParentRoute: () => parent,
    path: '/studio/pages/$pageId',
    component: EditPageRouteComponent,
  });

  function EditPageRouteComponent() {
    const { pageId } = editPageRoute.useParams();
    return (
      <StudioGuard requires="pages.manage">
        <StudioBody>
          <EditPageScreenLazy pageId={pageId} />
        </StudioBody>
      </StudioGuard>
    );
  }

  /*
   * `/studio/documents` — document MAPPINGS, not authoring. Lazy like every
   * Studio surface: an admin-only screen a handful of people open
   * occasionally has no business in everybody's entry chunk.
   */
  const documentsRoute = createRoute({
    getParentRoute: () => parent,
    path: '/studio/documents',
    component: DocumentsRouteComponent,
  });

  const settingsRoute = createRoute({
    getParentRoute: () => parent,
    path: '/studio/settings',
    component: SettingsRouteComponent,
  });

  const aiSettingsRoute = createRoute({
    getParentRoute: () => parent,
    path: '/studio/settings/ai',
    component: AiSettingsRouteComponent,
  });

  const doNotEmailRoute = createRoute({
    getParentRoute: () => parent,
    path: '/email-templates/do-not-email',
    component: DoNotEmailRouteComponent,
  });

  const privacyRoute = createRoute({
    getParentRoute: () => parent,
    path: '/studio/privacy',
    component: PrivacyRouteComponent,
  });

  const recordKeepingRoute = createRoute({
    getParentRoute: () => parent,
    path: '/studio/privacy/records',
    component: RecordKeepingRouteComponent,
  });

  const mapsSettingsRoute = createRoute({
    getParentRoute: () => parent,
    path: '/settings/maps',
    component: MapsSettingsRouteComponent,
  });

  const mediaSettingsRoute = createRoute({
    getParentRoute: () => parent,
    path: '/settings/media',
    component: MediaSettingsRouteComponent,
  });

  const errorReportsRoute = createRoute({
    getParentRoute: () => parent,
    path: '/settings/error-reports',
    component: ErrorReportsRouteComponent,
  });

  /*
   * `/settings/mailboxes` and one mailbox at `/settings/mailboxes/$id`. No
   * `StudioGuard`: the page gates on `settings.manage` itself and says who may.
   * It rides the settings hub's chunk, which reads the id, so it adds no lazy ref to the entry.
   */
  const mailboxesRoute = createRoute({
    getParentRoute: () => parent,
    path: '/settings/mailboxes',
    component: MailboxesRouteComponent,
  });

  const mailboxRoute = createRoute({
    getParentRoute: () => parent,
    path: '/settings/mailboxes/$id',
    component: MailboxesRouteComponent,
  });

  const projectSettingsRoute = createRoute({
    getParentRoute: () => parent,
    path: '/studio/settings/project',
    component: ProjectSettingsRouteComponent,
  });

  const exportEverythingRoute = createRoute({
    getParentRoute: () => parent,
    path: '/studio/settings/export',
    component: ExportEverythingRouteComponent,
  });

  const reviewRoute = createRoute({
    getParentRoute: () => parent,
    path: '/studio/llm-runs/$runId/review',
    component: ReviewRouteComponent,
  });

  function ReviewRouteComponent() {
    const { runId } = reviewRoute.useParams();
    return (
      <StudioGuard requires="llm.run">
        <StudioBody>
          <ReviewScreenLazy runId={runId} />
        </StudioBody>
      </StudioGuard>
    );
  }

  const remapRoute = createRoute({
    getParentRoute: () => parent,
    path: '/studio/remap/$connectionId',
    component: RemapRouteComponent,
  });

  function RemapRouteComponent() {
    const { connectionId } = remapRoute.useParams();
    return (
      <StudioGuard>
        <StudioBody>
          <RemapEditorLazy connectionId={connectionId} />
        </StudioBody>
      </StudioGuard>
    );
  }

  const publicApiRoute = createRoute({
    getParentRoute: () => parent,
    path: '/studio/public-api',
    component: PublicApiRouteComponent,
  });

  const hostedAppsRoute = createRoute({
    getParentRoute: () => parent,
    path: '/studio/apps',
    validateSearch: hostedAppsSearch,
    component: HostedAppsRouteComponent,
  });

  /*
   * `/studio/apps/$key` — one installed app's own page. Same guard as the
   * list: the app routes it calls check the same permission.
   */
  const appSettingsRoute = createRoute({
    getParentRoute: () => parent,
    path: '/studio/apps/$key',
    component: AppSettingsRouteComponent,
  });

  function AppSettingsRouteComponent() {
    const { key } = appSettingsRoute.useParams();
    return (
      <StudioGuard requires="manifests.manage">
        <StudioBody>
          <AppSettingsPageLazy appKey={key} />
        </StudioBody>
      </StudioGuard>
    );
  }

  const listsRoute = createRoute({
    getParentRoute: () => parent,
    path: '/studio/lists',
    component: ListsRouteComponent,
  });

  const storageRoute = createRoute({
    getParentRoute: () => parent,
    path: '/studio/storage',
    component: StorageRouteComponent,
  });

  const paymentsRoute = createRoute({
    getParentRoute: () => parent,
    path: '/studio/payments',
    component: PaymentsRouteComponent,
  });

  const shippingRoute = createRoute({
    getParentRoute: () => parent,
    path: '/studio/shipping',
    component: ShippingRouteComponent,
  });

  const legalRoute = createRoute({
    getParentRoute: () => parent,
    path: '/studio/legal',
    component: LegalTextsRouteComponent,
  });

  const pointsRoute = createRoute({
    getParentRoute: () => parent,
    path: '/studio/points',
    component: PointsRouteComponent,
  });

  const translationsRoute = createRoute({
    getParentRoute: () => parent,
    path: '/studio/translations',
    component: TranslationsRouteComponent,
  });

  const translationsPackageRoute = createRoute({
    getParentRoute: () => parent,
    path: '/studio/translations/$scope',
    component: TranslationsRouteComponent,
  });

  const translationsEditorRoute = createRoute({
    getParentRoute: () => parent,
    path: '/studio/translations/$scope/$tag',
    component: TranslationsRouteComponent,
  });

  const translationsExportRoute = createRoute({
    getParentRoute: () => parent,
    path: '/studio/translations/$scope/$tag/export',
    component: TranslationsRouteComponent,
  });

  const textsRoute = createRoute({
    getParentRoute: () => parent,
    path: '/studio/texts',
    component: TextsRouteComponent,
  });

  const addOnsRoute = createRoute({
    getParentRoute: () => parent,
    path: '/studio/add-ons',
    component: AddOnsRouteComponent,
  });

  const templatesRoute = createRoute({
    getParentRoute: () => parent,
    path: '/studio/templates',
    component: TemplatesRouteComponent,
  });

  return [
    studioIndexRoute,
    connectRoute,
    pagesRoute,
    newPageRoute,
    editPageRoute,
    documentsRoute,
    settingsRoute,
    aiSettingsRoute,
    projectSettingsRoute,
    exportEverythingRoute,
    mapsSettingsRoute,
    mediaSettingsRoute,
    errorReportsRoute,
    mailboxesRoute,
    mailboxRoute,
    doNotEmailRoute,
    privacyRoute,
    recordKeepingRoute,
    legalRoute,
    pointsRoute,
    translationsRoute,
    translationsPackageRoute,
    translationsEditorRoute,
    translationsExportRoute,
    publicApiRoute,
    hostedAppsRoute,
    appSettingsRoute,
    listsRoute,
    storageRoute,
    paymentsRoute,
    shippingRoute,
    textsRoute,
    addOnsRoute,
    templatesRoute,
    reviewRoute,
    remapRoute,
  ];
}

/** Test seam: does the remap module exist in this build? */
export function remapEditorBundled(): boolean {
  return remapModules['./remap/RemapEditor.tsx'] !== undefined;
}
