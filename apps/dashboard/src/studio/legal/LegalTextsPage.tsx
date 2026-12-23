// SPDX-License-Identifier: MIT
/**
 * `/studio/legal` — Legal texts (comp `ConsoleLegal.dc.html`, parts A and B,
 * in the dashboard's own Studio shell).
 *
 * One page, three views, each with its own address:
 *
 *  - the matrix (`/studio/legal`): one row for this server's own set and one
 *    per app install this person may write, one column per kind; a cell says
 *    whose text is shown and in which of the INSTALL's versions ("Own,
 *    version N" / "Server's, version N", the same N across the row);
 *  - a scope's editor (`?scope=<server|address>&kind=<kind>`): the draft, the
 *    toolbar of the small Markdown's marks, its preview, "Save draft",
 *    "Publish as version N", "Use this server's text" for the legal notice and
 *    the privacy notice, and the versions;
 *  - an install's business identity (`?scope=<address>&view=identity`).
 *
 * Who gets in is the server's answer: the matrix lists only the scopes this
 * person may write (the server's set under `privacy.manage`, an install under
 * its `legal:<app>:edit` grant), so the page needs no guard of its own and a
 * shop owner's app role sees their own install's row only.
 */
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { AppWindow, ChevronRight, Download, FilePenLine, IdCard, ListChecks, Pencil, Scale, Server, TriangleAlert } from 'lucide-react';
import type { ReactNode } from 'react';
import { Alert, Badge, Button, EmptyState, IconTile, Skeleton } from '@adminium/ui';

import { getI18nInstance, t } from '../../i18n/t.js';
import { PageActions } from '../../shell/PageActionsProvider.js';
import { PageSurface } from '../../shell/PageSurface.js';
import { LegalEditor } from './LegalEditor.js';
import { LegalIdentityView } from './LegalIdentity.js';
import { LEGAL_KINDS, SERVER_SCOPE, isLegalKind, isServerKind, legalMatrixQuery, type LegalKind, type LegalMatrix, type MatrixInstall, type ScopeRef } from './legalApi.js';
import { dayOf, emptyWords, kindName, ownWords, serverWords } from './legalWords.js';
import { legalSearch, useWide, type LegalSearch } from './legalNav.js';
import { openPointsQuery } from '../points/pointsApi.js';

const locale = (): string => getI18nInstance()?.language ?? 'en-US';

export function LegalTextsPage(): ReactNode {
  const search = useSearch({ strict: false }) as { scope?: unknown; kind?: unknown; view?: unknown };
  const matrix = useQuery(legalMatrixQuery());
  const scope = typeof search.scope === 'string' && search.scope !== '' ? search.scope : null;
  const kind = isLegalKind(search.kind) ? search.kind : null;
  const identity = search.view === 'identity';

  if (matrix.isError) {
    return (
      <>
        <PageActions title={t('studio:legal.title', 'Legal texts')} backTo="/studio/settings" />
        <PageSurface width="full" className="mx-auto w-full max-w-[1240px] leading-[normal]" testId="legal-page">
          <Alert tone="danger" role="alert" title={t('studio:legal.loadFailed', 'The legal texts could not be loaded. Try again.')} />
        </PageSurface>
      </>
    );
  }
  if (matrix.data === undefined) {
    return (
      <>
        <PageActions title={t('studio:legal.title', 'Legal texts')} backTo="/studio/settings" />
        <PageSurface width="full" className="mx-auto w-full max-w-[1240px] leading-[normal]" testId="legal-page">
          <Skeleton className="h-[320px] w-full" />
        </PageSurface>
      </>
    );
  }
  const data = matrix.data;
  if (scope !== null) {
    const install = data.installs.find((one) => one.address === scope) ?? null;
    const isServer = scope === SERVER_SCOPE && data.server !== undefined;
    if (isServer || install !== null) {
      const ref: ScopeRef = install === null ? { kind: 'server' } : { kind: 'install', address: install.address, installId: install.scope };
      if (identity && install !== null) return <LegalIdentityView key={install.scope} matrix={data} install={install} scopeRef={ref as Extract<ScopeRef, { kind: 'install' }>} />;
      const kinds = install === null ? (data.server?.kinds.map((one) => one.kind) ?? []) : install.kinds.map((one) => one.kind);
      const shown = kind !== null && kinds.includes(kind) ? kind : (kinds[0] ?? 'legal_notice');
      return <LegalEditor key={`${install?.scope ?? SERVER_SCOPE}:${shown}`} matrix={data} install={install} scopeRef={ref} kind={shown} />;
    }
  }
  return <MatrixView matrix={data} unknownScope={scope !== null} />;
}

// --- the matrix (comp A1, A2) -----------------------------------------------------

type Tone = 'acc' | 'info' | 'pos' | 'warn' | 'muted';

interface Cell {
  kind: LegalKind;
  /** Null: the "Each app writes its own" / "Not shown" text, not a button. */
  open: LegalSearch | null;
  label: string;
  sub: string | null;
  tone: Tone;
  icon: ReactNode;
}

const CELL_TONE: Record<Tone, string> = {
  acc: '[&_[data-part=cell-icon]]:text-accent',
  info: '[&_[data-part=cell-icon]]:text-info',
  pos: '[&_[data-part=cell-icon]]:text-pos',
  warn: 'border-warn/35 bg-warn-soft [&_[data-part=cell-icon]]:text-warn [&_[data-part=cell-label]]:text-warn',
  muted: 'border-dashed bg-surface-2 [&_[data-part=cell-icon]]:text-fg-subtle',
};

function serverCells(matrix: LegalMatrix): Cell[] {
  const server = matrix.server!;
  return LEGAL_KINDS.map((kind): Cell => {
    if (!isServerKind(kind)) return { kind, open: null, label: t('studio:legal.cell.eachOwn', 'Each app writes its own'), sub: null, tone: 'muted', icon: null };
    const one = server.kinds.find((entry) => entry.kind === kind);
    const open = legalSearch(SERVER_SCOPE, { kind });
    const drafted = one?.changed === true ? t('studio:legal.cell.drafted', 'Version {number} drafted', { number: (server.number ?? 0) + 1 }) : null;
    if (one === undefined || one.state === 'empty' || server.number === null) {
      return { kind, open, label: emptyWords(), sub: drafted ?? t('studio:legal.cell.serverEmpty', 'Nothing written yet'), tone: 'muted', icon: <TriangleAlert /> };
    }
    return {
      kind,
      open,
      label: t('studio:legal.cell.version', 'Version {number}', { number: server.number }),
      sub: drafted ?? (server.publishedAt === null ? null : t('studio:legal.cell.published', 'Published {date}', { date: dayOf(server.publishedAt, locale()) })),
      tone: 'pos',
      icon: <Server />,
    };
  });
}

function installCells(install: MatrixInstall): Cell[] {
  return LEGAL_KINDS.map((kind): Cell => {
    const one = install.kinds.find((entry) => entry.kind === kind);
    if (one === undefined) return { kind, open: null, label: t('studio:legal.cell.notShown', 'Not shown by this app'), sub: null, tone: 'muted', icon: null };
    const open = legalSearch(install.address, { kind });
    const next = (install.number ?? 0) + 1;
    const drafted = one.changed ? t('studio:legal.cell.drafted', 'Version {number} drafted', { number: next }) : null;
    if (!install.reads) return { kind, open, label: t('studio:legal.cell.notRead', 'Not read yet: update this app'), sub: drafted, tone: 'muted', icon: <Download /> };
    if (one.state === 'own' && install.number !== null) return { kind, open, label: ownWords(install.number), sub: drafted, tone: 'acc', icon: <FilePenLine /> };
    if (one.state === 'server' && install.number !== null) return { kind, open, label: serverWords(install.number), sub: drafted ?? (one.followsServer ? t('studio:legal.cell.follows', 'Follows this server’s text') : null), tone: 'info', icon: <Server /> };
    return {
      kind,
      open,
      label: emptyWords(),
      sub: drafted ?? (one.needed ? t('studio:legal.cell.nothingShown', 'Nothing shown yet') : t('studio:legal.cell.notNeeded', 'Not needed now')),
      tone: one.needed ? 'warn' : 'muted',
      icon: <TriangleAlert />,
    };
  });
}

function CellButton({ cell, row, phone }: { cell: Cell; row: string; phone: boolean }): ReactNode {
  if (cell.open === null) return <span className="block px-1 py-2.5 text-[12px] leading-[1.4] text-fg-subtle">{cell.label}</span>;
  const label = `${row}, ${kindName(cell.kind)}: ${cell.label}${cell.sub === null ? '' : `, ${cell.sub}`}`;
  return (
    <Link
      to="/studio/legal"
      search={cell.open as never}
      aria-label={t('studio:legal.cell.aria', '{cell}. Open', { cell: label })}
      className={`flex w-full items-start gap-2 rounded-[10px] border border-border-strong bg-surface px-[11px] py-2.5 text-start text-fg hover:border-accent hover:bg-surface-2 ${phone ? 'min-h-12' : 'min-h-[58px]'} ${CELL_TONE[cell.tone]}`}
      data-testid={`legal-cell-${cell.kind}`}
    >
      <span data-part="cell-icon" aria-hidden className="mt-px size-4 shrink-0 text-fg-subtle [&_svg]:size-4">
        {cell.icon}
      </span>
      <span className="min-w-0 flex-1">
        <span data-part="cell-label" className="block text-[13px] font-bold leading-[1.35]">
          {cell.label}
        </span>
        {cell.sub === null ? null : <span className="mt-0.5 block text-[11.5px] font-semibold text-fg-muted">{cell.sub}</span>}
      </span>
      {phone ? <ChevronRight aria-hidden className="mt-0.5 size-3.5 shrink-0 text-fg-subtle rtl:rotate-180" /> : null}
    </Link>
  );
}

interface Row {
  id: string;
  name: string;
  sub: string;
  server: boolean;
  fresh: boolean;
  chip: ReactNode;
  link: ReactNode;
  cells: Cell[];
}

function rowsOf(matrix: LegalMatrix): Row[] {
  const rows: Row[] = [];
  if (matrix.server !== undefined) {
    rows.push({
      id: SERVER_SCOPE,
      name: t('studio:legal.row.server', 'This server'),
      sub: t('studio:legal.row.serverSub', 'Its own pages, and every app that uses its texts'),
      server: true,
      fresh: false,
      chip: null,
      link: null,
      cells: serverCells(matrix),
    });
  }
  for (const install of matrix.installs) {
    const fresh = install.reads && install.number === null && install.kinds.every((one) => one.state === 'empty' && !one.changed);
    rows.push({
      id: install.scope,
      name: install.name,
      sub: install.address,
      server: false,
      fresh,
      chip: !install.reads ? <Badge>{t('studio:legal.row.needsUpdate', 'Needs its update')}</Badge> : fresh ? <Badge tone="warn">{t('studio:legal.row.new', 'New')}</Badge> : null,
      link: !install.reads ? (
        <Link to="/studio/apps" className="text-[12px] font-bold text-accent underline-offset-2 hover:underline">
          {t('studio:legal.row.update', 'Update this app')}
        </Link>
      ) : (
        <Link
          to="/studio/legal"
          search={legalSearch(install.address, { view: 'identity' }) as never}
          className={`text-[12px] font-bold underline-offset-2 hover:underline ${install.identityNamed ? 'text-accent' : 'text-warn'}`}
          data-testid="legal-identity-link"
        >
          {install.identityNamed ? t('studio:legal.row.identity', 'Business identity') : t('studio:legal.row.identityEmpty', 'Business identity: empty')}
        </Link>
      ),
      cells: installCells(install),
    });
  }
  return rows;
}

function RowHead({ row, large }: { row: Row; large: boolean }): ReactNode {
  return (
    <div className="flex items-start gap-2.5">
      <IconTile tone={row.server ? 'warn' : 'accent'} size="sm" icon={row.server ? <Server /> : <AppWindow />} className="rounded-[8px]" />
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <bdi className={`${large ? 'text-[14px]' : 'text-[13px]'} font-extrabold`}>{row.name}</bdi>
        <span className={`${large ? 'text-[12px]' : 'text-[11.5px]'} font-semibold text-fg-muted`}>{row.server ? row.sub : <bdi className="font-mono">{row.sub}</bdi>}</span>
        {row.chip === null ? null : <span className="mt-[3px] self-start">{row.chip}</span>}
        {large || row.link === null ? null : <span className="mt-1">{row.link}</span>}
      </span>
    </div>
  );
}

function MatrixView({ matrix, unknownScope }: { matrix: LegalMatrix; unknownScope: boolean }): ReactNode {
  const navigate = useNavigate();
  const wide = useWide();
  const rows = rowsOf(matrix);
  const fresh = matrix.installs.filter((install) => install.reads && install.number === null && install.kinds.every((one) => one.state === 'empty' && !one.changed));
  const points = useQuery(openPointsQuery()).data ?? [];
  const only = matrix.installs.length === 1 ? matrix.installs[0]! : null;
  const caption = t('studio:legal.matrix.caption', 'Which text each app shows, per kind. One row per app install.');
  const title = t('studio:legal.title', 'Legal texts');

  return (
    <>
      <PageActions
        title={title}
        subtitle={t('studio:legal.subtitle', '{count, plural, =0 {No app installs to write for} one {# app install on this server} other {# app installs on this server}}', { count: matrix.installs.length })}
        backTo="/studio/settings"
      >
        {points.length === 0 ? null : (
          <Button asChild variant="secondary" size="sm" className="max-sm:min-h-11">
            <Link to="/studio/points">
              <ListChecks aria-hidden />
              {t('studio:points.title', 'Points to check')}
            </Link>
          </Button>
        )}
        {only === null ? null : (
          <Button asChild variant="secondary" size="sm" className="max-sm:min-h-11">
            <Link to="/studio/legal" search={legalSearch(only.address, { view: 'identity' }) as never}>
              <IdCard aria-hidden />
              {t('studio:legal.row.identity', 'Business identity')}
            </Link>
          </Button>
        )}
      </PageActions>
      <PageSurface width="full" className="mx-auto flex w-full max-w-[1240px] flex-col gap-[18px] leading-[normal]" testId="legal-page">
        {unknownScope ? <Alert tone="warn" role="alert" title={t('studio:legal.unknownScope', 'That app is not installed here, or its legal texts are not yours to write.')} /> : null}
        {rows.length === 0 ? (
          <EmptyState
            icon={<Scale />}
            title={t('studio:legal.none.title', 'No legal texts to write here')}
            body={t('studio:legal.none.body', 'An app’s legal texts are written by whoever its role allows, and this server’s own by whoever keeps its privacy settings.')}
          />
        ) : (
          <>
            <div role="note" className="flex items-start gap-[11px] rounded-[12px] border border-accent/25 bg-accent-soft px-[15px] py-[13px] text-[12.5px] leading-[1.5] text-fg">
              <Scale aria-hidden className="mt-px size-[18px] shrink-0 text-accent" />
              <p>
                <span className="font-bold">{t('studio:legal.yours.title', 'The texts are yours.')}</span>{' '}
                {t('studio:legal.yours.body', 'Adminium keeps them, numbers each version and shows the version in force on each app’s pages. It doesn’t check what they say. Each order records the version its customer saw.')}
              </p>
            </div>

            {fresh.map((install) => (
              <div key={install.scope} role="status" className="flex items-start gap-[11px] rounded-[12px] border border-warn/30 bg-warn-soft px-[15px] py-[13px] text-[12.5px] leading-[1.5]" data-testid="legal-fresh">
                <TriangleAlert aria-hidden className="mt-px size-[18px] shrink-0 text-warn" />
                <div className="min-w-0 flex-1">
                  <p className="font-bold text-fg">{t('studio:legal.fresh.title', '{name} has no legal texts yet', { name: install.name })}</p>
                  <p className="mt-0.5 text-fg">{t('studio:legal.fresh.body', 'A new install starts empty, never with another app’s texts. Write its texts and its business identity. Its orders keep coming in meanwhile.')}</p>
                  <div className="mt-2.5 flex flex-wrap gap-2.5">
                    <Button variant="secondary" onClick={() => void navigate({ to: '/studio/legal', search: legalSearch(install.address, { kind: install.kinds[0]?.kind ?? 'legal_notice' }) as never })}>
                      <Pencil aria-hidden />
                      {t('studio:legal.fresh.write', 'Write its legal notice')}
                    </Button>
                    <Button variant="secondary" onClick={() => void navigate({ to: '/studio/legal', search: legalSearch(install.address, { view: 'identity' }) as never })}>
                      <IdCard aria-hidden />
                      {t('studio:legal.fresh.identity', 'Its business identity')}
                    </Button>
                  </div>
                </div>
              </div>
            ))}

            <ul aria-label={t('studio:legal.legend.label', 'What a cell can say')} className="flex flex-wrap gap-x-4 gap-y-2 text-[12px] font-semibold text-fg-muted">
              <li className="inline-flex items-center gap-1.5">
                <FilePenLine aria-hidden className="size-3.5 text-accent" />
                {t('studio:legal.legend.own', 'Own: this app’s text')}
              </li>
              <li className="inline-flex items-center gap-1.5">
                <Server aria-hidden className="size-3.5 text-info" />
                {t('studio:legal.legend.server', 'Server’s: this server’s text, used by the app')}
              </li>
              <li className="inline-flex items-center gap-1.5">
                <TriangleAlert aria-hidden className="size-3.5 text-warn" />
                {emptyWords()}
              </li>
              <li className="inline-flex items-center gap-1.5">
                <Download aria-hidden className="size-3.5 text-fg-subtle" />
                {t('studio:legal.legend.notRead', 'Not read yet: the app needs its update')}
              </li>
            </ul>

            {wide ? (
              <div className="overflow-auto rounded-[12px] border border-border bg-surface">
                <table className="w-full border-collapse" data-testid="legal-matrix">
                  <caption className="px-3.5 pb-2 pt-3 text-start text-[12px] font-semibold text-fg-muted">{caption}</caption>
                  <thead>
                    <tr>
                      <th scope="col" className="whitespace-nowrap border-b border-border bg-surface-2 px-3 py-[9px] text-start text-[10.5px] font-bold uppercase tracking-[0.05em] text-fg-subtle">
                        {t('studio:legal.matrix.shownBy', 'Shown by')}
                      </th>
                      {LEGAL_KINDS.map((kind) => (
                        <th key={kind} scope="col" className="whitespace-nowrap border-b border-border bg-surface-2 px-3 py-[9px] text-start text-[10.5px] font-bold uppercase tracking-[0.05em] text-fg-subtle">
                          {kindName(kind)}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map((row) => (
                      <tr key={row.id} className={`[&:last-child>*]:border-b-0 ${row.fresh ? '[&>*]:bg-warn-soft' : ''}`} data-testid="legal-row">
                        <th scope="row" className="w-[230px] border-b border-border px-3 py-[11px] text-start align-top text-[13px] font-normal">
                          <RowHead row={row} large={false} />
                        </th>
                        {row.cells.map((cell) => (
                          <td key={cell.kind} className="w-[calc((100%-230px)/4)] border-b border-border px-3 py-[11px] align-top">
                            <CellButton cell={cell} row={row.name} phone={false} />
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <ul aria-label={caption} className="flex flex-col gap-3" data-testid="legal-matrix">
                {rows.map((row) => (
                  <li key={row.id} data-testid="legal-row">
                    <section aria-label={row.name} className="flex flex-col gap-2.5 rounded-[14px] border border-border bg-surface p-4 shadow-card">
                      <RowHead row={row} large />
                      {row.cells.map((cell) => (
                        <div key={cell.kind} className="flex flex-col gap-1">
                          <span className="text-[10.5px] font-bold uppercase tracking-[0.06em] text-fg-subtle">{kindName(cell.kind)}</span>
                          <CellButton cell={cell} row={row.name} phone />
                        </div>
                      ))}
                      {row.link === null ? null : <span className="self-start">{row.link}</span>}
                    </section>
                  </li>
                ))}
              </ul>
            )}

            <p className="text-[12px] leading-[1.5] text-fg-subtle">
              {t('studio:legal.matrix.foot', 'Legal notice and Privacy may use this server’s texts. Terms and Withdrawal information are always the app’s own. Uninstalling an app never deletes a version.')}
            </p>
          </>
        )}
      </PageSurface>
    </>
  );
}
