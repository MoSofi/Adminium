// SPDX-License-Identifier: MIT
/**
 * An app's sample data, ported from `Installed Apps.dc.html`: the install
 * step's checkbox, the settings page's card, the Add and Remove dialogs, and
 * the banner on the app's own pages.
 *
 * The banner is loaded lazily from the page templates, through the settings
 * page's chunk: every lazy chunk's name costs the entry a line in its preload
 * table.
 *
 * Adding runs as a job and writes every record of the app's or none; its rows
 * for an add-on go in after them, and may be refused by themselves. Removing reads the
 * database first, and keeps the sample records your own records use and, when
 * ticked, the ones you changed.
 *
 * ─── Departures from the comp ──────────────────────────────────────────────
 *  - The comp describes one café ("a menu, tables, staff…"). Any app can ship
 *    sample data, so the words here are generic and the tables say the rest.
 *  - The Remove dialog names each table by the page that shows it, or by its
 *    table name when no page does, instead of labels written for one app.
 *  - A kept record is named by what it is called now (its label column),
 *    falling back to the bundle's own label.
 *  - The ledger table is not in the Add dialog's list: it is Adminium's own
 *    list of what it added, made on the first add (not at install).
 */
import { use, useState } from 'react';
import { useMutation, useQuery, useQueryClient, useSuspenseQuery } from '@tanstack/react-query';
import {
  Alert,
  Badge,
  Button,
  Checkbox,
  Modal,
  ModalBody,
  ModalFooter,
  ModalHeader,
  MonoText,
  ProgressBar,
  Skeleton,
  Spinner,
} from '@adminium/ui';
import { Eraser, ImageIcon, ShieldCheck, Sprout } from 'lucide-react';
import { getFormatters } from '@adminium/i18n';

import { api, installOptions } from '../../app/api.js';
import { bootstrapQuery, flattenNav, hiddenPagesOf } from '../../app/bootstrap.js';
import { getI18nInstance, t } from '../../i18n/t.js';
import { studioMessagesReady } from '../studioMessages.js';
import {
  addSampleData,
  appOverviewKey,
  appOverviewQuery,
  followAppJob,
  removeSampleData,
  sampleDataKey,
  sampleDataQuery,
  type SampleOwnerKind,
  sampleRemovePlanQuery,
  type AppOverview,
  type SampleDataStatus,
  type SampleRemoved,
} from './appsApi.js';
import { useInstallId } from './installScope.js';
import { sampleDataUrl } from './sampleDataStatus.js';
import { SAMPLE_BANNER_FRAME } from './sampleBannerFrame.js';

const CARD = 'rounded-[14px] border border-border bg-surface p-[18px] shadow-sm';

function formatters() {
  return getFormatters(getI18nInstance()?.language ?? 'en-US');
}

/** Everything that reads the sample data or the tables it lives in. */
export async function refreshSampleData(queryClient: ReturnType<typeof useQueryClient>, appKey: string, kind: SampleOwnerKind = 'app'): Promise<void> {
  await Promise.all([
    // Every copy's: the key's prefix (each install's read is keyed by it too).
    queryClient.invalidateQueries({ queryKey: sampleDataKey(appKey, kind).slice(0, 2) }),
    // An app's overview counts its rows; an add-on has none here, and its tables are read as data.
    kind === 'app' ? queryClient.invalidateQueries({ queryKey: appOverviewKey(appKey).slice(0, 2) }) : queryClient.invalidateQueries({ queryKey: ['data'] }),
  ]);
}

/** "pos_menu_items", from the app's short name. */
function realName(overview: AppOverview | undefined, ref: string): string {
  return overview?.tables.find((table) => table.ref === ref)?.table ?? ref;
}

/**
 * The add ended in an error, but the sample's own records are in: only rows
 * that came with it for an add-on are missing. The message says which.
 */
export class SamplePartlyAdded extends Error {}

/** The title over an add's error: nothing is in, or something is missing. */
export function sampleErrorTitle(error: Error): string {
  return error instanceof SamplePartlyAdded
    ? t('studio:sampleData.partlyAdded', 'Some of the sample data was not added')
    : t('studio:sampleData.addFailed', 'The sample data was not added');
}

/**
 * Follow an add to the end. Resolves with the job's progress along the way;
 * throws the job's own error, as a {@link SamplePartlyAdded} when the sample
 * is there all the same.
 */
export async function runSampleAdd(
  appKey: string,
  onProgress: (progress: { pct: number; message: string | null }) => void,
  kind: SampleOwnerKind = 'app',
  addOns: readonly string[] = [],
  /** Which copy, when the key is installed on several databases. */
  install: string | null = null,
): Promise<void> {
  const { jobId } = await addSampleData(appKey, kind, addOns, install);
  try {
    await followAppJob(jobId, {
      onProgress,
      failed: t('studio:sampleData.addFailedBody', 'The sample data was not added. Nothing was written.'),
    });
  } catch (error) {
    const now = await api.get<SampleDataStatus>(sampleDataUrl(appKey, kind), installOptions(install)).catch(() => null);
    throw now?.loaded === true ? new SamplePartlyAdded((error as Error).message) : error;
  }
}

// ── The install step ────────────────────────────────────────────────────────

/**
 * Unticked by default: an install writes nothing it was not asked to.
 * `withAddOns`: the install also puts add-ons in, so the card says what
 * happens to their sample data — theirs comes with the app's, and one that
 * was here already is left as it is.
 */
export function SampleInstallCard({ checked, onChange, withAddOns = false }: { checked: boolean; onChange: (next: boolean) => void; withAddOns?: boolean }) {
  return (
    <section className={CARD} data-testid="install-sample-data">
      <h3 className="mb-[11px] flex items-center gap-[9px]">
        <Sprout aria-hidden className="size-4 text-accent" />
        <span className="text-[13.5px] font-extrabold tracking-[-0.01em]">
          {t('studio:sampleData.title', 'Sample data')}
        </span>
      </h3>
      <label className="flex cursor-pointer items-start gap-2.5">
        <Checkbox checked={checked} onCheckedChange={(next) => onChange(next === true)} />
        <span className="text-[12.5px] leading-[1.5] text-fg-muted">
          <span className="font-bold text-fg">{t('studio:sampleData.add', 'Add sample data')}</span>
          {' — '}
          {t(
            'studio:sampleData.installNote',
            'a few example records in the app’s tables, so there is something to try it with. You can remove it in one click.',
          )}
          {withAddOns ? (
            <span className="mt-1 block" data-part="sample-add-ons">
              {t(
                'studio:sampleData.installAddOns',
                'An add-on installed with it gets its own sample data too, where it has some. An add-on that was already here is left as it is: you can add its sample data under Add-ons.',
              )}
            </span>
          ) : null}
        </span>
      </label>
    </section>
  );
}

// ── The settings card ───────────────────────────────────────────────────────

/** Drawn only for an app that ships sample data, or has some loaded. */
export function SampleDataCard({ appKey, connectionName, kind = 'app' }: { appKey: string; connectionName: string | null; kind?: SampleOwnerKind }) {
  const install = useInstallId();
  const status = useQuery(sampleDataQuery(appKey, kind, install));
  const [dialog, setDialog] = useState<'add' | 'remove' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const data = status.data;
  if (data !== undefined && !data.offered && !data.loaded) return null;
  // On an add-on's entry the card is there only when there is something to offer: most add-ons ship none.
  if (kind === 'add-on' && data === undefined) return null;

  return (
    <section className={CARD} data-testid="app-sample-data">
      <h3 className="mb-[11px] flex items-center gap-[9px]">
        <Sprout aria-hidden className="size-4 text-accent" />
        <span className="text-sm font-extrabold tracking-[-0.01em]">{t('studio:sampleData.title', 'Sample data')}</span>
      </h3>
      {status.isPending ? <Skeleton height={30} width="60%" /> : null}
      {status.error === null ? null : <p className="text-[12.5px] text-danger">{status.error.message}</p>}
      {data === undefined ? null : (
        <div className="flex flex-wrap items-center gap-3">
          <SampleStatusPill status={data} />
          {data.loaded ? (
            <Button variant="secondary" size="sm" onClick={() => setDialog('remove')}>
              <Eraser aria-hidden className="size-[15px]" />
              {t('studio:sampleData.remove', 'Remove sample data')}
            </Button>
          ) : (
            <Button variant="secondary" size="sm" onClick={() => setDialog('add')}>
              <Sprout aria-hidden className="size-[15px]" />
              {t('studio:sampleData.add', 'Add sample data')}
            </Button>
          )}
        </div>
      )}
      {notice === null ? null : (
        <p role="status" className="mt-3 text-[12.5px] leading-[1.5] text-fg-muted">
          {notice}
        </p>
      )}
      {dialog === 'add' ? (
        <AddSampleDataDialog
          appKey={appKey}
          kind={kind}
          connectionName={connectionName}
          onClose={() => setDialog(null)}
          onAdded={() => {
            setDialog(null);
            setNotice(null);
          }}
        />
      ) : null}
      {dialog === 'remove' ? (
        <RemoveSampleDataDialog
          appKey={appKey}
          kind={kind}
          onClose={() => setDialog(null)}
          onRemoved={(result) => {
            setDialog(null);
            setNotice(
              result.kept === 0
                ? null
                : t(
                    'studio:sampleData.keptNotice',
                    '{count, plural, one {# sample record stays: your own records use it, or you changed it.} other {# sample records stay: your own records use them, or you changed them.}}',
                    { count: result.kept },
                  ),
            );
          }}
        />
      ) : null}
    </section>
  );
}

function SampleStatusPill({ status }: { status: SampleDataStatus }) {
  if (!status.loaded) {
    return <Badge tone="neutral">{t('studio:sampleData.notLoaded', 'Not loaded')}</Badge>;
  }
  return (
    <Badge tone="pos">
      {status.addedAt === null
        ? t('studio:sampleData.loadedCount', 'Loaded · {count, plural, one {# record} other {# records}}', {
            count: status.total,
          })
        : t('studio:sampleData.loaded', 'Loaded · {count, plural, one {# record} other {# records}} · {date}', {
            count: status.total,
            date: formatters().date(status.addedAt, 'medium'),
          })}
    </Badge>
  );
}

// ── Add ─────────────────────────────────────────────────────────────────────

export function AddSampleDataDialog({
  appKey,
  kind = 'app',
  connectionName,
  onClose,
  onAdded,
}: {
  appKey: string;
  kind?: SampleOwnerKind;
  connectionName: string | null;
  onClose: () => void;
  onAdded: () => void;
}) {
  const queryClient = useQueryClient();
  const install = useInstallId();
  const status = useQuery(sampleDataQuery(appKey, kind, install));
  const overview = useQuery({ ...appOverviewQuery(appKey, install), enabled: kind === 'app' });
  const [progress, setProgress] = useState<{ pct: number; message: string | null } | null>(null);
  const available = status.data?.available ?? null;

  const add = useMutation({
    mutationFn: () => runSampleAdd(appKey, setProgress, kind, [], install),
    onSuccess: async () => {
      await refreshSampleData(queryClient, appKey, kind);
      onAdded();
    },
    // Part of it may be in: the card and this dialog say what is there now.
    onError: () => refreshSampleData(queryClient, appKey, kind),
    onSettled: () => setProgress(null),
  });

  return (
    <Modal
      open
      onOpenChange={(next) => {
        if (!next && !add.isPending) onClose();
      }}
    >
      <ModalHeader
        icon={<Sprout />}
        title={t('studio:sampleData.add', 'Add sample data')}
        subtitle={
          connectionName === null
            ? undefined
            : t('studio:sampleData.addSubtitle', 'Into {connection}', { connection: connectionName })
        }
        closeLabel={t('studio:sampleData.close', 'Close')}
      />
      <ModalBody>
        <div className="flex flex-col gap-3.5">
          <p className="text-[13px] leading-[1.55] text-fg-muted">
            {connectionName === null
              ? kind === 'add-on'
                ? t('studio:sampleData.addOnAddBody', 'A few example records in the add-on’s own tables. Nothing else is touched.')
                : t('studio:sampleData.addBodyNoConnection', 'A few example records in the app’s tables. Nothing else is touched.')
              : t('studio:sampleData.addBody', 'A few example records in the app’s tables. Nothing else in {connection} is touched.', {
                  connection: connectionName,
                })}
          </p>
          {status.isPending ? <Skeleton height={120} width="100%" /> : null}
          {available === null ? null : (
            <div className="overflow-hidden rounded-[12px] border border-border" data-testid="sample-add-tables">
              <ul>
                {available.tables.map((table) => (
                  <li key={table.ref} className="flex items-center gap-3 border-b border-border px-3.5 py-[9px]">
                    <MonoText className="min-w-0 flex-1 truncate text-[12.5px] text-fg-muted">
                      {realName(overview.data, table.ref)}
                    </MonoText>
                    <MonoText className="text-[12.5px] font-bold">{table.count}</MonoText>
                  </li>
                ))}
                {available.assets === 0 ? null : (
                  <li className="flex items-center gap-3 border-b border-border px-3.5 py-[9px]">
                    <ImageIcon aria-hidden className="size-3.5 shrink-0 text-fg-subtle" />
                    <span className="min-w-0 flex-1 text-[12.5px] text-fg-muted">
                      {t('studio:sampleData.images', 'Images, added to Files')}
                    </span>
                    <MonoText className="text-[12.5px] font-bold">{available.assets}</MonoText>
                  </li>
                )}
              </ul>
              <div className="flex items-center gap-3 bg-surface-2 px-3.5 py-[11px]">
                <span className="flex-1 text-[12.5px] font-bold">{t('studio:sampleData.total', 'Total')}</span>
                <MonoText className="text-[13px] font-bold">
                  {t('studio:sampleData.records', '{count, plural, one {# record} other {# records}}', {
                    count: available.total,
                  })}
                </MonoText>
              </div>
            </div>
          )}
          {status.data !== undefined && available === null && !status.data.loaded ? (
            <Alert tone="warn" title={kind === 'add-on' ? t('studio:sampleData.addOnNone', 'This add-on ships no sample data') : t('studio:sampleData.none', 'This app ships no sample data')} />
          ) : null}
          {progress === null ? null : (
            <div className="flex flex-col gap-1.5" role="status">
              <ProgressBar value={progress.pct} label={t('studio:sampleData.adding', 'Adding sample data')} />
              <span className="text-xs text-fg-subtle">
                {t('studio:sampleData.adding', 'Adding sample data')}
              </span>
            </div>
          )}
          {add.error === null ? null : (
            <Alert role="alert" tone="danger" title={sampleErrorTitle(add.error)}>
              {add.error.message}
            </Alert>
          )}
        </div>
      </ModalBody>
      <ModalFooter>
        <Button variant="ghost" disabled={add.isPending} onClick={onClose}>
          {t('studio:sampleData.cancel', 'Cancel')}
        </Button>
        <Button disabled={available === null || add.isPending} onClick={() => add.mutate()}>
          {add.isPending ? <Spinner size="sm" /> : <Sprout aria-hidden className="size-[15px]" />}
          {t('studio:sampleData.add', 'Add sample data')}
        </Button>
      </ModalFooter>
    </Modal>
  );
}

// ── Remove ──────────────────────────────────────────────────────────────────

export function RemoveSampleDataDialog({
  appKey,
  kind = 'app',
  onClose,
  onRemoved,
}: {
  appKey: string;
  kind?: SampleOwnerKind;
  onClose: () => void;
  onRemoved: (result: { removed: number; kept: number }) => void;
}) {
  const queryClient = useQueryClient();
  const { data: bootstrap } = useSuspenseQuery(bootstrapQuery());
  const install = useInstallId();
  const status = useQuery(sampleDataQuery(appKey, kind, install));
  const overview = useQuery({ ...appOverviewQuery(appKey, install), enabled: kind === 'app' });
  const plan = useQuery(sampleRemovePlanQuery(appKey, kind, install));
  const [keepChanged, setKeepChanged] = useState(true);

  const remove = useMutation({
    mutationFn: () => removeSampleData(appKey, keepChanged, kind, install),
    onSuccess: async (result) => {
      await refreshSampleData(queryClient, appKey, kind);
      // The app's pages show these rows.
      await queryClient.invalidateQueries({ queryKey: ['bootstrap'] });
      // The dialog stays while there is something to say: that the rest goes by itself, or which records stayed and why.
      if (!result.later && (result.stayed ?? []).length === 0) onRemoved(result);
    },
  });

  /**
   * A table by the page that shows it, else by its name. A page names its
   * table with the schema (`public.pos_menu_items`); the app's list does not.
   */
  const tableLabel = (ref: string): { text: string; mono: boolean } => {
    const table = realName(overview.data, ref);
    const connectionId = overview.data?.connection?.id ?? null;
    const item = [...flattenNav(bootstrap.nav), ...hiddenPagesOf(bootstrap)].find(
      (candidate) =>
        (candidate.connectionId ?? null) === connectionId &&
        (candidate.sourceTable === table || (candidate.sourceTable ?? '').endsWith(`.${table}`)),
    );
    return item === undefined ? { text: table, mono: true } : { text: t(item.labelKey, item.fallback), mono: false };
  };

  const data = plan.data;
  const later = remove.data?.later === true;
  const stayed = later ? [] : (remove.data?.stayed ?? []);
  const done = later || stayed.length > 0;
  const close = () => (stayed.length > 0 && remove.data !== undefined ? onRemoved(remove.data) : onClose());
  const fmt = formatters();
  const changedNames = (data?.changed ?? []).map((row) => row.title ?? row.label ?? tableLabel(row.ref).text);
  const loaded = status.data;

  return (
    <Modal
      open
      onOpenChange={(next) => {
        if (!next && !remove.isPending) close();
      }}
    >
      <ModalHeader
        icon={<Eraser />}
        title={t('studio:sampleData.remove', 'Remove sample data')}
        subtitle={
          loaded === undefined || !loaded.loaded
            ? undefined
            : loaded.addedAt === null
              ? t('studio:sampleData.records', '{count, plural, one {# record} other {# records}}', { count: loaded.total })
              : t(
                  'studio:sampleData.removeSubtitle',
                  '{count, plural, one {# record added on {date}} other {# records added on {date}}}',
                  { count: loaded.total, date: fmt.date(loaded.addedAt, 'medium') },
                )
        }
        closeLabel={t('studio:sampleData.close', 'Close')}
      />
      <ModalBody>
        {later ? (
          <Alert role="status" tone="info" title={t('studio:sampleData.laterTitle', 'The rest goes by itself')}>
            {t(
              'studio:sampleData.laterBody',
              'Adminium is still writing records of this sample data. It removes what is left as soon as it has finished, usually within a few minutes.',
            )}
          </Alert>
        ) : stayed.length > 0 && remove.data !== undefined ? (
          <StayedRecords result={remove.data} stayed={stayed} tableLabel={(ref) => tableLabel(ref).text} />
        ) : (
          <div className="flex flex-col gap-3.5">
            <p className="text-[13px] leading-[1.55] text-fg-muted">
              {t(
                'studio:sampleData.removeBody',
                'Adminium kept a list of every record it added, so it takes out exactly those.',
              )}
            </p>
            {plan.isPending ? (
              <div className="flex justify-center py-4">
                <Spinner />
              </div>
            ) : null}
            {plan.error === null ? null : (
              <Alert tone="danger" title={t('studio:sampleData.planFailed', 'What would be removed could not be read')}>
                {plan.error.message}
              </Alert>
            )}
            {data === undefined ? null : (
              <>
                <div className="overflow-hidden rounded-[12px] border border-border" data-testid="sample-remove-tables">
                  <div className="bg-surface-2 px-3.5 py-[9px] text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-fg-subtle">
                    {t('studio:sampleData.removes', 'Removes')}
                  </div>
                  <ul>
                    {data.tables.map((table) => {
                      const label = tableLabel(table.ref);
                      return (
                        <li key={table.ref} className="flex items-center gap-3 border-t border-border px-3.5 py-[9px]">
                          {label.mono ? (
                            <MonoText className="min-w-0 flex-1 truncate text-[12.5px] text-fg-muted">{label.text}</MonoText>
                          ) : (
                            <span className="min-w-0 flex-1 text-[12.5px] text-fg-muted">{label.text}</span>
                          )}
                          <MonoText className="text-[12.5px] font-bold">{table.count}</MonoText>
                        </li>
                      );
                    })}
                  </ul>
                </div>
                {data.tried === undefined || data.tried.length === 0 ? null : (
                  <p className="text-[12.5px] leading-[1.5] text-fg-muted" data-testid="sample-remove-tried">
                    {t(
                      'studio:sampleData.tried',
                      '{count, plural, one {# of them was made trying out payments: {names}.} other {# of them were made trying out payments: {names}.}}',
                      { count: data.tried.length, names: fmt.list(data.tried.map((row) => row.title)) },
                    )}
                  </p>
                )}
                {data.moving === true ? (
                  <Alert role="status" tone="info" title={t('studio:sampleData.movingTitle', 'Adminium is still at work on it')}>
                    {t(
                      'studio:sampleData.movingBody',
                      'It is still writing records of this sample data, so what stays cannot be listed yet. Sample records you changed, and those your own records use, stay in any case.',
                    )}
                  </Alert>
                ) : null}
                {data.kept.length === 0 ? null : (
                  <div className="overflow-hidden rounded-[12px] border border-border" data-testid="sample-remove-kept">
                    <div className="bg-pos-soft px-3.5 py-[9px] text-[10.5px] font-extrabold uppercase tracking-[0.06em] text-pos">
                      {t('studio:sampleData.kept', 'Kept')}
                    </div>
                    <ul>
                      {data.kept.map((row) => (
                        <li
                          key={`${row.ref}:${row.label ?? ''}:${row.title ?? ''}`}
                          className="flex items-start gap-2.5 border-t border-border px-3.5 py-2.5"
                        >
                          <ShieldCheck aria-hidden className="mt-px size-[15px] shrink-0 text-pos" />
                          <span className="text-[12.5px] leading-[1.5] text-fg-muted">
                            <span className="font-bold text-fg">{row.title ?? row.label ?? tableLabel(row.ref).text}</span>
                            {' — '}
                            {t(
                              'studio:sampleData.usedBy',
                              '{count, plural, one {used by # of your own records} other {used by # of your own records}}',
                              { count: row.usedBy },
                            )}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
                {data.changed.length === 0 ? null : (
                  <label className="flex cursor-pointer items-start gap-[11px] rounded-[12px] border border-border px-[15px] py-[13px]">
                    <Checkbox checked={keepChanged} onCheckedChange={(next) => setKeepChanged(next === true)} />
                    <span>
                      <span className="block text-[12.5px] font-bold">
                        {t('studio:sampleData.keepChanged', 'Keep the ones I changed')}
                      </span>
                      <span className="mt-0.5 block text-[11.5px] leading-[1.45] text-fg-subtle">
                        {t(
                          'studio:sampleData.changedList',
                          '{count, plural, one {# record that was changed, or added while payments were tried out: {names}.} other {# records that were changed, or added while payments were tried out: {names}.}}',
                          { count: data.changed.length, names: fmt.list(changedNames.slice(0, 6)) },
                        )}
                      </span>
                    </span>
                  </label>
                )}
              </>
            )}
            {remove.error === null ? null : (
              <Alert role="alert" tone="danger" title={t('studio:sampleData.removeFailed', 'The sample data was not removed')}>
                {remove.error.message}
              </Alert>
            )}
          </div>
        )}
      </ModalBody>
      <ModalFooter>
        <Button variant="ghost" disabled={remove.isPending} onClick={close}>
          {done ? t('studio:sampleData.close', 'Close') : t('studio:sampleData.cancel', 'Cancel')}
        </Button>
        {done ? null : (
          <Button variant="destructive" disabled={data === undefined || remove.isPending} onClick={() => remove.mutate()}>
            {remove.isPending ? <Spinner size="sm" /> : <Eraser aria-hidden className="size-[15px]" />}
            {t('studio:sampleData.removeConfirm', 'Remove')}
          </Button>
        )}
      </ModalFooter>
    </Modal>
  );
}

/** What a removal left, and why: something may have been written between the look and the removal, so this is said after it. */
function StayedRecords({ result, stayed, tableLabel }: { result: SampleRemoved; stayed: NonNullable<SampleRemoved['stayed']>; tableLabel: (ref: string) => string }) {
  const why = (row: (typeof stayed)[number]): string => {
    if (row.why === 'used') {
      return t('studio:sampleData.usedBy', '{count, plural, one {used by # of your own records} other {used by # of your own records}}', { count: row.usedBy ?? 1 });
    }
    if (row.why === 'linked') return t('studio:sampleData.stayedLinked', 'belongs to a record that stays');
    return (row.columns ?? []).length === 0
      ? t('studio:sampleData.stayedTyped', 'added while payments were tried out')
      : t('studio:sampleData.stayedChanged', 'changed since it was added: {columns}', { columns: formatters().list(row.columns ?? []) });
  };
  return (
    <div className="flex flex-col gap-3.5" data-testid="sample-stayed">
      <p role="status" className="text-[13px] leading-[1.55] text-fg-muted">
        {t('studio:sampleData.stayedBody', '{count, plural, one {The rest of the sample data is gone. # record stayed:} other {The rest of the sample data is gone. # records stayed:}}', { count: result.kept })}
      </p>
      <ul className="overflow-hidden rounded-[12px] border border-border">
        {stayed.map((row, index) => (
          <li key={index} className="flex items-start gap-2.5 border-t border-border px-3.5 py-2.5 first:border-t-0">
            <ShieldCheck aria-hidden className="mt-px size-[15px] shrink-0 text-pos" />
            <span className="min-w-0 break-words text-[12.5px] leading-[1.5] text-fg-muted">
              <span className="font-bold text-fg">{row.title ?? row.label ?? tableLabel(row.ref)}</span>
              {' — '}
              {why(row)}
            </span>
          </li>
        ))}
      </ul>
      {result.kept > stayed.length ? (
        <p className="text-[12.5px] text-fg-subtle">{t('studio:sampleData.stayedMore', '{count, plural, one {And # more.} other {And # more.}}', { count: result.kept - stayed.length })}</p>
      ) : null}
    </div>
  );
}

// ── The banner on the app's own pages ───────────────────────────────────────

/**
 * "Sample data is loaded — Remove it" (the comp's sidebar view). Rendered
 * outside the Studio routes that usually load the console's messages, so it
 * waits for them itself.
 */
export function SampleDataBanner({ appKey, kind = 'app' }: { appKey: string; kind?: SampleOwnerKind }) {
  use(studioMessagesReady());
  const install = useInstallId();
  const status = useQuery(sampleDataQuery(appKey, kind, install));
  const [removing, setRemoving] = useState(false);
  const dialog = removing ? <RemoveSampleDataDialog appKey={appKey} kind={kind} onClose={() => setRemoving(false)} onRemoved={() => setRemoving(false)} /> : null;
  // Gone, and the dialog may still be saying what stayed.
  if (status.data?.loaded !== true) return dialog;
  return (
    <div
      data-testid="app-sample-banner"
      className={SAMPLE_BANNER_FRAME}
    >
      <Sprout aria-hidden className="size-[15px] shrink-0 text-accent" />
      <span className="min-w-[150px] flex-1 text-[12.5px] font-semibold text-fg">
        {t('studio:sampleData.banner', 'Sample data is loaded')}
      </span>
      <button
        type="button"
        className="cursor-pointer border-none bg-transparent text-[12.5px] font-bold text-accent"
        onClick={() => setRemoving(true)}
      >
        {t('studio:sampleData.bannerRemove', 'Remove it')}
      </button>
      {dialog}
    </div>
  );
}
