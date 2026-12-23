// SPDX-License-Identifier: MIT
/**
 * THE STATUS PAGE: how far one thing has come (a repair, a delivery), for
 * whoever holds its private link, with no account here.
 *
 * It shows what the server answers and decides nothing: the steps with the
 * one it stands at, the values the business lists, the lines under them. A
 * link that opens nothing is one page, whatever the reason.
 *
 * Opening it changes nothing. What a page asks is answered by a press of its
 * own (`Answers.tsx`), and the page is drawn from the server's reply. It reads again when the reader comes back
 * to the tab after a while, so an open page does not go stale unseen.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useI18n, useT } from '@adminium/i18n/react';
import { Ban, Check, ChevronDown, Link2Off, RotateCcw, TriangleAlert } from 'lucide-react';

import { Icon } from '../FormBody.js';
import { XFooter, XHeader } from '../Shell.js';
import { ACCENTS, applyDirection } from '../XApp.js';
import { takeWords, xLanguages } from '../words.js';
import { Answers, Asking, Owed, type Notice } from './Answers.js';
import { openStatus, StatusBusy, tokenOf, type StatusOpened, type StatusStep, type StatusValue } from './api.js';
import { addStatusWords } from './words.js';
import './status.css';

export { addStatusWords };

/** An open page reads again when it is looked at after this long. */
const STALE_MS = 60_000;

/** After an answer whose follow-up was still under way, the page reads again by itself this much later. */
const AGAIN_MS = [3_000, 12_000];

/** A value in the reader's language, its digits like those of every other number on these pages: the times on the business's clock, wherever the reader is. */
export function said(value: StatusValue, language: string, zone: string, words: { yes: string; no: string }): string {
  switch (value.kind) {
    case 'text':
      return value.value;
    case 'number':
      return new Intl.NumberFormat(`${language}-u-nu-latn`, { maximumFractionDigits: 6 }).format(Number(value.value));
    case 'money':
      return new Intl.NumberFormat(`${language}-u-nu-latn`, { style: 'currency', currency: value.currency }).format(Number(value.value));
    case 'yesNo':
      return value.value ? words.yes : words.no;
    default: {
      // A day and a clock time belong to no zone: read and written in UTC, they stay what they are.
      const read = (text: string): Date => new Date(value.kind === 'day' ? `${text}T00:00:00Z` : value.kind === 'time' ? `1970-01-01T${text.length === 5 ? `${text}:00` : text}Z` : text);
      const format = new Intl.DateTimeFormat(
        `${language}-u-nu-latn`,
        value.kind === 'day' ? { dateStyle: 'full', timeZone: 'UTC' } : value.kind === 'time' ? { timeStyle: 'short', timeZone: 'UTC' } : { dateStyle: 'medium', timeStyle: 'short', timeZone: zone },
      );
      const from = read(value.value);
      const to = value.to === undefined ? null : read(value.to);
      // A window the wrong way round is written as its start, never as an error.
      return to === null || to < from ? format.format(from) : format.formatRange(from, to);
    }
  }
}

type View = { kind: 'loading' | 'dead' | 'offline' | 'busy' } | { kind: 'open'; read: StatusOpened };

export function StatusApp({ lang }: { lang: string | null }): ReactNode {
  const t = useT();
  const i18n = useI18n();
  const [view, setView] = useState<View>({ kind: 'loading' });
  const [asked, setAsked] = useState<string | null>(lang);
  const [notice, setNotice] = useState<Notice | null>(null);
  const last = useRef(0);
  const turn = useRef(0);

  /** Draws what the server answered, unless something later was asked meanwhile. */
  const take = useCallback(
    async (answer: StatusOpened, mine: number, told?: Notice) => {
      // The page's words before it is drawn, so nothing is drawn in one language and redrawn in another.
      await addStatusWords(i18n, answer.language);
      applyDirection(await takeWords(i18n, answer.language, answer.i18n));
      if (ACCENTS.has(answer.accent)) document.documentElement.dataset['accent'] = answer.accent;
      document.title = answer.business.name === '' ? answer.status.title : `${answer.status.title} · ${answer.business.name}`;
      // What it says of the last press and the rows it is about are drawn together: no "Thank you" above a card still open.
      if (told !== undefined) setNotice(told);
      if (mine === turn.current) setView({ kind: 'open', read: answer });
    },
    [i18n],
  );

  const read = useCallback(async () => {
    const token = tokenOf(window.location.hash);
    const mine = (turn.current += 1);
    last.current = Date.now();
    try {
      const answer = token === null ? null : await openStatus(token, asked);
      if (mine !== turn.current) return;
      if (answer === null) return setView({ kind: 'dead' });
      await take(answer, mine);
    } catch (caught) {
      // What is on the page stays there when a later read fails: an old answer says more than none.
      if (mine === turn.current) setView((now) => (now.kind === 'open' ? now : { kind: caught instanceof StatusBusy ? 'busy' : 'offline' }));
    }
  }, [asked, take]);

  const again = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => () => again.current.forEach(clearTimeout), []);
  const latest = useRef(read);
  latest.current = read;

  useEffect(() => {
    void read();
    const back = (): void => {
      if (document.visibilityState === 'visible' && Date.now() - last.current > STALE_MS) void read();
    };
    const other = (): void => void read();
    document.addEventListener('visibilitychange', back);
    window.addEventListener('hashchange', other);
    return () => {
      document.removeEventListener('visibilitychange', back);
      window.removeEventListener('hashchange', other);
    };
  }, [read]);

  if (view.kind === 'loading') return <div className="x-page x-status" aria-busy="true" />;
  if (view.kind !== 'open') {
    const dead = view.kind === 'dead';
    const busy = view.kind === 'busy';
    return (
      <div className="x-page x-status">
        <main className="x-main x-status-page">
          <section className="x-card x-status-ending" data-tone={dead ? 'neutral' : 'warning'} aria-labelledby="x-status-title">
            <Icon of={dead ? Link2Off : TriangleAlert} size={24} />
            <h1 id="x-status-title" className="x-h1">
              {dead ? t('xStatus:dead.title', 'This link doesn’t work any more') : busy ? t('xStatus:busy.title', 'This page can’t be shown right now') : t('x:ending.offline', 'This page could not be reached.')}
            </h1>
            <p className="x-status-note">{dead ? t('xStatus:dead.body', 'It may have ended, or a newer one may have taken its place. Ask the business that sent it for a new link.') : busy ? t('xStatus:busy.body', 'Your link still works. Wait a minute, then try again.') : t('x:ending.offlineBody', 'Check your connection and try again.')}</p>
            {dead ? null : (
              <button type="button" className="x-button x-status-retry" onClick={() => void read()}>
                <Icon of={RotateCcw} size={16} />
                <span>{t('x:ending.retry', 'Try again')}</span>
              </button>
            )}
          </section>
        </main>
      </div>
    );
  }

  const { business, status, language, languages, zone } = view.read;
  const words = { yes: t('xStatus:yes', 'Yes'), no: t('xStatus:no', 'No') };
  const say = (value: StatusValue): string => said(value, language, zone, words);
  const choices = xLanguages().filter((one) => languages.includes(one.tag));
  // One thing only, and the row says nothing of its own: how far it is is what the page is about.
  const only = status.steps.length === 0 && status.lines?.rows.length === 1 ? (status.lines.steps?.[0] ?? []) : [];
  const steps = status.steps.length > 0 ? status.steps : only;
  const toldWhen = view.read.asks?.cards.some((card) => card.state === 'answered' && card.said !== null && card.said.at !== '') === true;
  const elsewhere = Intl.DateTimeFormat().resolvedOptions().timeZone !== zone && (toldWhen || [...[...status.steps, ...(status.lines?.steps?.flat() ?? [])].map((step) => step.at), ...status.show.map((entry) => entry.value), ...(status.lines?.rows.flat() ?? [])].some((value) => value?.kind === 'moment'));
  return (
    <div className="x-page x-status">
      <XHeader business={business}>
        {choices.length < 2 ? null : (
          <select className="x-language-button x-status-language" aria-label={t('x:language.menu', 'Language')} value={language} onChange={(event) => setAsked(event.target.value)}>
            {choices.map((one) => (
              <option key={one.tag} value={one.tag} lang={one.tag}>
                {one.name}
              </option>
            ))}
          </select>
        )}
      </XHeader>
      <main className="x-main x-status-page">
        <h1 className="x-h1 x-status-h1">{status.title}</h1>
        <Answers
          read={view.read}
          say={say}
          notice={notice}
          onNotice={setNotice}
          onRead={(next, told, settled) => {
            last.current = Date.now();
            again.current.forEach(clearTimeout);
            again.current = settled ? [] : AGAIN_MS.map((ms) => setTimeout(() => void latest.current(), ms));
            return take(next, (turn.current += 1), told);
          }}
          onDead={() => setView({ kind: 'dead' })}
        />
        <Owed read={view.read} />
        {steps.length === 0 ? null : (
          <section className="x-card" aria-label={t('xStatus:steps', 'Progress')}>
            <Steps steps={steps} say={say} />
          </section>
        )}
        {status.show.length === 0 ? null : (
          <dl className="x-card x-status-show">
            {status.show.map((entry, index) => (
              <div key={index}>
                <dt>{entry.label}</dt>
                <dd>
                  <bdi>{say(entry.value)}</bdi>
                </dd>
              </div>
            ))}
          </dl>
        )}
        {status.lines === null ? null : (
          <section className="x-card">
            <h2 id="x-status-lines" className="x-status-h2">
              {status.lines.labels[0]}
            </h2>
            <ul className="x-status-lines" aria-labelledby="x-status-lines">
              {status.lines.rows.map((row, index) => (
                <Line key={index} labels={status.lines?.labels ?? []} row={row} steps={only.length > 0 ? [] : (status.lines?.steps?.[index] ?? [])} say={say} />
              ))}
            </ul>
            {status.lines.more ? <p className="x-status-note">{t('xStatus:more', 'There are more than are shown here.')}</p> : null}
          </section>
        )}
        <Asking read={view.read} say={say} />
        <p className="x-status-note">
          {elsewhere ? `${t('xStatus:zone', 'Times are local to the business ({zone}).', { zone: zone.replaceAll('_', ' ') })} ` : ''}
          {t('xStatus:private', 'Anyone who has this link can see this page.')}
        </p>
      </main>
      <XFooter business={business} />
    </div>
  );
}

/**
 * One line: its first value names it, an amount of money stands at the end
 * beside the name, the rest is listed below. How far it is stands under that:
 * the step it is at, and every step once that is opened.
 */
function Line({ labels, row, steps, say }: { labels: readonly string[]; row: readonly (StatusValue | null)[]; steps: readonly StatusStep[]; say: (value: StatusValue) => string }): ReactNode {
  const t = useT();
  const at = steps.find((step) => step.state === 'now' || step.state === 'stopped');
  const name = row[0] ?? null;
  const price = row.map((value, at) => at > 0 && value?.kind === 'money').lastIndexOf(true);
  const about = row.flatMap((value, at) => (at === 0 || at === price || value === null ? [] : [{ label: labels[at] ?? '', value }]));
  return (
    <li>
      {name === null ? null : <bdi className="x-status-line-name">{say(name)}</bdi>}
      {price === -1 ? null : (
        <span className="x-status-line-price">
          <span className="x-sr">{labels[price]}</span> <bdi>{say(row[price]!)}</bdi>
        </span>
      )}
      {about.length === 0 ? null : (
        <dl className="x-status-line-about">
          {about.map((entry, index) => (
            <div key={index}>
              <dt>{entry.label}</dt>
              <dd>
                <bdi>{say(entry.value)}</bdi>
              </dd>
            </div>
          ))}
        </dl>
      )}
      {at === undefined ? null : (
        <details className="x-status-line-steps">
          <summary>
            <span className="x-status-line-now" data-state={at.state}>
              <span className="x-status-label">{at.label}</span>
              {at.at === null ? null : <bdi className="x-status-at">{say(at.at)}</bdi>}
            </span>
            <span className="x-status-line-all">
              {t('xStatus:allSteps', 'All steps')} <Icon of={ChevronDown} size={16} />
            </span>
          </summary>
          <Steps steps={steps} say={say} />
        </details>
      )}
    </li>
  );
}

function Steps({ steps, say }: { steps: readonly StatusStep[]; say: (value: StatusValue) => string }): ReactNode {
  return (
    <ol className="x-status-steps">
      {steps.map((step, index) => (
        <Step key={index} step={step} at={step.at === null ? null : say(step.at)} />
      ))}
    </ol>
  );
}

function Step({ step, at }: { step: StatusStep; at: string | null }): ReactNode {
  const t = useT();
  const state = {
    done: t('xStatus:state.done', 'Done'),
    now: t('xStatus:state.now', 'Now'),
    next: t('xStatus:state.next', 'Still to come'),
    stopped: t('xStatus:state.stopped', 'Ended here'),
  }[step.state];
  return (
    <li data-state={step.state} {...(step.state === 'now' || step.state === 'stopped' ? { 'aria-current': 'step' as const } : {})}>
      <span className="x-status-dot">{step.state === 'done' ? <Icon of={Check} size={14} /> : step.state === 'stopped' ? <Icon of={Ban} size={14} /> : null}</span>
      <span className="x-status-step">
        <span className="x-status-label">{step.label}</span>
        <span className="x-sr">{state}</span>
        {at === null ? null : <bdi className="x-status-at">{at}</bdi>}
      </span>
    </li>
  );
}
