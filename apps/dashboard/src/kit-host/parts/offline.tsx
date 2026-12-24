// SPDX-License-Identifier: MIT
/**
 * What a screen says of itself while it works without a signal: since when its
 * rows are, that nothing is kept on this phone, that a newer version is here,
 * and the saves that wait to be sent, with a list of them.
 *
 * The queue is the app's own (`openQueue` of `@adminiumjs/app-kit/offline`):
 * the part reads it and presses its buttons, and sends nothing itself. A save
 * is described in the app's words; the time it was made is always shown, so
 * that nobody takes this morning's for one made just now.
 *
 * A save leaves the phone unsent only in two presses, and never while it is on
 * its way.
 */
import { useMaybeT } from '@adminium/i18n/react';
import { useEffect, useId, useReducer, useState, type ReactNode } from 'react';

import type { KitMounted, OfflineLine, OfflineProps } from '../contract.js';
import { mountReact } from '../root.js';

import './offline.css';

/** "09:12", with the day when it was another one. */
function timeOf(at: Date, locale: string, now: Date): string {
  const today = at.toDateString() === now.toDateString();
  return new Intl.DateTimeFormat(locale, { hour: '2-digit', minute: '2-digit', ...(today ? {} : { day: 'numeric', month: 'short' }) }).format(at);
}

function Line({ line, props, old }: { line: OfflineLine; props: OfflineProps; old: boolean }): ReactNode {
  const t = useMaybeT();
  const [sure, setSure] = useState(false);
  const { queue, locale } = props;
  const refused = line.state === 'refused';
  const sending = line.state === 'sending';
  const why = line.refusal === null ? '' : (props.refusal?.(line) ?? line.refusal.message);
  return (
    <li className="adm-kit-offline-line" data-state={old ? 'old' : line.state} data-testid="kit-offline-line">
      <p className="adm-kit-offline-what">{props.describe?.(line) ?? line.kind}</p>
      <p className="adm-kit-offline-when">{t('addOns:offline.made', 'Made {time}', { time: timeOf(new Date(line.madeAt), locale, new Date()) })}</p>
      <p className="adm-kit-offline-state">
        {refused
          ? t('addOns:offline.refused', 'Not accepted: {reason}', { reason: why })
          : old
            ? t('addOns:offline.old', 'It is some days old, so it is not sent by itself.')
            : sending
              ? t('addOns:offline.sending', 'Being sent now')
              : t('addOns:offline.waits', 'Goes by itself when there is a signal')}
      </p>
      {sending || queue === undefined ? null : sure ? (
        <div className="adm-kit-offline-actions" role="group" aria-label={t('addOns:offline.sure', 'Take it off this phone? It is not sent.')}>
          <span>{t('addOns:offline.sure', 'Take it off this phone? It is not sent.')}</span>
          <button type="button" className="adm-kit-offline-button adm-kit-offline-danger" onClick={() => void queue.remove(line.id)}>
            {t('addOns:offline.takeOff', 'Take it off')}
          </button>
          <button type="button" className="adm-kit-offline-button" onClick={() => setSure(false)}>
            {t('addOns:offline.keep', 'Keep it')}
          </button>
        </div>
      ) : (
        <div className="adm-kit-offline-actions">
          {refused && props.onTell !== undefined ? (
            <button type="button" className="adm-kit-offline-button adm-kit-offline-main" onClick={() => props.onTell?.(line)}>
              {t('addOns:offline.tell', 'Tell the office')}
            </button>
          ) : null}
          {old ? (
            <button type="button" className="adm-kit-offline-button adm-kit-offline-main" onClick={() => void queue.sendOld(line.id)}>
              {t('addOns:offline.sendOld', 'Send it anyway')}
            </button>
          ) : null}
          <button type="button" className="adm-kit-offline-button" onClick={() => setSure(true)}>
            {t('addOns:offline.takeOff', 'Take it off')}
          </button>
        </div>
      )}
    </li>
  );
}

function OfflineBar({ props }: { props: OfflineProps }): ReactNode {
  const t = useMaybeT();
  const listId = useId();
  const { queue, locale, asOf } = props;
  const [, again] = useReducer((count: number) => count + 1, 0);
  const [open, setOpen] = useState(false);
  useEffect(() => queue?.subscribe(again), [queue]);

  const lines = (queue?.lines() ?? []).filter((line) => !line.quiet && line.state !== 'sent');
  const refused = lines.filter((line) => line.state === 'refused').length;
  const waiting = lines.length - refused;
  const nothingKept = props.keeps === false || queue?.kept() === 'memory';
  const newer = props.newer === true;
  if (lines.length === 0 && !nothingKept && !newer && (asOf === undefined || asOf === null)) return null;

  return (
    <section className="adm-kit-offline" aria-label={t('addOns:offline.name', 'Without a signal')} data-testid="kit-offline">
      {nothingKept ? (
        <p role="alert" className="adm-kit-offline-red" data-testid="kit-offline-nothing">
          <strong>{t('addOns:offline.nothing', 'Nothing is kept on this phone now.')}</strong>{' '}
          {queue?.kept() === 'memory'
            ? t('addOns:offline.memory', 'What you save without a signal is lost when this page is closed.')
            : t('addOns:offline.nothingMore', 'Without a signal this page will not open here.')}
        </p>
      ) : null}
      {asOf === undefined || asOf === null ? null : (
        <p role="status" className="adm-kit-offline-as-of" data-testid="kit-offline-as-of">
          {t('addOns:offline.asOf', 'No answer from the server. You see it as of {time}.', { time: timeOf(asOf, locale, new Date()) })}
        </p>
      )}
      {newer ? (
        <p role="status" className="adm-kit-offline-newer" data-testid="kit-offline-newer">
          <span>{waiting > 0 ? t('addOns:offline.newerWaits', 'A newer version of this page opens once everything is sent.') : t('addOns:offline.newer', 'A newer version of this page is here.')}</span>
          {waiting > 0 ? null : (
            <button type="button" className="adm-kit-offline-button" onClick={() => (props.onNewer ?? (() => window.location.reload()))()}>
              {t('addOns:offline.openNewer', 'Open it')}
            </button>
          )}
        </p>
      ) : null}
      {lines.length === 0 ? null : (
        <>
          <button type="button" className="adm-kit-offline-toggle" aria-expanded={open} aria-controls={listId} onClick={() => setOpen(!open)} data-testid="kit-offline-toggle">
            <span>{t('addOns:offline.count', '{count, plural, =0 {Nothing is waiting to be sent} one {# save is waiting to be sent} other {# saves are waiting to be sent}}', { count: waiting })}</span>
            {refused === 0 ? null : <span className="adm-kit-offline-red-text">{t('addOns:offline.countRefused', '{count, plural, one {# was not accepted} other {# were not accepted}}', { count: refused })}</span>}
          </button>
          <div id={listId} hidden={!open}>
            <h3 className="adm-kit-offline-title">{t('addOns:offline.title', 'Waiting to be sent')}</h3>
            <ul>
              {lines.map((line) => (
                <Line key={line.id} line={line} props={props} old={line.state === 'waiting' && queue?.isOld(line) === true} />
              ))}
            </ul>
          </div>
        </>
      )}
    </section>
  );
}

export default function mountOffline(element: Element, props: OfflineProps): Promise<KitMounted<OfflineProps>> {
  return mountReact<OfflineProps>('offline', element, props, (now) => <OfflineBar props={now} />);
}
