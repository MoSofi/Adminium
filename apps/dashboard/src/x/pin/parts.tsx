// SPDX-License-Identifier: MIT
/** What the screens of a shared tablet are made of: the head, the strip of the line, the 20 seconds, the digits, a face. */
import { useEffect, useRef, type ReactNode } from 'react';
import { useT } from '@adminium/i18n/react';
import { ArrowLeft, ArrowRight, ClipboardCheck, Coffee, CornerDownLeft, Delete, LogIn, LogOut, RefreshCw, TriangleAlert, WifiOff, type LucideIcon } from 'lucide-react';

import type { XBusiness } from '../api.js';
import { Icon } from '../parts.js';
import { monogram } from '../Shell.js';
import type { PinAct } from './api.js';

/** `wait`: the server is there, and what stands behind the tablet is not just now (it is being updated). */
export type Line = 'on' | 'off' | 'wait' | 'sending';
/** What the strip may say. `held`: only that something is kept, on a tablet that is ended or switched off. `left`: all is well but for some the server did not take yet. `stuck`: "one moment" went on too long. */
type Says = Line | 'held' | 'left' | 'stuck';

export function Brand({ business, place }: { business: XBusiness; place: string | null }): ReactNode {
  const mark = monogram(business.name);
  return (
    <div className="x-pin-brand">
      {business.hasLogo ? <img src="/x/api/logo" alt="" /> : mark === '' ? null : <span className="x-pin-mark" aria-hidden="true" dir="ltr">{mark}</span>}
      <b>
        <bdi>{business.name}</bdi>
        {place === null ? null : (
          <>
            {business.name === '' ? null : <span aria-hidden="true"> · </span>}
            <bdi>{place}</bdi>
          </>
        )}
      </b>
    </div>
  );
}

/** Calm, with nothing to press: the taps are safe. */
export function Strip({ line, kept }: { line: Says; kept: number }): ReactNode {
  const t = useT();
  if (line === 'on' || (line === 'sending' && kept === 0)) return null;
  return (
    <div className="x-pin-strip" data-line={line} role="status">
      <Icon of={line === 'off' ? WifiOff : line === 'held' || line === 'left' ? ClipboardCheck : line === 'stuck' ? TriangleAlert : RefreshCw} size={26} />
      {line !== 'sending' ? (
        <>
          <span>
            {line === 'left' ? (
              t('xPin:line.left', 'Some taps could not be handed in yet. They go later by themselves.')
            ) : (
              <>
                {line === 'held' ? null : <b>{line === 'off' ? t('xPin:line.off', 'No connection.') : line === 'stuck' ? t('xPin:line.stuck', 'This tablet is not working just now. Tell your lead.') : t('xPin:line.wait', 'One moment.')}</b>} {t('xPin:line.kept', 'Taps are kept here.')}
              </>
            )}
          </span>
          {kept === 0 ? null : <b>{t('xPin:line.count', '{n} kept', { n: kept })}</b>}
        </>
      ) : (
        <b>{t('xPin:line.sending', 'Sending {n}', { n: kept })}</b>
      )}
    </div>
  );
}

/** The line that runs out, and what happens when it has. Any touch starts it again. */
export function RunsOut({ ms, touched, onOver }: { ms: number; touched: number; onOver: () => void }): ReactNode {
  const t = useT();
  const over = useRef(onOver);
  over.current = onOver;
  useEffect(() => {
    const timer = setTimeout(() => over.current(), ms);
    return () => clearTimeout(timer);
  }, [ms, touched]);
  return (
    <footer className="x-pin-time">
      <span key={touched} role="timer" aria-label={t('xPin:time.label', 'Closes by itself. Any touch starts it again.')} style={{ '--pin-time': `${String(ms)}ms` }} />
    </footer>
  );
}

/** One of four quiet colours, always the same for a name. */
export function Face({ name, size }: { name: string; size: number }): ReactNode {
  const tone = [...name].reduce((sum, char) => sum + char.codePointAt(0)!, 0) % 4;
  return (
    <span className="x-pin-face" data-tone={tone} aria-hidden="true" dir="ltr" style={{ '--pin-face': `${String(size)}px` }}>
      {monogram(name)}
    </span>
  );
}

export function NotYou({ onClick }: { onClick: () => void }): ReactNode {
  const t = useT();
  return (
    <button type="button" className="x-pin-button" onClick={onClick}>
      <Icon of={ArrowLeft} size={26} />
      <span>{t('xPin:pin.notYou', 'Not you?')}</span>
    </button>
  );
}

/** Digits by touch, or by the keyboard of whoever has one. */
export function Pad({ busy, onDigit, onDelete, onNext }: { busy: boolean; onDigit: (digit: string) => void; onDelete: () => void; onNext?: (() => void) | undefined }): ReactNode {
  const t = useT();
  const latest = useRef({ busy, onDigit, onDelete, onNext });
  latest.current = { busy, onDigit, onDelete, onNext };
  useEffect(() => {
    const typed = (event: KeyboardEvent): void => {
      const now = latest.current;
      if (now.busy || event.ctrlKey || event.metaKey || event.altKey) return;
      if (/^\d$/.test(event.key)) now.onDigit(event.key);
      else if (event.key === 'Backspace') now.onDelete();
      else if (event.key === 'Enter' && now.onNext !== undefined && !(event.target instanceof HTMLButtonElement)) now.onNext();
    };
    window.addEventListener('keydown', typed);
    return () => window.removeEventListener('keydown', typed);
  }, []);
  const digit = (one: string): ReactNode => (
    <button key={one} type="button" className="x-pin-digit" disabled={busy} onClick={() => onDigit(one)}>
      {one}
    </button>
  );
  return (
    <div className="x-pin-pad" dir="ltr" role="group" aria-label={t('xPin:pad.label', 'Digits')}>
      {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(digit)}
      {onNext === undefined ? (
        <span />
      ) : (
        <button type="button" className="x-pin-digit x-pin-word" data-main="" disabled={busy} onClick={onNext}>
          <Icon of={ArrowRight} size={30} />
          {t('xPin:pad.next', 'Next')}
        </button>
      )}
      {digit('0')}
      <button type="button" className="x-pin-digit x-pin-word" disabled={busy} onClick={onDelete}>
        <Icon of={Delete} size={30} />
        {t('xPin:pad.delete', 'Delete')}
      </button>
    </div>
  );
}

/** The boxes: a PIN as dots, a code or a number as its digits. */
export function Boxes({ typed, length, open }: { typed: string; length: number; open: boolean }): ReactNode {
  const t = useT();
  return (
    <div className="x-pin-boxes" data-long={length > 4 ? '' : undefined} dir="ltr" role="status" aria-label={t('xPin:pin.digit', 'Digit {i} of {n}', { i: Math.min(typed.length + 1, length), n: length })}>
      {Array.from({ length }, (_, i) => (
        <span key={i} data-now={i === typed.length ? '' : undefined}>
          {i < typed.length ? open ? typed[i] : <i /> : null}
        </span>
      ))}
    </div>
  );
}

const ICONS: Record<NonNullable<PinAct['icon']>, LucideIcon> = { in: LogIn, break: Coffee, back: CornerDownLeft, out: LogOut };

export function ActButton({ act, look, busy, onClick }: { act: PinAct; look: 'only' | 'big' | 'small'; busy: boolean; onClick: () => void }): ReactNode {
  return (
    <button type="button" className="x-pin-button" data-look={look} data-act={act.id} disabled={busy} onClick={onClick}>
      {act.icon === null ? null : <Icon of={ICONS[act.icon]} size={look === 'small' ? 28 : 42} />}
      <span>
        {act.label}
        {act.hint === null ? null : <small>{act.hint}</small>}
      </span>
    </button>
  );
}
