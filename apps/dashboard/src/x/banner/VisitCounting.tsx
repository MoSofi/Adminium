// SPDX-License-Identifier: AGPL-3.0-only
/**
 * VISIT COUNTING, drawn: its own chunk, loaded by `./VisitCountingSlot.tsx` only when there is something to draw.
 * Every word is the server's (`@adminium/legal-kit`'s banner words, in the page's language); none is in a bundle.
 *
 *  - THE BANNER (frames 10a, 10b), docked at the foot of the window, never over the page: the title, then what is
 *    counted without asking, what a yes lets us do (built from the groups asked or told about at this place), how to
 *    change it, and the privacy notice. Accept all, Reject all and Choose, the same size and look: no is as easy as
 *    yes. Shown while a group asks this visitor first and was not answered.
 *  - THE CHOOSE SHEET (frame 11): each group with one sentence and a switch, none on until the visitor turns it on
 *    (a group already said yes to shows on); Save choices.
 *  - THE FOOTER (frames 12a, 12b): "Visit counting" wherever a measure beyond plain page views is on, or this browser
 *    holds an answer. It opens the panel: each group's answer ("Yes, since 8 Dec", "No"), "Don't measure my visits"
 *    (pressed while on), "Delete my history", and "Change each choice", which opens the sheet. Where a measure only
 *    tells the visitor, the line "We measure visits · How · Say no".
 *  - Each answer goes to `POST /x/choice`; "Delete my history" to `DELETE /x/consent/visit`. What was saved is said
 *    in one polite status line; a failure in an alert.
 *  - The measuring script (`./measure.ts`) is loaded on a site's page once this browser said yes to measuring and
 *    the server says its measures (width, time, scroll) or clicks count here; on a landing page, for its clicks only.
 *  - Right to left in Arabic: the page's language sets the direction of every part.
 *
 * The sheet and the panel are dialogs: focus moves to their title when they open, Escape and Close shut them, and
 * focus goes back to what opened them.
 */
import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';

import type { VisitBannerWords, VisitChoice, VisitGroup } from './visitChoice.js';
import './banner.css';

export interface VisitCountingProps {
  first: VisitChoice & { words: VisitBannerWords };
  door: string;
  /** A landing page's address: its clicks are sent with it. */
  page?: string | undefined;
  language: string;
  privacyNotice: string | null;
  onDocked?: ((docked: boolean) => void) | undefined;
  /** The shell's page, which docks the band under its scrolling part; null: the band is drawn at the foot, in view. */
  bandHost?: HTMLElement | null | undefined;
}

type Answer = Partial<Record<VisitGroup, 'yes' | 'no'>>;

/** "a, b and c" in the page's language. */
function listOf(items: readonly string[], language: string): string {
  try {
    return new Intl.ListFormat(language, { type: 'conjunction' }).format(items);
  } catch {
    return items.join(', ');
  }
}

function dayOf(at: number, language: string): string {
  try {
    return new Intl.DateTimeFormat(language, { day: 'numeric', month: 'short' }).format(at);
  } catch {
    return new Date(at).toISOString().slice(0, 10);
  }
}

/**
 * What a page's script measures here: nothing without a yes to measuring; on a site's page its measures and clicks,
 * on a landing page (named by its address) its clicks alone; nothing on any other page.
 */
export function measuresHere(choice: VisitChoice, door: string, page?: string): { sizes: boolean; clicks: boolean } | null {
  const site = door.startsWith('site:');
  const landing = door === 'pages' && page !== undefined && page !== '';
  if ((!site && !landing) || choice.said.measure !== 'yes' || choice.optOut) return null;
  const sizes = site && choice.decisions['measure'] === 'count';
  const clicks = choice.decisions['clicks'] === 'count';
  return sizes || clicks ? { sizes, clicks } : null;
}

export default function VisitCounting({ first, door, page, language, privacyNotice, onDocked, bandHost = null }: VisitCountingProps): ReactNode {
  const words = first.words;
  const [choice, setChoice] = useState<VisitChoice>(first);
  const [open, setOpen] = useState<'sheet' | 'panel' | null>(null);
  const [said, setSaid] = useState('');
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  const dir = language.toLowerCase().startsWith('ar') ? 'rtl' : 'ltr';
  const banner = choice.ask.length > 0 && !choice.optOut;
  const titleId = useId();

  useEffect(() => {
    onDocked?.(banner && bandHost !== null);
  }, [banner]);
  useEffect(() => () => onDocked?.(false), []);

  useEffect(() => {
    const what = measuresHere(choice, door, page);
    if (what !== null) void import('./measure.js').then(({ startMeasuring }) => startMeasuring(door, what, undefined, page));
  }, [choice.said.measure, choice.decisions['measure'], choice.decisions['clicks'], choice.optOut]);

  function close(): void {
    setOpen(null);
    opener.current?.focus();
  }

  function show(which: 'sheet' | 'panel', from: HTMLElement | null): void {
    if (open === null) opener.current = from;
    setOpen(which);
  }

  async function send(body: { groups?: Answer; optOut?: boolean }, after: string): Promise<boolean> {
    if (busy) return false;
    setBusy(true);
    setFailed(false);
    try {
      const response = await fetch('/x/choice', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { accept: 'application/json', 'content-type': 'application/json' },
        body: JSON.stringify({ door, ...body, language }),
      });
      if (!response.ok) {
        setFailed(true);
        return false;
      }
      const reply = (await response.json()) as Omit<VisitChoice, 'held' | 'since' | 'words' | 'awaitingLegalRead'>;
      const at = Date.now();
      setChoice((held) => {
        const since = { ...held.since };
        for (const group of Object.keys(body.groups ?? {}) as VisitGroup[]) {
          if (body.groups?.[group] === 'yes') since[group] ??= at;
          else delete since[group];
        }
        return { ...held, ...reply, held: true, since };
      });
      setSaid(after);
      return true;
    } catch {
      setFailed(true);
      return false;
    } finally {
      setBusy(false);
    }
  }

  const all = (answer: 'yes' | 'no'): Answer => Object.fromEntries(choice.groups.map((group) => [group, answer]));

  async function forget(): Promise<void> {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    try {
      const response = await fetch('/x/consent/visit', { method: 'DELETE', credentials: 'same-origin' });
      if (response.ok) setSaid(words.deleted);
      else setFailed(true);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  }

  const noticeAt = first.privacyNotice ?? privacyNotice;
  const notice = noticeAt === null ? null : (
    <a className="x-vc-link" href={noticeAt} target="_blank" rel="noreferrer">
      {words.privacyNotice}
    </a>
  );
  const told = choice.groups.filter((group) => !choice.ask.includes(group) && choice.said[group] === undefined);
  const noticeLine = choice.notice && told.length > 0 && !choice.optOut;
  const footer = choice.footer || choice.held;

  return (
    <>
      {banner ? (
        <Band host={bandHost}>
          <div className="x-vc-band" lang={language} dir={dir} data-docked={bandHost === null ? undefined : ''} data-testid="x-banner">
            <div role="region" aria-labelledby={titleId} className="x-vc-band-in">
              <div className="x-vc-grow">
                <h2 id={titleId} className="x-vc-title">
                  {words.title}
                </h2>
                <p className="x-vc-text">
                  {words.lead}
                  {choice.groups.length === 0 ? '' : ` ${words.withYes.replace('{list}', listOf(choice.groups.map((group) => words.groups[group].doing), language))}`} {words.text} {notice}
                </p>
              </div>
              <div className="x-vc-buttons">
                <button type="button" className="x-vc-button" aria-disabled={busy || undefined} onClick={() => void send({ groups: all('yes') }, words.saved)}>
                  {words.acceptAll}
                </button>
                <button type="button" className="x-vc-button" aria-disabled={busy || undefined} onClick={() => void send({ groups: all('no') }, words.saved)}>
                  {words.rejectAll}
                </button>
                <button type="button" className="x-vc-button" aria-haspopup="dialog" onClick={(event) => show('sheet', event.currentTarget)}>
                  {words.choose}
                </button>
              </div>
            </div>
          </div>
        </Band>
      ) : null}
      {footer || noticeLine ? (
        <div className="x-vc-foot" lang={language} dir={dir} data-testid="x-visit-counting">
          {noticeLine ? (
            <span className="x-vc-line">
              {words.noticeLine}
              {noticeAt === null ? null : (
                <>
                  {' '}
                  <a className="x-vc-link" href={noticeAt} target="_blank" rel="noreferrer">
                    {words.how}
                  </a>
                </>
              )}
              <span aria-hidden> · </span>
              <button type="button" className="x-vc-link x-vc-say" aria-disabled={busy || undefined} onClick={() => void send({ groups: Object.fromEntries(told.map((group) => [group, 'no'])) }, words.saved)}>
                {words.sayNo}
              </button>
            </span>
          ) : null}
          {footer ? (
            <button type="button" className="x-vc-link" aria-haspopup="dialog" onClick={(event) => show('panel', event.currentTarget)}>
              {words.footerLink}
            </button>
          ) : null}
        </div>
      ) : null}
      <p role="status" className={said === '' ? 'x-sr' : 'x-vc-said'} lang={language} dir={dir}>
        {said}
      </p>
      {failed ? (
        <p role="alert" className="x-vc-failed" lang={language} dir={dir}>
          {words.failed}
        </p>
      ) : null}
      {open === 'sheet' ? (
        <Sheet
          words={words}
          choice={choice}
          language={language}
          dir={dir}
          busy={busy}
          onClose={close}
          onSave={async (answer) => {
            if (await send({ groups: answer }, words.saved)) close();
          }}
        />
      ) : null}
      {open === 'panel' ? (
        <Panel
          words={words}
          choice={choice}
          language={language}
          dir={dir}
          busy={busy}
          notice={notice}
          onClose={close}
          onOptOut={() => void send({ optOut: !choice.optOut }, choice.optOut ? words.saved : words.optedOut)}
          onForget={() => void forget()}
          onChange={() => setOpen('sheet')}
        />
      ) : null}
    </>
  );
}

/** The band, in the shell's page when it has one (docked under its scrolling part), else where it stands. */
function Band({ host, children }: { host: HTMLElement | null; children: ReactNode }): ReactNode {
  return host === null ? children : createPortal(children, host);
}

/** A dialog's own behaviour: focus on its title when it opens, Escape shuts it. */
function useDialog(title: RefObject<HTMLHeadingElement | null>, onClose: () => void): void {
  useEffect(() => {
    title.current?.focus();
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);
}

interface DialogProps {
  words: VisitBannerWords;
  choice: VisitChoice;
  language: string;
  dir: 'ltr' | 'rtl';
  busy: boolean;
  onClose: () => void;
}

function Sheet({ words, choice, language, dir, busy, onClose, onSave }: DialogProps & { onSave: (answer: Answer) => Promise<void> }): ReactNode {
  const titleId = useId();
  const title = useRef<HTMLHeadingElement | null>(null);
  const [on, setOn] = useState<Answer>(() => Object.fromEntries(choice.groups.map((group) => [group, choice.said[group] === 'yes' ? 'yes' : 'no'])));
  useDialog(title, onClose);
  return (
    <div className="x-vc-scrim" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby={titleId} className="x-vc-sheet" lang={language} dir={dir} onClick={(event) => event.stopPropagation()} data-testid="x-visit-sheet">
        <div className="x-vc-sheet-head">
          <div className="x-vc-grow">
            <h2 id={titleId} ref={title} tabIndex={-1} className="x-vc-title">
              {words.sheetTitle}
            </h2>
            <p className="x-vc-text">{words.sheetText}</p>
          </div>
          <button type="button" className="x-vc-close" onClick={onClose}>
            {words.close}
          </button>
        </div>
        {choice.groups.map((group) => (
          <div key={group} className="x-vc-group">
            <div className="x-vc-grow">
              <h3 id={`${titleId}-${group}`} className="x-vc-group-name">
                {words.groups[group].name}
              </h3>
              <p id={`${titleId}-${group}-d`} className="x-vc-text">
                {words.groups[group].text}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              className="x-vc-switch"
              aria-checked={on[group] === 'yes'}
              aria-labelledby={`${titleId}-${group}`}
              aria-describedby={`${titleId}-${group}-d`}
              onClick={() => setOn({ ...on, [group]: on[group] === 'yes' ? 'no' : 'yes' })}
            />
          </div>
        ))}
        <div className="x-vc-sheet-foot">
          <button type="button" className="x-vc-button" aria-disabled={busy || undefined} onClick={() => void onSave(on)}>
            {words.save}
          </button>
          <p className="x-vc-text">{words.sheetFoot}</p>
        </div>
      </div>
    </div>
  );
}

function Panel({
  words,
  choice,
  language,
  dir,
  busy,
  notice,
  onClose,
  onOptOut,
  onForget,
  onChange,
}: DialogProps & { notice: ReactNode; onOptOut: () => void; onForget: () => void; onChange: () => void }): ReactNode {
  const titleId = useId();
  const title = useRef<HTMLHeadingElement | null>(null);
  useDialog(title, onClose);
  const groups = (['measure', 'remember', 'link'] as const).filter((group) => choice.groups.includes(group) || choice.said[group] !== undefined);
  return (
    <div className="x-vc-scrim" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby={titleId} className="x-vc-panel" lang={language} dir={dir} onClick={(event) => event.stopPropagation()} data-testid="x-visit-panel">
        <div className="x-vc-sheet-head">
          <div className="x-vc-grow">
            <h2 id={titleId} ref={title} tabIndex={-1} className="x-vc-title">
              {words.footerLink}
            </h2>
            <p className="x-vc-text">{words.panelText}</p>
          </div>
          <button type="button" className="x-vc-close" onClick={onClose}>
            {words.close}
          </button>
        </div>
        <dl className="x-vc-rows">
          {groups.map((group) => {
            const at = choice.since[group];
            return (
              <div key={group} className="x-vc-row">
                <dt className="x-vc-grow">{words.groups[group].name}</dt>
                <dd {...(choice.said[group] === 'yes' ? { 'data-yes': '' } : {})}>{choice.said[group] === 'yes' ? (at === undefined ? words.yes : words.yesSince.replace('{date}', dayOf(at, language))) : words.no}</dd>
              </div>
            );
          })}
        </dl>
        <div className="x-vc-panel-buttons">
          <button type="button" className="x-vc-button" aria-pressed={choice.optOut} aria-disabled={busy || undefined} onClick={onOptOut}>
            {words.optOut}
          </button>
          <button type="button" className="x-vc-button" aria-disabled={busy || undefined} onClick={onForget}>
            {words.deleteHistory}
          </button>
        </div>
        <p className="x-vc-text">{words.panelHelp}</p>
        <div className="x-vc-panel-foot">
          {choice.groups.length === 0 ? null : (
            <button type="button" className="x-vc-link" onClick={onChange}>
              {words.change}
            </button>
          )}
          {notice}
        </div>
      </div>
    </div>
  );
}
