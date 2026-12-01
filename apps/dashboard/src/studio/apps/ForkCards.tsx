// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The owner's own copy of an installed app, on its page (`Maker Shop Look and
 * Legal.dc.html`, P5 E1–E2):
 *
 *  - **Make your own copy** (the header's button) opens the warning: what
 *    stops, security fixes included, that returning is a migration, and the
 *    app's name typed to accept. A skin is offered first: it changes the look
 *    and keeps every update.
 *  - **What changed since you forked**: the publisher's releases since the
 *    copy was made, each with its line, a security fix marked. Read-only.
 *  - **Your own customer screens**: the second kind of copy, with its own
 *    warning, then the build that serves them and its upload.
 *
 * Only offered where the server says so: a Super Admin, on a self-hosted
 * server or the desktop app, with the app on one database. The server decides
 * and says why not (`GET /apps/:key/fork`); this page never guesses.
 *
 * ─── Departures from the comp (CD25) ──────────────────────────────────────
 *  - No "help from Adminium support" line among what stops.
 *  - No file-level list of what changed in the copy: the publisher's releases
 *    and their notes only.
 */
import { useId, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Alert, Badge, Button, Input, Modal, ModalBody, ModalFooter, ModalHeader, MonoText, cn } from '@adminium/ui';
import { CircleSlash, GitCompare, GitFork, Palette, Upload } from 'lucide-react';
import { getFormatters } from '@adminium/i18n';

import { getI18nInstance, t } from '../../i18n/t.js';
import { APPS_QUERY_KEY, appCatalogQuery, forkKey, makeFork, uploadCustomerBuild, type ForkKind, type ForkRefusal, type ForkState } from './appsApi.js';
import { CARD, CardTitle } from './appPageParts.js';
import { SURFACES_QUERY_KEY } from './hostedAppsApi.js';
import { useInstallId } from './installScope.js';

const ROW_BUTTON = 'h-auto gap-1.5 rounded-[10px] px-3.5 py-2 font-bold leading-[normal]';

function formatters() {
  return getFormatters(getI18nInstance()?.language ?? 'en-US');
}

/** The refusals a person can do something about, said; null for the ones that hide the offer. */
export function forkRefusalText(reason: ForkRefusal | undefined, appName: string): string | null {
  switch (reason) {
    case 'FORK_SEVERAL_INSTALLS':
      return t('studio:apps.fork.refused.several', '{app} is installed on more than one database. An own copy runs on one: remove the others first.', { app: appName });
    case 'FORK_UNFINISHED':
      return t('studio:apps.fork.refused.unfinished', '{app} is part way through an install or an update. Finish it first.', { app: appName });
    default:
      return null;
  }
}

/** Whether to draw an offer at all: allowed, or refused for a reason the person can fix here. */
export function forkOffered(offer: ForkState['offer'][ForkKind] | undefined): boolean {
  return offer !== undefined && (offer.allowed || offer.reason === 'FORK_SEVERAL_INSTALLS' || offer.reason === 'FORK_UNFINISHED');
}

/** What stops, by kind, in the comp's order. */
function stopsOf(kind: ForkKind, appName: string): string[] {
  return kind === 'app'
    ? [
        t('studio:apps.fork.stops.updates', 'Every update of {app}, new features included', { app: appName }),
        t('studio:apps.fork.stops.security', 'Security fixes: you apply them yourself, or not at all'),
      ]
    : [
        t('studio:apps.fork.stops.customerUpdates', 'Updates to the customer screens: new pages and fixes reach your copy only if you build them in'),
        t('studio:apps.fork.stops.customerSecurity', 'Security fixes to the customer screens: you apply them yourself'),
        t('studio:apps.fork.stops.publicApi', 'A change to the app’s public API can break your screens'),
      ];
}

/**
 * What stops, in the own-copy warning's words: a skin offered first, the
 * list, and that returning is a migration. Also said by "Make it editable
 * here" for an app that still takes its publisher's updates.
 */
export function WhatStops({ kind, appName, skinFirst }: { kind: ForkKind; appName: string; skinFirst: boolean }) {
  return (
    <>
      {skinFirst ? <Alert tone="info" icon={<Palette />} title={t('studio:apps.fork.skinFirst', 'A skin changes the look and keeps every update: Settings › Look')} /> : null}
      <div className="flex flex-col gap-1.5 rounded-[12px] border border-border bg-surface-2 px-3.5 py-3">
        <span className="text-[12px] font-extrabold text-danger">{t('studio:apps.fork.stopsTitle', 'What stops')}</span>
        <ul className="flex flex-col gap-1.5" data-testid="fork-stops">
          {stopsOf(kind, appName).map((line) => (
            <li key={line} className="flex gap-2 text-[13px] leading-[1.45]">
              <CircleSlash aria-hidden className="mt-[3px] size-3.5 shrink-0 text-danger" />
              <span>{line}</span>
            </li>
          ))}
        </ul>
      </div>
      <p className="text-[13px] leading-[1.5]">
        <b>{t('studio:apps.fork.returnTitle', 'Returning is a migration.')}</b>{' '}
        {kind === 'app'
          ? t('studio:apps.fork.returnBody', 'To go back to {app} later, your data is moved across and your changes are left behind.', { app: appName })
          : t('studio:apps.fork.returnCustomer', 'To go back to the screens of {app}, uninstall your copy and install the app again.', { app: appName })}
      </p>
    </>
  );
}

/** The warning and the typed name, for either kind of copy. */
export function ForkDialog({ kind, state, onClose, onMade }: { kind: ForkKind; state: ForkState; onClose: () => void; onMade: (message: string) => void }) {
  const install = useInstallId();
  const queryClient = useQueryClient();
  const [typed, setTyped] = useState('');
  const refusalId = useId();
  const fieldId = useId();
  const appName = state.name;
  const refusal = state.offer[kind].allowed ? null : forkRefusalText(state.offer[kind].reason, appName);
  const make = useMutation({
    mutationFn: () => makeFork(state.key, kind, typed, install),
    onSuccess: async () => {
      onMade(
        kind === 'app'
          ? t('studio:apps.fork.made', '{app} is your own copy now', { app: appName })
          : t('studio:apps.fork.madeCustomer', 'The customer screens of {app} are your own now', { app: appName }),
      );
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: forkKey(state.key, install) }),
        queryClient.invalidateQueries({ queryKey: APPS_QUERY_KEY }),
        queryClient.invalidateQueries({ queryKey: appCatalogQuery().queryKey }),
        queryClient.invalidateQueries({ queryKey: ['app-editable', state.key, install] }),
      ]);
      onClose();
    },
  });
  const locked = typed.trim() !== appName || refusal !== null || make.isPending;
  return (
    <Modal open onOpenChange={(next) => !next && onClose()}>
      <ModalHeader
        icon={<GitFork />}
        title={
          kind === 'app'
            ? t('studio:apps.fork.title', 'Make your own copy of {app}?', { app: appName })
            : t('studio:apps.fork.customerTitle', 'Make the customer screens of {app} your own?', { app: appName })
        }
        closeLabel={t('studio:appSettings.close', 'Close')}
      />
      <ModalBody className="flex flex-col gap-3.5">
        <p className="text-[13px] leading-[1.5] text-fg-muted">
          {kind === 'app'
            ? t('studio:apps.fork.body', 'Your copy starts from {version} and runs on your own server. From then on it is yours to change and to look after.', { version: state.version })
            : t('studio:apps.fork.customerBody', 'Your own build of the customer screens is served in place of those of {app} {version}. The rest of the app keeps its updates.', {
                app: appName,
                version: state.version,
              })}
        </p>
        <WhatStops kind={kind} appName={appName} skinFirst />
        <label htmlFor={fieldId} className="flex flex-col gap-[5px]">
          <span className="text-[12px] font-bold text-fg-muted">
            {t('studio:apps.fork.typeName', 'Type {name} to accept', { name: appName })}
          </span>
          <Input id={fieldId} className="font-mono" value={typed} autoComplete="off" spellCheck={false} onChange={(event) => setTyped(event.currentTarget.value)} />
        </label>
        {refusal === null ? null : <Alert id={refusalId} tone="danger" role="alert" title={refusal} />}
        {make.error === null ? null : <Alert tone="danger" role="alert" title={make.error.message} />}
      </ModalBody>
      <ModalFooter>
        <Button variant="secondary" onClick={onClose}>
          {kind === 'app' ? t('studio:apps.fork.keep', 'Keep taking updates') : t('studio:apps.fork.keepCustomer', 'Keep the app’s screens')}
        </Button>
        <Button variant="destructive" disabled={locked} {...(refusal === null ? {} : { 'aria-describedby': refusalId })} onClick={() => make.mutate()}>
          {kind === 'app' ? t('studio:apps.fork.confirm', 'Make my own copy') : t('studio:apps.fork.confirmCustomer', 'Make them my own')}
        </Button>
      </ModalFooter>
    </Modal>
  );
}

/** The header's pill for a detached copy: "Your own copy of Maker Shop 0.2.9 · takes no updates". */
export function ForkedPill({ appName, version, className }: { appName: string; version: string; className?: string }) {
  return (
    <Badge tone="warn" className={className} data-testid="app-forked-pill">
      <GitFork aria-hidden className="size-3" />
      {t('studio:apps.fork.pill', 'Your own copy of {app} {version} · takes no updates', { app: appName, version })}
    </Badge>
  );
}

/** The version line of a detached copy: when it was forked, from which version, and what it runs now. */
export function forkedVersionLine(state: ForkState): string {
  const fork = state.app;
  if (fork === null) return '';
  const date = formatters().date(fork.at, 'medium');
  return fork.version === state.version
    ? t('studio:apps.fork.versionLine', 'Forked {date} from {version}', { date, version: fork.version })
    : t('studio:apps.fork.versionLineNow', 'Version {current} · forked {date} from {version}', { current: state.version, date, version: fork.version });
}

/** What the publisher released since the copy was made. */
export function ForkChangesCard({ state }: { state: ForkState }) {
  const fork = state.app;
  if (fork === null) return null;
  return (
    <section className={CARD} data-testid="app-fork-changes">
      <CardTitle icon={<GitCompare />}>{t('studio:apps.fork.changesTitle', 'What changed since you forked')}</CardTitle>
      <p className="text-[12.5px] leading-[1.5] text-fg-muted">
        {t('studio:apps.fork.changesSince', 'You forked on {date} from {app} {version}.', { date: formatters().date(fork.at, 'long'), app: state.name, version: fork.version })}
      </p>
      {state.changes.length === 0 ? (
        <p className="text-[12.5px] leading-[1.5] text-fg-muted">{t('studio:apps.fork.changesNone', 'Nothing new from {app} since then.', { app: state.name })}</p>
      ) : (
        <div className="flex flex-col gap-2">
          <span className="text-[12px] font-bold text-fg-muted">{t('studio:apps.fork.changesMissed', 'In {app}, not in your copy', { app: state.name })}</span>
          <ul className="flex flex-col gap-2">
            {state.changes.map((change) => (
              <li
                key={change.version}
                className={cn('flex flex-col gap-0.5 rounded-[9px] border bg-surface-2 px-2.5 py-2', change.security ? 'border-danger' : 'border-border')}
              >
                <span className="flex flex-wrap items-center gap-2">
                  <MonoText className="text-[12px] font-semibold">{change.version}</MonoText>
                  {change.security ? (
                    <Badge tone="danger" className="px-[7px] py-px text-[10.5px] font-extrabold">
                      {t('studio:apps.fork.securityFix', 'Security fix')}
                    </Badge>
                  ) : null}
                </span>
                <span className="text-[12.5px] text-fg-muted">{change.line ?? t('studio:apps.fork.noNotes', 'No notes for this release.')}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

/** The second kind of copy: the customer screens, and the build that serves them. */
export function CustomerScreensCard({ state, onNotice }: { state: ForkState; onNotice: (message: string) => void }) {
  const install = useInstallId();
  const queryClient = useQueryClient();
  const [asking, setAsking] = useState(false);
  const picker = useRef<HTMLInputElement>(null);
  const upload = useMutation({
    mutationFn: (file: File) => uploadCustomerBuild(state.key, file, install),
    onSuccess: async () => {
      onNotice(t('studio:apps.fork.buildDone', 'Your build of the customer screens is served now'));
      await Promise.all([queryClient.invalidateQueries({ queryKey: forkKey(state.key, install) }), queryClient.invalidateQueries({ queryKey: SURFACES_QUERY_KEY })]);
    },
  });
  const customer = state.customer;
  if (customer === null && !forkOffered(state.offer.customer)) return null;
  const build = customer?.build ?? null;
  const size = (bytes: number) => formatters().bytes(bytes);
  return (
    <section className={CARD} data-testid="app-fork-customer">
      <CardTitle icon={<GitFork />}>{t('studio:apps.fork.customerCardTitle', 'Your own customer screens')}</CardTitle>
      {customer === null ? (
        <div className="flex flex-col gap-3">
          <p className="text-[12.5px] leading-[1.5] text-fg-muted">
            {t('studio:apps.fork.customerOffer', 'Serve your own build of the customer screens in place of those of {app}. The rest of the app keeps its updates.', { app: state.name })}
          </p>
          <Button variant="secondary" className={cn(ROW_BUTTON, 'w-fit')} onClick={() => setAsking(true)}>
            <GitFork aria-hidden className="size-[15px]" />
            {t('studio:apps.fork.customerAction', 'Make them my own')}
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-3 text-[12.5px] leading-[1.5]">
          <Badge tone="warn" className="w-fit gap-[5px] px-[9px] py-[3px]">
            {t('studio:apps.fork.customerPill', 'Your own since {version} · these screens take no updates', { version: customer.version })}
          </Badge>
          {build === null ? (
            <p className="text-fg-muted">{t('studio:apps.fork.noBuild', 'Customers see the screens of {app} until you upload your build.', { app: state.name })}</p>
          ) : build.served ? (
            <p className="text-fg-muted" data-testid="fork-build-line">
              {t('studio:apps.fork.buildLine', 'Serving your build: {files, plural, one {# file} other {# files}}, {size}, uploaded {when} by {who}.', {
                files: build.files,
                size: size(build.bytes),
                when: formatters().relative(build.at),
                who: build.byLabel,
              })}
            </p>
          ) : (
            <Alert tone="warn" role="alert" title={t('studio:apps.fork.buildMissing', 'Your build is not on this server: customers see the screens of {app}. Upload it again.', { app: state.name })} />
          )}
          <p className="text-fg-subtle">{t('studio:apps.fork.buildHow', 'Build the customer side, pack the folder holding customer/ with npm pack, and upload the .tgz.')}</p>
          {state.repo === null ? null : (
            <p className="text-fg-subtle">
              {t('studio:apps.fork.source', 'The source of {app} {version}:', { app: state.name, version: customer.version })}{' '}
              <a className="font-bold text-accent underline-offset-2 hover:underline" href={state.repo} target="_blank" rel="noreferrer">
                {state.repo.replace(/^https:\/\//, '')}
              </a>
            </p>
          )}
          <input
            ref={picker}
            type="file"
            accept=".tgz,application/gzip"
            className="sr-only"
            tabIndex={-1}
            aria-hidden
            onChange={(event) => {
              const file = event.currentTarget.files?.[0];
              event.currentTarget.value = '';
              if (file !== undefined) upload.mutate(file);
            }}
          />
          <Button variant="secondary" className={cn(ROW_BUTTON, 'w-fit')} disabled={upload.isPending} onClick={() => picker.current?.click()}>
            <Upload aria-hidden className="size-[15px]" />
            {build === null ? t('studio:apps.fork.upload', 'Upload your build') : t('studio:apps.fork.uploadAgain', 'Upload a new build')}
          </Button>
          {upload.error === null ? null : <Alert tone="danger" role="alert" title={upload.error.message} />}
        </div>
      )}
      {asking ? <ForkDialog kind="customer" state={state} onClose={() => setAsking(false)} onMade={onNotice} /> : null}
    </section>
  );
}
