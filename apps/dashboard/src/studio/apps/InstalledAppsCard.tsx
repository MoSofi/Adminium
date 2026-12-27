// SPDX-License-Identifier: MIT
/**
 * The installed-apps list, ported from `Marketplace.dc.html`'s manage
 * screen.
 *
 * The comp's row: app tile, name, version pill, "category · installed <when>",
 * an open link, and Uninstall.
 *
 * The CATEGORY comes from the app catalogue reply this card already reads for
 * its update pills — it is the installed package's own manifest, so a bundled
 * or uploaded app has one too, not only a listed one.
 *
 * ─── Updates (b G8-D6/D7) ───────────────────────────────────────────────────
 *
 * The comp's update elements now have a source: the header's "N updates
 * available" pill, the row's "Update to vX" pill beside the version, and the
 * Update button before Uninstall. All three read `updateTo` from the app catalog
 * reply, which counts a newer version already on disk AND one the online
 * catalog offers; the page downloads first when it has to.
 *
 *  **D11 — no "View in marketplace" link.** Only apps listed on adminium.dev
 *  have a page there. A bundled or uploaded app of the operator's own would
 *  get a link to nothing, and the page cannot tell the two apart from the list.
 *
 *  **D12 — a newer release this server cannot take is named, not offered.** The
 *  comp has no such state. Silently offering nothing would leave an operator
 *  who read about v2 wondering why; the sub-line says which Adminium it needs.
 *
 * A STAGED row is not in the comp, and it is here because the server can
 * produce one: an upload interrupted between staging and install leaves bytes
 * on disk that no row accounts for. Without a line for it the operator has an
 * invisible, undeletable package and their next upload of that key silently
 * replaces it.
 */
import { useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import {
  Alert,
  Badge,
  Button,
  Card,
  CardBody,
  CardHeader,
  EmptyState,
  IconTile,
  MonoText,
} from '@adminium/ui';
import { ArrowUp, ArrowUpCircle, CircleAlert, Download, Globe, HardDrive, Info, RotateCw, Trash2, TriangleAlert, Wand2 } from 'lucide-react';
import { getFormatters } from '@adminium/i18n';

import { OFF_LOOK, OperatorOffTip, useOwnCodeOff } from '../../app/ownCode.js';
import { bootstrapQuery, holdsSystemAction } from '../../app/bootstrap.js';
import { DEFAULT_BRANDING, brandingQuery } from '../../app/branding.js';
import { useCommonWords } from '../../i18n/commonWords.js';
import { getI18nInstance, t } from '../../i18n/t.js';
import { DocsLink } from '../../kb/DocsLink.js';
import { docsUrl } from '../../kb/docsLinks.js';
import { useCurrentWorkspace } from '../../workspaces/current.js';
import { AppIcon, OnDatabase, WorkspaceChips, workspacesOf } from './appPageParts.js';
import { LegalNeedsCard } from '../legal/LegalNeeds.js';
import { PointsLine } from '../points/PointsLine.js';
import { openPointsQuery } from '../points/pointsApi.js';
import { legalNeedsQuery } from '../legal/legalApi.js';
import { DownloadAppDialog } from '../../apps/DownloadAppDialog.js';
import { InstallScope, addressOf } from './installScope.js';
import { stoppedWords } from './UpdateReviewDialog.js';
import {
  LOCAL_PUBLISHER_ID,
  APP_CATALOG_QUERY_KEY,
  APPS_QUERY_KEY,
  answerAppRemoval,
  appCatalogQuery,
  discardStagedApp,
  installedAppsQuery,
  type CatalogApp,
  type InstalledApp,
} from './appsApi.js';
import { RenameTablesDialog } from './RenameTablesDialog.js';
import { UninstallAppDialog } from './UninstallAppDialog.js';

/** "From the folder `apps/<key>`": the folder in mono, wherever the language puts it. */
function FromFolder({ appKey }: { appKey: string }) {
  const MARK = '\u0001';
  const [before = '', after = ''] = t('studio:hostedApps.installed.fromFolder', 'From the folder {folder}', { folder: MARK }).split(MARK);
  return (
    <>
      {before}
      <MonoText>{`apps/${appKey}`}</MonoText>
      {after}
    </>
  );
}

/** "1 Nov 2026", in the reader's language. */
function madeOn(savedAt: string): string {
  return getFormatters(getI18nInstance()?.language ?? 'en-US').date(savedAt, 'medium');
}

export interface InstalledAppsCardProps {
  onInstall: () => void;
  /**
   * Update this app to `row.updateTo`. The page downloads it first when it is
   * not on disk, shows the tables a new version would create, then updates.
   */
  onUpdate: (app: InstalledApp, row: CatalogApp) => void;
  /** Every copy of an app to `row.updateTo`: one version per app on a server. Absent: each row updates its own copy. */
  onUpdateEvery?: (copies: InstalledApp[], row: CatalogApp) => void;
  /** Finish this copy's update that stopped part way (`app.unfinishedUpdate`): the update dialog, then the same update again. */
  onFinishUpdate?: ((app: InstalledApp) => void) | undefined;
  /** A download or update is in flight. */
  busy?: boolean;
  /** A secondary action before "Install an app" in the header ("Save as app"). */
  beforeInstall?: ReactNode;
}

/** The copies of one key next to each other, keeping the server's order of first appearance. */
export function groupCopies(apps: readonly InstalledApp[]): InstalledApp[] {
  const order: string[] = [];
  const byKey = new Map<string, InstalledApp[]>();
  for (const app of apps) {
    if (!byKey.has(app.key)) order.push(app.key);
    byKey.set(app.key, [...(byKey.get(app.key) ?? []), app]);
  }
  return order.flatMap((key) => byKey.get(key) ?? []);
}

/** The row's identity: its install, or its key on a server that names none. */
const rowId = (app: InstalledApp): string => app.installId ?? app.key;

export function InstalledAppsCard({ onInstall, onUpdate, onUpdateEvery, onFinishUpdate, busy = false, beforeInstall }: InstalledAppsCardProps) {
  const uploadsOff = useOwnCodeOff('packageUploads');
  useCommonWords();
  const queryClient = useQueryClient();
  const { data } = useSuspenseQuery(installedAppsQuery());
  // The workspaces for the chips: none until the bootstrap is in (it always is under the shell).
  const bootstrap = useQuery(bootstrapQuery()).data;
  const workspaces = workspacesOf(bootstrap);
  // What each install still needs of its legal texts: a line per empty needed kind on its row (never a pause).
  const legalNeeds = useQuery({ ...legalNeedsQuery(), enabled: bootstrap !== undefined && holdsSystemAction(bootstrap, 'privacy.manage') });
  // What a lawyer or a tax adviser has not looked at yet: a plain line, for whoever may mark it.
  const openPoints = useQuery({ ...openPointsQuery(), enabled: bootstrap !== undefined }).data;
  const serverName = (useQuery(brandingQuery()).data ?? DEFAULT_BRANDING).appName;
  const everyApp = groupCopies(data.apps);
  // One at a time: the tab's workspace's apps, and those of no database. An update still moves every copy.
  const { currentWorkspaceId, view, workspaces: groups } = useCurrentWorkspace();
  const held = view === 'one' && currentWorkspaceId !== null ? groups.find((group) => group.id === currentWorkspaceId)?.connectionIds : undefined;
  const apps = held === undefined ? everyApp : everyApp.filter((app) => app.connectionId === null || held.includes(app.connectionId));
  // "on fernhill" says something once apps sit on more than one database, or databases sit in workspaces.
  const databasesShown = workspaces.length > 0 || new Set(data.apps.map((app) => app.connectionId).filter((id) => id !== null)).size > 1;
  const [downloading, setDownloading] = useState<InstalledApp | null>(null);
  // The same reply the shelf reads, so the two cannot disagree about an update.
  const { data: catalog } = useSuspenseQuery(appCatalogQuery());
  const rowByKey = new Map(
    catalog.apps.filter((row) => row.installed).map((row) => [row.key, row] as const),
  );
  // One update per key: every copy moves together.
  const updateCount = new Set(data.apps.filter((app) => rowByKey.get(app.key)?.updateTo != null).map((app) => app.key)).size;
  const [confirming, setConfirming] = useState<string | null>(null);
  const [renaming, setRenaming] = useState<string | null>(null);
  const [renamed, setRenamed] = useState<string | null>(null);
  const renamingApp = data.apps.find((app) => rowId(app) === renaming);
  const confirmingApp = data.apps.find((app) => rowId(app) === confirming);

  // A removal's "yes" destroys data, so it takes a second click on the same row.
  const [removing, setRemoving] = useState<string | null>(null);
  const answer = useMutation({
    mutationFn: (input: { key: string; accept: boolean }) => answerAppRemoval(input.key, input.accept),
    onSettled: async () => {
      setRemoving(null);
      await queryClient.invalidateQueries({ queryKey: APPS_QUERY_KEY });
    },
  });

  const discard = useMutation({
    mutationFn: (staged: { key: string; version: string }) =>
      discardStagedApp(staged.key, staged.version),
    onSuccess: async () => {
      // The shelf lists what is on disk too, and this package no longer is.
      await queryClient.invalidateQueries({ queryKey: APPS_QUERY_KEY });
      await queryClient.invalidateQueries({ queryKey: APP_CATALOG_QUERY_KEY });
    },
  });


  return (
    <Card>
      <CardHeader className="flex flex-wrap items-center gap-3">
        <span className="text-sm font-bold tracking-tight">
          {t('studio:hostedApps.installed.title', 'Installed apps')}
        </span>
        <MonoText className="text-xs text-fg-subtle">{apps.length}</MonoText>
        {updateCount === 0 ? null : (
          <Badge tone="warn" className="ms-auto">
            <ArrowUpCircle aria-hidden className="size-3.5" />
            {t(
              'studio:hostedApps.installed.updatesAvailable',
              '{count, plural, one {# update available} other {# updates available}}',
              { count: updateCount },
            )}
          </Badge>
        )}
        {beforeInstall === undefined ? null : <span className={updateCount === 0 ? 'ms-auto' : undefined}>{beforeInstall}</span>}
        {/* "Install an app" uploads one: kept, off and explained, while the operator keeps uploads off. */}
        <OperatorOffTip off={uploadsOff} why={t('studio:ownCode.appsOff', 'Uploads are turned off on this server by its operator. Install apps from the catalog.')}>
          <Button
            className={`${updateCount === 0 && beforeInstall === undefined ? 'ms-auto ' : ''}${OFF_LOOK}`}
            size="sm"
            aria-disabled={uploadsOff || undefined}
            onClick={uploadsOff ? undefined : onInstall}
          >
            {t('studio:hostedApps.installed.install', 'Install an app')}
          </Button>
        </OperatorOffTip>
      </CardHeader>

      <CardBody className="flex flex-col gap-3">
        {renamed === null ? null : (
          <Alert
            tone="pos"
            title={t('studio:hostedApps.installed.renamed', 'Tables renamed to {prefix}…', { prefix: renamed })}
          />
        )}
        {data.apps.length === 0 ? (
          <EmptyState
            title={t('studio:hostedApps.installed.emptyTitle', 'No apps installed yet')}
            body={t(
              'studio:hostedApps.installed.emptyBody',
              'Upload a built surface bundle to install one. Apps installed here are served immediately — no restart, unlike a directory you point at.',
            )}
          />
        ) : apps.length === 0 ? (
          <EmptyState title={t('studio:hostedApps.installed.emptyHere', 'No app is installed on this workspace’s databases')} />
        ) : (
          <ul className="flex flex-col gap-3">
            {apps.map((app, index) => {
              const row = rowByKey.get(app.key);
              const copies = everyApp.filter((other) => other.key === app.key);
              // The key's Update is drawn once, on its first copy.
              const firstOfKey = apps.findIndex((other) => other.key === app.key) === index;
              const own = app.publisher?.id === LOCAL_PUBLISHER_ID && app.folder === undefined;
              const name = app.name ?? row?.name ?? app.key;
              const updateTo = row?.updateTo ?? null;
              const blocked = row?.needsNewerAdminium ?? null;
              const cannotUpdate = row?.cannotUpdate ?? null;
              // The comp's sub-line leads with it; the manifest's own word, so
              // it is data rather than a key (the shelf card's badge is the same).
              const category = row?.categories[0] ?? null;
              return (
              <li key={rowId(app)} className="flex flex-wrap items-center gap-4" data-testid="installed-app-row">
                <IconTile>
                  <AppIcon icon={app.icon} className="size-5" />
                </IconTile>
                <div className="min-w-0 flex-[1_1_300px]">
                  <div className="flex flex-wrap items-center gap-2">
                    {/* A package that names itself only by its key shows the key once. */}
                    {name === app.key ? null : <span className="text-sm font-bold tracking-tight">{name}</span>}
                    {/* The install's own page: its switches, settings, data and danger zone. */}
                    <Link
                      to="/studio/apps/$key"
                      params={{ key: addressOf(app) }}
                      className="font-mono text-xs font-semibold text-accent underline-offset-2 hover:underline"
                    >
                      {app.key}
                    </Link>
                    {databasesShown && app.connectionName != null ? <OnDatabase name={app.connectionName} /> : null}
                    {app.site === true ? (
                      <Badge tone="accent" data-testid="app-site-chip">
                        <Globe aria-hidden className="size-3" />
                        {t('studio:apps.site.chip', 'Site')}
                      </Badge>
                    ) : null}
                    <Badge>
                      <MonoText>{app.version}</MonoText>
                    </Badge>
                    {own ? (
                      <Badge tone="accent">
                        <HardDrive aria-hidden className="size-3" />
                        {t('studio:apps.own.badge', 'Your own app')}
                      </Badge>
                    ) : app.publisher?.id === LOCAL_PUBLISHER_ID ? (
                      <Badge>{t('studio:hostedApps.installed.madeHere', 'Made on this install')}</Badge>
                    ) : null}
                    {app.folder === undefined ? null : app.folder.state === 'here' ? (
                      <Badge>
                        <FromFolder appKey={app.key} />
                      </Badge>
                    ) : (
                      <Badge tone="danger">{t('studio:hostedApps.installed.folderGone', 'Folder gone')}</Badge>
                    )}
                    {updateTo === null ? null : (
                      <Badge tone="warn">
                        <ArrowUp aria-hidden className="size-3" />
                        {t('studio:hostedApps.installed.updateTo', 'Update to v{version}', {
                          version: updateTo,
                        })}
                      </Badge>
                    )}
                    {/* The row used to read exactly like a healthy
                        install, because a lost app's only tell is an empty
                        `sides` — which also means "no frontends". */}
                    {app.folder?.notApplied === undefined ? null : (
                      <Badge tone="warn">{t('studio:hostedApps.installed.notApplied', 'Not applied')}</Badge>
                    )}
                    {app.missing && app.folder?.state !== 'gone' && (
                      <Badge tone="danger">
                        {t('studio:hostedApps.installed.missing', 'Missing')}
                      </Badge>
                    )}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-fg-subtle">
                    {own && app.madeAt !== undefined ? (
                      <span className="flex items-center gap-2">
                        {app.madeAt.label === null
                          ? t('studio:apps.own.madeOn', 'Made on {date}', { date: madeOn(app.madeAt.savedAt) })
                          : t('studio:apps.own.madeAtList', 'Made at {label} · {date}', { label: app.madeAt.label, date: madeOn(app.madeAt.savedAt) })}
                        <span aria-hidden>·</span>
                      </span>
                    ) : null}
                    {category === null || own ? null : (
                      <span className="flex items-center gap-2">
                        {category}
                        <span aria-hidden>·</span>
                      </span>
                    )}
                    {/* G2: the comp's sub-line carries this and the DTO always had it. */}
                    <span>
                      {t('studio:hostedApps.installed.installedAt', 'installed {when}', {
                        when: getFormatters(getI18nInstance()?.language ?? 'en-US').relative(
                          app.installedAt,
                        ),
                      })}
                    </span>
                    {app.sides.map((side) => (
                      // G3: the same dotted-underline mount link the Surfaces
                      // card on this page already renders.
                      <a
                        key={side.side}
                        className="underline decoration-dotted underline-offset-2"
                        href={`${side.prefix}/`}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <MonoText>{side.prefix}/</MonoText>
                      </a>
                    ))}
                    {blocked === null ? null : (
                      <span className="text-warn">
                        {t(
                          'studio:hostedApps.installed.needsNewer',
                          'v{version} needs Adminium {minimum} or later',
                          { version: blocked.version, minimum: blocked.minAdminiumVersion },
                        )}
                      </span>
                    )}
                    {cannotUpdate === null ? null : (
                      <span className="text-warn">
                        {t(
                          'studio:hostedApps.installed.cannotUpdate',
                          'v{version} cannot update this version in place. Uninstall it first, then install v{version}.',
                          { version: cannotUpdate.version },
                        )}
                      </span>
                    )}
                    {app.folder?.state === 'gone' ? (
                      <span className="text-danger">
                        {t(
                          'studio:hostedApps.installed.folderGoneBody',
                          'apps/{key}/ is no longer in this project. The app stays installed, with its tables and pages, until you uninstall it.',
                          { key: app.key },
                        )}
                      </span>
                    ) : null}
                    {app.folder?.notApplied === undefined ? null : (
                      <span className="text-warn">
                        {t(
                          'studio:hostedApps.installed.notAppliedBody',
                          'The latest change in apps/{key}/ was not applied, and the app runs as it was. {message}',
                          { key: app.key, message: app.folder.notApplied.message },
                        )}
                      </span>
                    )}
                    {app.missing && app.folder?.state !== 'gone' && (
                      <span className="text-danger">
                        {t(
                          'studio:hostedApps.installed.missingBody',
                          'Its files are not on this server, so it is not served. Install the same version again, or uninstall it.',
                        )}
                      </span>
                    )}
                  </div>
                  {databasesShown ? (
                    <div className="mt-1.5">
                      <WorkspaceChips workspaces={workspaces} connectionId={app.connectionId} />
                    </div>
                  ) : null}
                  {/* Several copies of one key: drawn once, beside the key's one Update. */}
                  {copies.length > 1 && firstOfKey ? (
                    <div className="mt-1.5">
                      <DocsLink href={docsUrl('self-hosting/apps-per-database#one-version-for-every-copy')}>
                        {t('studio:apps.copies.docsLink', 'How the copies of one app update')}
                      </DocsLink>
                    </div>
                  ) : null}
                  <LegalNeedsCard needs={app.installId === undefined ? null : legalNeeds.data?.find((one) => one.scope === app.installId)} />
                  <PointsLine points={openPoints?.find((one) => one.installId === app.installId)} />
                  {app.screensFirstOnly === true ? (
                    <div role="note" className="mt-2 flex items-start gap-[11px] rounded-[10px] border border-info/25 bg-info-soft px-[15px] py-[13px] text-[12.5px] leading-[1.5] text-fg">
                      <Info aria-hidden className="mt-px size-[17px] shrink-0 text-info" />
                      {t('studio:apps.copies.screensFirstOnly', 'This app’s screens open for its first install only. Its pages, tables and rules work here.')}
                    </div>
                  ) : null}
                  {/* What the folder's manifest dropped that holds data: nothing
                      went, and the answer is this person's to give. */}
                  {app.folder?.removals === undefined || app.folder.removals.length === 0 ? null : (
                    <div
                      data-part="folder-removals"
                      className="mt-2 flex flex-col gap-2 rounded-[10px] border border-warn/30 bg-warn-soft px-3 py-2"
                    >
                      <span className="flex items-start gap-2.5 text-xs">
                        <TriangleAlert aria-hidden className="mt-0.5 size-4 shrink-0 text-warn" />
                        <span className="min-w-0 flex-1">
                          <span className="font-bold text-fg">
                            {t(
                              'studio:hostedApps.installed.removalsTitle',
                              'apps/{key}/ no longer declares these, and they hold data. Nothing was removed.',
                              { key: app.key },
                            )}
                          </span>
                          <ul className="mt-1 flex list-disc flex-col gap-0.5 ps-4 text-fg-muted">
                            {app.folder.removals.map((change) => (
                              <li key={`${change.kind}:${change.tableName}.${change.column ?? ''}`}>
                                {change.kind === 'table'
                                  ? t(
                                      'studio:hostedApps.installed.removalTable',
                                      'The table {table}, with {rows, plural, one {# row} other {# rows}}',
                                      { table: change.tableName, rows: change.rows },
                                    )
                                  : change.kind === 'column'
                                    ? t(
                                        'studio:hostedApps.installed.removalColumn',
                                        'The column {column}: {rows, plural, one {# row holds} other {# rows hold}} a value',
                                        { column: `${change.tableName}.${change.column ?? ''}`, rows: change.rows },
                                      )
                                    : t(
                                        'studio:hostedApps.installed.removalNarrow',
                                        '{column} holds less than it did: {rows, plural, one {# row does} other {# rows do}} not fit, and stay as they are',
                                        { column: `${change.tableName}.${change.column ?? ''}`, rows: change.rows },
                                      )}
                              </li>
                            ))}
                          </ul>
                        </span>
                      </span>
                      {answer.error === null || answer.variables?.key !== app.key ? null : (
                        <span role="alert" className="text-xs text-danger">
                          {answer.error.message}
                        </span>
                      )}
                      <div className="flex flex-wrap items-center gap-2">
                        <Button
                          size="sm"
                          variant="secondary"
                          disabled={busy || answer.isPending}
                          onClick={() => answer.mutate({ key: app.key, accept: false })}
                        >
                          {t('studio:hostedApps.installed.removalKeep', 'Keep the data')}
                        </Button>
                        {removing === app.key ? (
                          <>
                            <Button
                              size="sm"
                              variant="destructive"
                              disabled={busy || answer.isPending}
                              onClick={() => answer.mutate({ key: app.key, accept: true })}
                            >
                              {t('studio:hostedApps.installed.removalConfirm', 'Yes, remove them and their data')}
                            </Button>
                            <Button size="sm" variant="ghost" disabled={answer.isPending} onClick={() => setRemoving(null)}>
                              {t('studio:hostedApps.installed.removalCancel', 'Cancel')}
                            </Button>
                          </>
                        ) : (
                          <Button size="sm" variant="secondary" disabled={busy || answer.isPending} onClick={() => setRemoving(app.key)}>
                            <Trash2 aria-hidden className="size-4" />
                            {t('studio:hostedApps.installed.removalRemove', 'Remove them')}
                          </Button>
                        )}
                      </div>
                    </div>
                  )}
                  {/* An update of this copy that moved its version and stopped: said after a reload too, with the press that finishes it. */}
                  {app.unfinishedUpdate === undefined || onFinishUpdate === undefined ? null : (
                    <div
                      data-part="unfinished-update"
                      className="mt-2 flex flex-wrap items-center gap-2.5 rounded-[10px] border border-danger/25 bg-danger-soft px-3 py-2"
                    >
                      <CircleAlert aria-hidden className="size-4 shrink-0 text-danger" />
                      <span className="min-w-0 flex-1 text-xs font-semibold text-fg">
                        {stoppedWords({ ...app.unfinishedUpdate, stage: app.unfinishedUpdate.stage ?? '', cause: '' })}
                      </span>
                      <Button size="sm" disabled={busy} onClick={() => onFinishUpdate(app)}>
                        <RotateCw aria-hidden className="size-4" />
                        {t('studio:hostedApps.update.finish', 'Finish the update')}
                      </Button>
                    </div>
                  )}
                  {/* An install made before its app was prefixed: the offer to
                      give every table the prefix. */}
                  {app.oldTableNames === undefined ? null : (
                    <div
                      data-part="old-table-names"
                      className="mt-2 flex flex-wrap items-center gap-2.5 rounded-[10px] border border-warn/30 bg-warn-soft px-3 py-2"
                    >
                      <TriangleAlert aria-hidden className="size-4 shrink-0 text-warn" />
                      <span className="min-w-0 flex-1 text-xs">
                        <span className="font-bold text-fg">
                          {t('studio:hostedApps.installed.oldNames', 'This install uses the old table names.')}
                        </span>{' '}
                        <span className="text-fg-muted">
                          {t('studio:hostedApps.installed.oldNamesWhy', 'They were made before prefixes.')}
                        </span>
                      </span>
                      <Button size="sm" variant="secondary" disabled={busy} onClick={() => setRenaming(rowId(app))}>
                        <Wand2 aria-hidden className="size-4" />
                        {t('studio:hostedApps.installed.renameTo', 'Rename to {prefix}…', {
                          prefix: app.oldTableNames.prefix,
                        })}
                      </Button>
                    </div>
                  )}
                </div>
                {/* An app of the project folder: its file, for another server. */}
                {app.folder?.state === 'here' && app.publisher?.id === LOCAL_PUBLISHER_ID ? (
                  <Button size="sm" variant="secondary" disabled={busy} onClick={() => setDownloading(app)}>
                    <Download aria-hidden className="size-4" />
                    {t('appFiles.download.action', 'Download')}
                  </Button>
                ) : null}
                {/* One version per app: the key's Update moves every copy, so it is drawn once. An own app updates by a newer file, on its page. */}
                {updateTo === null || row === undefined || own || !firstOfKey ? null : (
                  <Button
                    size="sm"
                    disabled={busy}
                    onClick={() => (copies.length > 1 && onUpdateEvery !== undefined ? onUpdateEvery(copies, row) : onUpdate(app, row))}
                  >
                    <ArrowUpCircle aria-hidden className="size-4" />
                    {copies.length > 1 ? t('studio:apps.copies.updateEvery', 'Update every copy') : t('studio:hostedApps.installed.update', 'Update')}
                  </Button>
                )}
                {/* While its folder is in the project the app would only be
                    installed again: removing it starts there. */}
                {app.folder?.state === 'here' ? null : (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => setConfirming(rowId(app))}
                    disabled={busy}
                  >
                    <Trash2 aria-hidden className="size-4" />
                    {t('studio:hostedApps.installed.uninstall', 'Uninstall')}
                  </Button>
                )}
              </li>
              );
            })}
          </ul>
        )}

        {data.staged.length === 0 ? null : (
          /*
           * Bundles uploaded and never installed — abandoned at the connection
           * step, refused at the plan step, or thought better of. They are shown
           * because they are on disk and the operator is the only person who can
           * decide what happens to them, and each one can be discarded, because
           * "upload it again to replace it" asks someone to perform the thing
           * they decided against in order to undo it.
           */
          <div className="flex flex-col gap-2 rounded-xl bg-surface-3 px-4 py-3">
            <span className="text-sm font-bold">
              {t('studio:hostedApps.installed.stagedTitle', 'Uploaded but not installed')}
            </span>
            <span className="text-sm text-fg-muted">
              {t(
                'studio:hostedApps.installed.stagedHint',
                'Discard one you decided against, or upload the same key again to replace it.',
              )}
            </span>
            {discard.error === null ? null : (
              <Alert
                role="alert"
                tone="danger"
                data-testid="staged-discard-error"
                title={t('studio:hostedApps.installed.discardFailed', 'The upload was not discarded')}
                body={discard.error.message}
              />
            )}
            <ul className="flex flex-col gap-1">
              {data.staged.map((staged) => (
                <li key={`${staged.key}@${staged.version}`} className="flex items-center gap-3">
                  <MonoText className="flex-1 truncate text-sm">
                    {staged.key}@{staged.version}
                  </MonoText>
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={discard.isPending}
                    onClick={() => discard.mutate(staged)}
                  >
                    {t('studio:hostedApps.installed.discard', 'Discard')}
                  </Button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardBody>

      {renamingApp?.oldTableNames === undefined ? null : (
        <InstallScope installId={renamingApp.installId ?? null}>
          <RenameTablesDialog
            app={{ ...renamingApp, oldTableNames: renamingApp.oldTableNames }}
            onClose={() => setRenaming(null)}
            onRenamed={(prefix) => {
              setRenaming(null);
              setRenamed(prefix);
            }}
          />
        </InstallScope>
      )}

      {confirmingApp === undefined ? null : (
        // The copy the row is: its own plan, its own uninstall.
        <InstallScope installId={confirmingApp.installId ?? null}>
          <UninstallAppDialog
            appKey={confirmingApp.key}
            name={confirmingApp.name ?? rowByKey.get(confirmingApp.key)?.name ?? confirmingApp.key}
            {...(confirmingApp.connectionName == null || data.apps.filter((other) => other.key === confirmingApp.key).length < 2
              ? {}
              : { subtitle: t('studio:apps.copies.on', 'on {database}', { database: confirmingApp.connectionName }) })}
            onClose={() => setConfirming(null)}
            onUninstalled={() => setConfirming(null)}
          />
        </InstallScope>
      )}

      {downloading === null ? null : (
        <DownloadAppDialog
          appKey={downloading.key}
          appName={downloading.name ?? rowByKey.get(downloading.key)?.name ?? downloading.key}
          version={downloading.version}
          serverName={serverName}
          onClose={() => setDownloading(null)}
        />
      )}
    </Card>
  );
}
