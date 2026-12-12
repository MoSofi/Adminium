// SPDX-License-Identifier: MIT
/**
 * VISIT COUNTING, drawn: its own chunk, loaded by `./visits.tsx` only when
 * there is something to draw, with its look (`./visits-css.ts`). The same
 * parts the server's own pages draw, in the app's tokens; every word is the
 * server's.
 *
 *  - THE BAND, at the foot of the window: the title; what is counted without
 *    asking, what a yes lets us do (built from the groups asked or told about
 *    here), how to change it, and the privacy notice. Accept all, Reject all
 *    and Choose, the same size and look. Shown while a group asks this visitor
 *    first and was not answered.
 *  - THE CHOOSE SHEET: each group with one sentence and a switch, none on
 *    until the visitor turns it on (a group already said yes to shows on);
 *    Save choices.
 *  - "VISIT COUNTING": wherever a measure beyond page views is on, or this
 *    browser holds an answer; in the app's footer (`VisitCountingLink`), else
 *    under the page. It opens the panel: each group's answer, "Don't measure
 *    my visits" (pressed while on), "Delete my history", "Change each
 *    choice". Where a measure only tells the visitor, "We measure visits ·
 *    How · Say no".
 *  - What was saved is said in one polite status line; a failure in an alert.
 *  - Right to left in Arabic.
 *
 * The sheet and the panel are dialogs over the page: focus moves to their
 * title when they open, Escape and Close shut them, and focus goes back to
 * what opened them.
 */
import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react';
import { createPortal } from 'react-dom';

import { VISITS_CSS } from './visits-css.js';
import type { VisitAnswers, VisitDrawn, VisitGroup, VisitStore, VisitWords } from './visits-store.js';

/** Right to left for the languages written so. */
export function visitDirOf(language: string): 'ltr' | 'rtl' {
  return /^(ar|he|fa|ur)\b/i.test(language) ? 'rtl' : 'ltr';
}

export interface VisitsDrawnProps {
  store: VisitStore;
  choice: VisitDrawn;
  /** The banner (with "Visit counting" under the page while no link is mounted), or the footer's link. */
  part: 'banner' | 'link';
  language: string;
  privacyNotice: string | null;
  className?: string;
}

const looked = new WeakSet<Document>();

/** The look, once per document: a constructed sheet, else a `<style>`. */
export function adoptVisitsLook(doc: Document = document): void {
  if (looked.has(doc)) return;
  looked.add(doc);
  try {
    const sheet = new CSSStyleSheet();
    sheet.replaceSync(VISITS_CSS);
    doc.adoptedStyleSheets = [...doc.adoptedStyleSheets, sheet];
  } catch {
    const style = doc.createElement('style');
    style.setAttribute('data-kit-visits', '');
    style.textContent = VISITS_CSS;
    doc.head.append(style);
  }
}

/** "Visit counting" on this page, wherever it is drawn. */
function visitCountingLink(): HTMLElement | null {
  return document.querySelector<HTMLElement>('[data-kit-visits-link]');
}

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

export default function VisitsDrawn({ store, choice, part, language, privacyNotice, className }: VisitsDrawnProps): ReactNode {
  adoptVisitsLook();
  const words = choice.words;
  const dir = visitDirOf(language);
  const [open, setOpen] = useState<'sheet' | 'panel' | null>(null);
  const [said, setSaid] = useState('');
  const [failed, setFailed] = useState(false);
  const opener = useRef<HTMLElement | null>(null);
  const titleId = useId();
  const busy = store.busy;

  const band = part === 'banner' && choice.ask.length > 0 && !choice.optOut;
  const foot = part === 'link' || store.links === 0;

  // Once the band has gone with its buttons, focus that was on them goes to "Visit counting", not to the page's top.
  const hadBand = useRef(band);
  useEffect(() => {
    if (hadBand.current && !band && (document.activeElement === null || document.activeElement === document.body)) visitCountingLink()?.focus();
    hadBand.current = band;
  }, [band]);

  function close(): void {
    setOpen(null);
    if (opener.current?.isConnected === true) opener.current.focus();
    else visitCountingLink()?.focus();
  }

  function show(which: 'sheet' | 'panel', from: HTMLElement): void {
    if (open === null) opener.current = from;
    setOpen(which);
  }

  async function act(run: () => Promise<boolean>, after: string): Promise<boolean> {
    if (store.busy) return false;
    setFailed(false);
    const ok = await run();
    if (ok) setSaid(after);
    else setFailed(true);
    return ok;
  }

  const all = (answer: 'yes' | 'no'): VisitAnswers => Object.fromEntries(choice.groups.map((group) => [group, answer]));

  const noticeAt = choice.privacyNotice ?? privacyNotice;
  const notice =
    noticeAt === null ? null : (
      <a className="kit-vc-link" href={noticeAt} target="_blank" rel="noreferrer">
        {words.privacyNotice}
      </a>
    );
  const told = choice.groups.filter((group) => !choice.ask.includes(group) && choice.said[group] === undefined);
  const noticeLine = foot && choice.notice && told.length > 0 && !choice.optOut;
  const footer = foot && (choice.footer || choice.held);

  return (
    <>
      {band ? (
        <div className="kit-vc-band" lang={language} dir={dir} data-kit-visits="band">
          <div role="region" aria-labelledby={titleId} className="kit-vc-band-in">
            <div className="kit-vc-grow">
              <h2 id={titleId} className="kit-vc-title">
                {words.title}
              </h2>
              <p className="kit-vc-text">
                {words.lead}
                {choice.groups.length === 0 ? '' : ` ${words.withYes.replace('{list}', listOf(choice.groups.map((group) => words.groups[group].doing), language))}`} {words.text} {notice}
              </p>
            </div>
            <div className="kit-vc-buttons">
              <button type="button" className="kit-vc-button" aria-disabled={busy || undefined} onClick={() => void act(() => store.answer(all('yes')), words.saved)}>
                {words.acceptAll}
              </button>
              <button type="button" className="kit-vc-button" aria-disabled={busy || undefined} onClick={() => void act(() => store.answer(all('no')), words.saved)}>
                {words.rejectAll}
              </button>
              <button type="button" className="kit-vc-button" aria-haspopup="dialog" onClick={(event) => show('sheet', event.currentTarget)}>
                {words.choose}
              </button>
            </div>
          </div>
        </div>
      ) : null}
      {footer || noticeLine ? (
        <span className={['kit-vc-foot', part === 'link' ? className : undefined].filter(Boolean).join(' ')} lang={language} dir={dir} data-kit-visits="foot" {...(part === 'banner' ? { 'data-own': '' } : {})}>
          {noticeLine ? (
            <span>
              {words.noticeLine}
              {noticeAt === null ? null : (
                <>
                  {' '}
                  <a className="kit-vc-link" href={noticeAt} target="_blank" rel="noreferrer">
                    {words.how}
                  </a>
                </>
              )}
              <span aria-hidden="true"> · </span>
              <button type="button" className="kit-vc-link kit-vc-say" aria-disabled={busy || undefined} onClick={() => void act(() => store.answer(Object.fromEntries(told.map((group) => [group, 'no']))), words.saved)}>
                {words.sayNo}
              </button>
            </span>
          ) : null}
          {footer ? (
            <button type="button" className="kit-vc-link" aria-haspopup="dialog" aria-expanded={open === 'panel'} data-kit-visits-link="" onClick={(event) => show('panel', event.currentTarget)}>
              {words.footerLink}
            </button>
          ) : null}
        </span>
      ) : null}
      <span role="status" className={said === '' ? 'kit-vc-hidden' : 'kit-vc-said'} lang={language} dir={dir}>
        {said}
      </span>
      {failed ? (
        <span role="alert" className="kit-vc-failed" lang={language} dir={dir}>
          {words.failed}
        </span>
      ) : null}
      {open === 'sheet'
        ? createPortal(
            <Sheet
              words={words}
              choice={choice}
              language={language}
              dir={dir}
              busy={busy}
              onClose={close}
              onSave={async (answer) => {
                if (await act(() => store.answer(answer), words.saved)) close();
              }}
            />,
            document.body,
          )
        : null}
      {open === 'panel'
        ? createPortal(
            <Panel
              words={words}
              choice={choice}
              language={language}
              dir={dir}
              busy={busy}
              notice={notice}
              onClose={close}
              onOptOut={() => void act(() => store.optOut(!choice.optOut), choice.optOut ? words.saved : words.optedOut)}
              onForget={() => void act(() => store.forget(), words.deleted)}
              onChange={() => setOpen('sheet')}
            />,
            document.body,
          )
        : null}
    </>
  );
}

/** A dialog's own behaviour: focus on its title when it opens, Escape shuts it. */
function useDialog(title: RefObject<HTMLHeadingElement | null>, onClose: () => void): void {
  const closing = useRef(onClose);
  closing.current = onClose;
  useEffect(() => {
    title.current?.focus();
    const onKey = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') closing.current();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [title]);
}

interface DialogProps {
  words: VisitWords;
  choice: VisitDrawn;
  language: string;
  dir: 'ltr' | 'rtl';
  busy: boolean;
  onClose: () => void;
}

function Sheet({ words, choice, language, dir, busy, onClose, onSave }: DialogProps & { onSave: (answer: VisitAnswers) => Promise<void> }): ReactNode {
  const titleId = useId();
  const title = useRef<HTMLHeadingElement | null>(null);
  const [on, setOn] = useState<VisitAnswers>(() => Object.fromEntries(choice.groups.map((group) => [group, choice.said[group] === 'yes' ? 'yes' : 'no'])));
  useDialog(title, onClose);
  return (
    <div className="kit-vc-scrim" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby={titleId} className="kit-vc-sheet" lang={language} dir={dir} onClick={(event) => event.stopPropagation()} data-kit-visits="sheet">
        <div className="kit-vc-sheet-head">
          <div className="kit-vc-grow">
            <h2 id={titleId} ref={title} tabIndex={-1} className="kit-vc-title">
              {words.sheetTitle}
            </h2>
            <p className="kit-vc-text">{words.sheetText}</p>
          </div>
          <button type="button" className="kit-vc-close" onClick={onClose}>
            {words.close}
          </button>
        </div>
        {choice.groups.map((group) => (
          <div key={group} className="kit-vc-group">
            <div className="kit-vc-grow">
              <h3 id={`${titleId}-${group}`} className="kit-vc-group-name">
                {words.groups[group].name}
              </h3>
              <p id={`${titleId}-${group}-d`} className="kit-vc-text">
                {words.groups[group].text}
              </p>
            </div>
            <button
              type="button"
              role="switch"
              className="kit-vc-switch"
              aria-checked={on[group] === 'yes'}
              aria-labelledby={`${titleId}-${group}`}
              aria-describedby={`${titleId}-${group}-d`}
              onClick={() => setOn({ ...on, [group]: on[group] === 'yes' ? 'no' : 'yes' })}
            />
          </div>
        ))}
        <div className="kit-vc-sheet-foot">
          <button type="button" className="kit-vc-button" aria-disabled={busy || undefined} onClick={() => void onSave(on)}>
            {words.save}
          </button>
          <p className="kit-vc-text">{words.sheetFoot}</p>
        </div>
      </div>
    </div>
  );
}

const ORDER: readonly VisitGroup[] = ['measure', 'remember', 'link'];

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
  const groups = ORDER.filter((group) => choice.groups.includes(group) || choice.said[group] !== undefined);
  return (
    <div className="kit-vc-scrim" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-labelledby={titleId} className="kit-vc-panel" lang={language} dir={dir} onClick={(event) => event.stopPropagation()} data-kit-visits="panel">
        <div className="kit-vc-sheet-head">
          <div className="kit-vc-grow">
            <h2 id={titleId} ref={title} tabIndex={-1} className="kit-vc-title">
              {words.footerLink}
            </h2>
            <p className="kit-vc-text">{words.panelText}</p>
          </div>
          <button type="button" className="kit-vc-close" onClick={onClose}>
            {words.close}
          </button>
        </div>
        <dl className="kit-vc-rows">
          {groups.map((group) => {
            const at = choice.since[group];
            return (
              <div key={group} className="kit-vc-row">
                <dt className="kit-vc-grow">{words.groups[group].name}</dt>
                <dd {...(choice.said[group] === 'yes' ? { 'data-yes': '' } : {})}>{choice.said[group] === 'yes' ? (at === undefined ? words.yes : words.yesSince.replace('{date}', dayOf(at, language))) : words.no}</dd>
              </div>
            );
          })}
        </dl>
        <div className="kit-vc-panel-buttons">
          <button type="button" className="kit-vc-button" aria-pressed={choice.optOut} aria-disabled={busy || undefined} onClick={onOptOut}>
            {words.optOut}
          </button>
          <button type="button" className="kit-vc-button" aria-disabled={busy || undefined} onClick={onForget}>
            {words.deleteHistory}
          </button>
        </div>
        <p className="kit-vc-text">{words.panelHelp}</p>
        <div className="kit-vc-panel-foot">
          {choice.groups.length === 0 ? null : (
            <button type="button" className="kit-vc-link" onClick={onChange}>
              {words.change}
            </button>
          )}
          {notice}
        </div>
      </div>
    </div>
  );
}
