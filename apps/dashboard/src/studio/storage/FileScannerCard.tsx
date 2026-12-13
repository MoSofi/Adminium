// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Settings → Storage → File scanning: where the owner's ClamAV listens, what
 * it last answered, and a Test that sends the standard anti-virus test file.
 *
 * What it changes, said on the card: a file people send (a form's file, a
 * guest's file for an app, a mail's attachment) is handed to it before it is
 * kept. What it finds is not kept. While it does not answer, files are kept
 * as "not scanned": a download only, never shown. Adminium never installs or
 * runs ClamAV; the owner does.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { getFormatters } from '@adminium/i18n';
import { Alert, Button, Card, CardBody, CardHeader, FormField, IconTile, Input, Select, StatusPill } from '@adminium/ui';

import { getI18nInstance, t } from '../../i18n/t.js';
import { OffByOperatorNote, offByOperatorText } from '../../settings/OffByOperator.js';
import { messageFromError } from './storageApi.js';
import {
  CLAMD_PORT,
  SCANNER_QUERY_KEY,
  draftFromView,
  removeScanner,
  saveScanner,
  scannerHealthQuery,
  scannerQuery,
  settingFromDraft,
  testScanner,
  timeoutFromDraft,
  type ScannerCheck,
  type ScannerDraft,
  type ScannerFailure,
  type ScannerHealth,
  type ScannerView,
} from './scannerApi.js';

/** Why the scanner gave no answer, in words an owner can act on. */
export function scannerFailureText(reason: ScannerFailure): string {
  switch (reason) {
    case 'refused':
      return t('studio:storage.scanner.failure.refused', 'Nothing is listening there. Check that clamd is running and listens on that host and port.');
    case 'no-socket':
      return t('studio:storage.scanner.failure.noSocket', 'There is no socket at that path, or Adminium may not open it. Check LocalSocket in clamd.conf and who may read it.');
    case 'timeout':
      return t('studio:storage.scanner.failure.timeout', 'It did not answer in time.');
    case 'too-big':
      return t('studio:storage.scanner.failure.tooBig', 'The file was larger than clamd takes (StreamMaxLength in clamd.conf).');
    case 'closed':
      return t('studio:storage.scanner.failure.closed', 'It closed the connection without an answer.');
    case 'not-clamd':
      return t('studio:storage.scanner.failure.notClamd', 'What answered there is not clamd.');
    case 'network-policy':
      return t('studio:storage.scanner.failure.networkPolicy', 'This installation may not call that host.');
    case 'unreachable':
      return t('studio:storage.scanner.failure.unreachable', 'Nothing answering as clamd was found there. Check the address, and that clamd is running.');
    default:
      return t('studio:storage.scanner.failure.error', 'clamd answered with an error. Its own log says why.');
  }
}

function checkedAtText(at: number): string {
  return getFormatters(getI18nInstance()?.language ?? 'en-US').date(at, 'medium');
}

function HealthPill({ health, set }: { health: ScannerHealth | null; set: boolean }) {
  if (set && health === null) {
    return (
      <StatusPill status="checking" tone="neutral" data-testid="studio-storage-scanner-state">
        {t('studio:storage.scanner.state.checking', 'Checking…')}
      </StatusPill>
    );
  }
  const state = set ? (health?.state ?? 'off') : 'off';
  return (
    <StatusPill status={state} tone={state === 'ok' ? 'pos' : state === 'down' ? 'danger' : 'neutral'} data-testid="studio-storage-scanner-state">
      {state === 'ok'
        ? t('studio:storage.scanner.state.ok', 'Answering')
        : state === 'down'
          ? t('studio:storage.scanner.state.down', 'Not answering')
          : t('studio:storage.scanner.state.off', 'Not set up')}
    </StatusPill>
  );
}

function CheckResult({ check }: { check: ScannerCheck }) {
  if (check.ok) {
    return (
      <Alert
        tone="pos"
        role="status"
        data-testid="studio-storage-scanner-check"
        title={t('studio:storage.scanner.check.okTitle', 'It works')}
        body={t('studio:storage.scanner.check.okBody', '{version} found the standard test file, as it should.', { version: check.version ?? 'ClamAV' })}
      />
    );
  }
  if (check.detects === false) {
    return (
      <Alert
        tone="warn"
        role="status"
        data-testid="studio-storage-scanner-check"
        title={t('studio:storage.scanner.check.missedTitle', 'It answers, but found nothing')}
        body={t('studio:storage.scanner.check.missedBody', 'It did not find the standard test file, which every scanner is built to find. Check that its signatures are loaded and up to date (freshclam).')}
      />
    );
  }
  return (
    <Alert
      tone="danger"
      role="status"
      data-testid="studio-storage-scanner-check"
      title={t('studio:storage.scanner.check.downTitle', 'It did not answer')}
      body={check.reason === null ? t('studio:storage.scanner.check.none', 'No scanner is set up.') : scannerFailureText(check.reason)}
    />
  );
}

export function FileScannerCard() {
  const client = useQueryClient();
  const view = useQuery(scannerQuery());
  // Asked apart from the view, so the card is drawn at once with the last answer kept, and this fills it in.
  const live = useQuery(scannerHealthQuery(view.isSuccess && view.data.setting !== null));
  const [draft, setDraft] = useState<ScannerDraft | null>(null);
  const [check, setCheck] = useState<ScannerCheck | null>(null);
  const [error, setError] = useState<string | null>(null);

  const settled = async (next: ScannerView): Promise<void> => {
    client.setQueryData(SCANNER_QUERY_KEY, next);
    setDraft(null);
    setError(null);
    await client.invalidateQueries({ queryKey: SCANNER_QUERY_KEY });
  };
  // A save where nothing answered as clamd: the same words as a Test of it.
  const unreachable = (raised: unknown): boolean => (raised as { details?: { reason?: unknown } } | null)?.details?.reason === 'unreachable';
  const failed = (raised: unknown): void => setError(offByOperatorText(raised) ?? (unreachable(raised) ? scannerFailureText('unreachable') : messageFromError(raised)));

  const save = useMutation({
    mutationFn: async (next: ScannerDraft) => saveScanner(settingFromDraft(next)!, timeoutFromDraft(next)!),
    onSuccess: settled,
    onError: failed,
  });
  const remove = useMutation({ mutationFn: removeScanner, onSuccess: settled, onError: failed });
  const test = useMutation({
    mutationFn: async (fromDraft: ScannerDraft | null) => testScanner(fromDraft === null ? undefined : (settingFromDraft(fromDraft) ?? undefined)),
    onSuccess: async (result) => {
      setCheck(result);
      setError(null);
      await client.invalidateQueries({ queryKey: SCANNER_QUERY_KEY });
    },
    onError: failed,
  });

  if (!view.isSuccess) return null;
  const shown = view.data;
  const health = live.data ?? shown.health;
  const busy = save.isPending || remove.isPending || test.isPending;
  const patch = (next: Partial<ScannerDraft>): void => setDraft((current) => (current === null ? current : { ...current, ...next }));
  const offReason = t('studio:storage.scanner.offByOperator', 'The operator has switched the malware scanner off for this installation.');

  return (
    <Card padded={false} data-testid="studio-storage-scanner">
      <CardHeader className="flex items-start gap-3">
        <IconTile tone="accent" size="md" icon={<ShieldCheck />} />
        <div className="min-w-0 flex-1">
          <h2 className="flex flex-wrap items-center gap-2 text-section text-fg">
            {t('studio:storage.scanner.title', 'File scanning')}
            <HealthPill health={health} set={shown.setting !== null} />
          </h2>
          <p className="text-body-sm text-fg-muted">
            {t(
              'studio:storage.scanner.subtitle',
              'Files people send (a form’s file, a guest’s file for an app, a mail’s attachment) are handed to your ClamAV before they are kept. What it finds is not kept. While it does not answer, files are kept as not scanned: a download only, never shown.',
            )}
          </p>
        </div>
      </CardHeader>
      <CardBody className="flex flex-col gap-3">
        {!shown.allowed ? <OffByOperatorNote id="studio-storage-scanner-off" reason={offReason} /> : null}

        {shown.toldAt !== null ? (
          <Alert
            tone="warn"
            role="status"
            data-testid="studio-storage-scanner-unscanned"
            title={t('studio:storage.scanner.unscannedTitle', 'Files are being kept without a scan')}
            body={t('studio:storage.scanner.unscannedBody', 'Since {at}, the scanner has not answered. Files kept meanwhile are a download only. Test it once it is running again.', { at: checkedAtText(shown.toldAt) })}
          />
        ) : null}

        {shown.unscannable.count > 0 ? (
          <Alert
            tone="warn"
            role="status"
            data-testid="studio-storage-scanner-skipped"
            title={t('studio:storage.scanner.skippedTitle', '{count, plural, one {# file could not be scanned} other {# files could not be scanned}}', { count: shown.unscannable.count })}
            body={t('studio:storage.scanner.skippedBody', 'The scanner gave no answer for them, three times each, so they were passed over. They stay a download only, never shown: {names}.', {
              names: new Intl.ListFormat(getI18nInstance()?.language ?? 'en-US', { type: 'conjunction' }).format(shown.unscannable.files.map((file) => file.name)),
            })}
          />
        ) : null}

        {error !== null ? <Alert tone="danger" role="alert" data-testid="studio-storage-scanner-error" title={error} /> : null}

        {draft === null ? (
          <>
            {shown.setting !== null ? (
              <p className="text-body-sm text-fg-muted" data-testid="studio-storage-scanner-where">
                <span className="font-mono">{shown.setting.via === 'socket' ? shown.setting.path : `${shown.setting.host}:${String(shown.setting.port)}`}</span>
                {health === null || health.version === null ? null : (
                  <>
                    {' · '}
                    {health.version}
                  </>
                )}
                {health === null || health.reason === null ? null : (
                  <>
                    {' · '}
                    {scannerFailureText(health.reason)}
                  </>
                )}
              </p>
            ) : (
              <p className="text-body-sm text-fg-muted">
                {t('studio:storage.scanner.none', 'None set up: files are kept after their type is checked, and nothing more.')}
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" disabled={!shown.allowed || busy} onClick={() => setDraft(draftFromView(shown))} data-testid="studio-storage-scanner-edit">
                {shown.setting === null ? t('studio:storage.scanner.setUp', 'Set up a scanner') : t('studio:storage.scanner.change', 'Change')}
              </Button>
              {shown.setting !== null ? (
                <>
                  <Button variant="ghost" disabled={!shown.allowed || busy} loading={test.isPending} onClick={() => test.mutate(null)} data-testid="studio-storage-scanner-test">
                    {t('studio:storage.scanner.test', 'Test')}
                  </Button>
                  <Button variant="ghost" disabled={busy} loading={remove.isPending} onClick={() => remove.mutate()} data-testid="studio-storage-scanner-remove">
                    {t('studio:storage.scanner.remove', 'Stop scanning')}
                  </Button>
                </>
              ) : null}
            </div>
          </>
        ) : (
          <div className="flex flex-col gap-3" data-testid="studio-storage-scanner-form">
            <FormField label={t('studio:storage.scanner.field.via', 'Where clamd listens')}>
              <Select value={draft.via} onChange={(event) => patch({ via: event.target.value as ScannerDraft['via'] })} data-testid="studio-storage-scanner-via">
                {shown.socketAllowed ? <option value="socket">{t('studio:storage.scanner.via.socket', 'A socket on this server')}</option> : null}
                <option value="host">{t('studio:storage.scanner.via.host', 'A host and port')}</option>
              </Select>
            </FormField>
            {draft.via === 'socket' ? (
              <FormField label={t('studio:storage.scanner.field.path', 'Socket')} helper={t('studio:storage.scanner.field.pathHelper', 'LocalSocket in clamd.conf.')}>
                <Input value={draft.path} placeholder="/run/clamav/clamd.ctl" onChange={(event) => patch({ path: event.target.value })} data-testid="studio-storage-scanner-path" />
              </FormField>
            ) : (
              <div className="grid gap-3 sm:grid-cols-[1fr_8rem]">
                <FormField label={t('studio:storage.scanner.field.host', 'Host')}>
                  <Input value={draft.host} placeholder="clamav.internal" onChange={(event) => patch({ host: event.target.value })} data-testid="studio-storage-scanner-host" />
                </FormField>
                <FormField label={t('studio:storage.scanner.field.port', 'Port')}>
                  <Input value={draft.port} inputMode="numeric" placeholder={String(CLAMD_PORT)} onChange={(event) => patch({ port: event.target.value })} data-testid="studio-storage-scanner-port" />
                </FormField>
              </div>
            )}
            <FormField label={t('studio:storage.scanner.field.timeout', 'Seconds a file may take')} helper={t('studio:storage.scanner.field.timeoutHelper', 'Past this, the file is kept as not scanned. From 5 to 300.')}>
              <Input value={draft.timeoutSeconds} inputMode="numeric" onChange={(event) => patch({ timeoutSeconds: event.target.value })} data-testid="studio-storage-scanner-timeout" />
            </FormField>
            <div className="flex flex-wrap gap-2">
              <Button
                variant="primary"
                disabled={busy || settingFromDraft(draft) === null || timeoutFromDraft(draft) === null}
                loading={save.isPending}
                onClick={() => save.mutate(draft)}
                data-testid="studio-storage-scanner-save"
              >
                {t('studio:storage.scanner.save', 'Save')}
              </Button>
              <Button variant="ghost" disabled={busy || settingFromDraft(draft) === null} loading={test.isPending} onClick={() => test.mutate(draft)} data-testid="studio-storage-scanner-test-draft">
                {t('studio:storage.scanner.test', 'Test')}
              </Button>
              <Button variant="ghost" disabled={busy} onClick={() => setDraft(null)}>
                {t('common.cancel', 'Cancel')}
              </Button>
            </div>
          </div>
        )}

        {check !== null ? <CheckResult check={check} /> : null}
      </CardBody>
    </Card>
  );
}
