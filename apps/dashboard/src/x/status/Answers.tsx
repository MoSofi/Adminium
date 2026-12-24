// SPDX-License-Identifier: MIT
/**
 * WHAT A STATUS PAGE ASKS ITS READER, and what was answered.
 *
 * Yes and No weigh the same and neither is chosen beforehand: silence is no
 * answer, so the button waits until every line has one and says which are
 * open. The total is added up here for the reader and again by the server,
 * which takes no amount from this page. The words on the button are the
 * server's: they are kept with the answer.
 *
 * Each send has one key, kept until the server has answered: after a
 * connection that broke, the same press sent again counts once. Choices
 * stay while the thing asked stays the same, through every reload of the
 * page's facts, and are never carried over to a changed one.
 */
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { useI18n, useT } from '@adminium/i18n/react';
import { Check, CircleCheck, CircleX, MessageSquare, Phone, Printer, TriangleAlert, X, ZoomIn } from 'lucide-react';

import { Icon } from '../FormBody.js';
import { payAddress, pressKey, readPicture, sendAnswer, sendWord, tokenOf, type AnswerRefusal, type CardLine, type ClosedCard, type OpenCard, type StatusOpened, type StatusValue } from './api.js';

const QUESTION_MAX = 500;

/** Something the page has to say about the last press; `about` is the card it was for. */
export interface Notice {
  kind: AnswerRefusal | 'thanks' | 'tries' | 'offline';
  /** What the reader saw before, for "what changed". */
  before?: OpenCard | undefined;
}

type Say = (value: StatusValue) => string;

/** An exact decimal in millionths, as the server counts. */
const micro = (text: string): bigint => {
  const [whole = '0', part = ''] = text.replace('-', '').split('.');
  const value = BigInt(whole) * 1_000_000n + BigInt(part.padEnd(6, '0').slice(0, 6));
  return text.startsWith('-') ? -value : value;
};
const decimal = (value: bigint): string => {
  const digits = (value < 0n ? -value : value).toString().padStart(7, '0');
  return `${value < 0n ? '-' : ''}${digits.slice(0, -6)}.${digits.slice(-6)}`;
};

const refOf = (card: OpenCard): string => card.proof.split('.')[0] ?? '';

/** Whether what was read before is what is asked now: the same card, or the same thing in another language. */
const still = (was: { proof: string; same: string; language: string }, card: OpenCard, language: string): boolean => was.proof === card.proof || (was.same === card.same && was.language !== language);

/** An amount in the reader's language. */
function useAmount(currency: string | null): (value: string | bigint) => string {
  const { language } = useI18n();
  return (value) => {
    const amount = Number(typeof value === 'bigint' ? decimal(value) : value);
    return new Intl.NumberFormat(`${language}-u-nu-latn`, currency === null ? { minimumFractionDigits: 2 } : { style: 'currency', currency }).format(amount);
  };
}

/** The choices on one card, with what they were made on. */
interface Chosen {
  proof: string;
  same: string;
  language: string;
  choices: (boolean | null)[];
}

interface AnswersProps {
  read: StatusOpened;
  say: Say;
  notice: Notice | null;
  onNotice: (notice: Notice | null) => void;
  /** The page as it stands after a press, with what to say of it; resolves once it is drawn. */
  onRead: (next: StatusOpened, notice: Notice, settled: boolean) => Promise<void>;
  onDead: () => void;
}

export function Answers({ read, say, notice, onNotice, onRead, onDead }: AnswersProps): ReactNode {
  const cards = read.asks?.cards ?? [];
  const seen = useRef(new Map<string, { card: OpenCard; language: string }>());
  /** What was chosen on each card, kept when the same card is read in another language. */
  const chosen = useRef(new Map<string, Chosen>());
  // A card the page read again and that is another one now: said, or the reader's choices would vanish without a word.
  useEffect(() => {
    const open = (read.asks?.cards ?? []).filter((card): card is OpenCard => card.state === 'open');
    const before = open.map((card) => ({ card, was: seen.current.get(refOf(card)) })).find(({ card, was }) => was !== undefined && !still({ ...was.card, language: was.language }, card, read.language))?.was;
    seen.current = new Map(open.map((card) => [refOf(card), { card, language: read.language }]));
    // Read in another language, its names are others: only that it changed is said then.
    if (before !== undefined) onNotice({ kind: 'changed', before: before.language === read.language ? before.card : undefined });
  }, [read, onNotice]);

  if (cards.length === 0 && notice === null) return null;
  const send = async (card: OpenCard, choices: boolean[], gross: string, key: string): Promise<boolean> => {
    const token = tokenOf(window.location.hash);
    if (token === null) return false;
    const reply = await sendAnswer(token, { language: read.language, proof: card.proof, choices, gross, key });
    if (reply.kind === 'dead') return onDead(), true;
    if (reply.kind !== 'read') return onNotice({ kind: reply.kind }), false;
    // The fresh page says it itself; what the reader had before is told once.
    seen.current = new Map();
    await onRead(reply.page, reply.why === null ? { kind: 'thanks' } : { kind: reply.why, before: card }, reply.settled);
    return true;
  };
  return (
    <>
      {notice === null ? null : <Said notice={notice} cards={cards.filter((card): card is OpenCard => card.state === 'open')} phone={read.phone ?? null} />}
      {cards.map((card, index) => (card.state === 'open' ? <Asked key={card.proof} card={card} say={say} phone={read.phone ?? null} onSend={send} onTouch={() => onNotice(null)} chosen={chosen.current} language={read.language} /> : <Closed key={`closed-${String(index)}`} card={card} say={say} zone={read.zone} />))}
    </>
  );
}

const CallLink = ({ phone }: { phone: string }): ReactNode => (
  <a className="x-status-phone" href={`tel:${phone.replace(/[^\d+]/g, '')}`}>
    <Icon of={Phone} size={16} />
    <bdi dir="ltr">{phone}</bdi>
  </a>
);

/** What the last press led to: read out, and brought into view. */
function Said({ notice, cards, phone }: { notice: Notice; cards: readonly OpenCard[]; phone: string | null }): ReactNode {
  const t = useT();
  const box = useRef<HTMLHeadingElement>(null);
  useEffect(() => box.current?.focus(), [notice]);
  const [title, body] = {
    thanks: [t('xStatus:ask.thanks', 'Thank you'), t('xStatus:ask.thanksBody', 'Your answer has arrived.')],
    answered: [t('xStatus:ask.answered', 'This was already answered'), t('xStatus:ask.answeredBody', 'The answer below is the one that counts.')],
    changed: [t('xStatus:ask.changed', 'Something has changed'), t('xStatus:ask.changedBody', 'Nothing was sent. Please look at it again and answer what stands here now.')],
    newer: [t('xStatus:ask.newer', 'There is a newer one'), t('xStatus:ask.newerBody', 'The one you were reading no longer counts. This one replaces it.')],
    expired: [t('xStatus:ask.expired', 'This is no longer valid'), t('xStatus:ask.expiredBody', 'Its last day has passed. Ask the business for a new one.')],
    gone: [t('xStatus:ask.gone', 'There is nothing to answer any more'), t('xStatus:ask.goneBody', 'The business took it back. You will get a new one, or a call.')],
    call: [t('xStatus:ask.call', 'Please call for an amount like this'), t('xStatus:ask.callBody', 'The business agrees to larger amounts in person. Your choices are kept.')],
    tries: [t('xStatus:ask.tries', 'Please wait a little'), t('xStatus:ask.triesBody', 'This was tried too often. Try again in ten minutes, or call the business.')],
    offline: [t('xStatus:ask.offline', 'No connection'), t('xStatus:ask.offlineBody', 'Your choices are kept. Send them again when you are connected: they count once.')],
  }[notice.kind] as [string, string];
  const now = notice.before === undefined ? undefined : (cards.find((card) => refOf(card) === refOf(notice.before!)) ?? (notice.kind === 'newer' && cards.length === 1 ? cards[0] : undefined));
  return (
    <section className="x-card x-status-said" data-tone={notice.kind === 'thanks' ? 'good' : 'warning'}>
      <h2 ref={box} tabIndex={-1} className="x-h2 x-status-h2-strong">
        <Icon of={notice.kind === 'thanks' ? CircleCheck : TriangleAlert} size={20} />
        <span>{title}</span>
      </h2>
      <p>{body}</p>
      {now === undefined || (notice.kind !== 'newer' && notice.kind !== 'changed') ? null : <Changes before={notice.before!} now={now} />}
      {phone === null || notice.kind === 'thanks' || notice.kind === 'changed' || notice.kind === 'newer' ? null : <CallLink phone={phone} />}
    </section>
  );
}

const nameOf = (line: CardLine): string => (line.title?.kind === 'text' ? line.title.value : '');

/** What is different from the one read before, by the names of its lines. */
function Changes({ before, now }: { before: OpenCard; now: OpenCard }): ReactNode {
  const t = useT();
  const amount = useAmount(now.currency);
  const [old, fresh] = [new Map(before.lines.map((line) => [nameOf(line), line])), new Map(now.lines.map((line) => [nameOf(line), line]))];
  const said: string[] = [];
  for (const [name, line] of fresh) {
    const was = old.get(name);
    if (was === undefined) said.push(t('xStatus:ask.added', 'New: {name}', { name }));
    else if ((was.adds?.gross ?? null) !== (line.adds?.gross ?? null) && line.adds !== null && was.adds !== null) said.push(t('xStatus:ask.price', '{name}: {now} instead of {before}', { name, now: amount(line.adds.gross), before: amount(was.adds.gross) }));
    else if (JSON.stringify([was.note, was.marks]) !== JSON.stringify([line.note, line.marks])) said.push(t('xStatus:ask.reworded', 'Described differently: {name}', { name }));
  }
  for (const name of old.keys()) if (!fresh.has(name)) said.push(t('xStatus:ask.removed', 'No longer on it: {name}', { name }));
  if (said.length === 0) return null;
  return (
    <>
      <h3 className="x-status-h2">{t('xStatus:ask.changes', 'What changed')}</h3>
      <ul className="x-status-changes">
        {said.map((one) => (
          <li key={one}>{one}</li>
        ))}
      </ul>
    </>
  );
}

/** The heading of a card: what it is about where a page has several, and what is asked. */
function Title({ id, card, say }: { id: string; card: OpenCard | ClosedCard; say: Say }): ReactNode {
  return (
    <h2 id={id} className="x-h2 x-status-h2-strong">
      <span>
        {card.about === null ? null : <bdi>{say(card.about)}: </bdi>}
        {card.title}
      </span>
    </h2>
  );
}

function Asked({ card, say, phone, onSend, onTouch, chosen, language }: { card: OpenCard; say: Say; phone: string | null; onSend: (card: OpenCard, choices: boolean[], gross: string, key: string) => Promise<boolean>; onTouch: () => void; chosen: Map<string, Chosen>; language: string }): ReactNode {
  const t = useT();
  const amount = useAmount(card.currency);
  const id = useId();
  const asks = card.lines.filter((line) => line.adds !== null);
  const [choices, setChoices] = useState<(boolean | null)[]>(() => {
    const kept = chosen.get(refOf(card));
    return kept !== undefined && kept.choices.length === asks.length && still(kept, card, language) ? kept.choices : asks.map(() => null);
  });
  useEffect(() => void chosen.set(refOf(card), { proof: card.proof, same: card.same, language, choices }), [chosen, card, language, choices]);
  const [declining, setDeclining] = useState(false);
  const [sending, setSending] = useState(false);
  const press = useRef<{ what: string; key: string } | null>(null);
  const boxes = useRef<(HTMLInputElement | null)[]>([]);

  const total = { gross: 0n, tax: 0n };
  asks.forEach((line, i) => {
    if (choices[i] !== true) return;
    total.gross += micro(line.adds!.gross);
    total.tax += micro(line.adds!.tax);
  });
  const open = choices.flatMap((choice, i) => (choice === null ? [i] : []));
  const none = open.length === 0 && !choices.includes(true);
  const words = none ? t('xStatus:ask.decline', 'Decline') : choices.includes(true) && total.gross === 0n ? card.button.free : card.button.pay;
  const over = card.upTo !== null && total.gross > 0n && total.gross > micro(card.upTo);
  // Something taken off goes with the whole of it.
  const apart = choices.includes(false) ? asks.find((line, i) => choices[i] === true && micro(line.adds!.gross) < 0n) : undefined;
  const held = over || apart !== undefined || total.gross < 0n;

  const choose = (at: number, yes: boolean): void => {
    setDeclining(false);
    onTouch();
    setChoices((now) => now.map((one, i) => (i === at ? yes : one)));
  };
  const send = async (): Promise<void> => {
    if (sending) return;
    if (open.length > 0) return boxes.current[open[0]!]?.focus();
    const gross = decimal(total.gross);
    const what = JSON.stringify([card.proof, choices]);
    // The same choices sent again are the same press.
    if (press.current?.what !== what) press.current = { what, key: pressKey() };
    setSending(true);
    const done = await onSend(card, choices as boolean[], gross, press.current.key);
    if (!done) setSending(false);
    else setTimeout(() => setSending(false), 0);
  };

  let at = -1;
  return (
    <section className="x-status-asked" aria-labelledby={`${id}-title`}>
      <div className="x-card x-status-asked-head">
        <Title id={`${id}-title`} card={card} say={say} />
        {card.show.length === 0 ? null : (
          <dl className="x-status-line-about">
            {card.show.map((entry, index) => (
              <div key={index}>
                <dt>{entry.label}</dt>
                <dd>
                  <bdi>{say(entry.value)}</bdi>
                </dd>
              </div>
            ))}
          </dl>
        )}
      </div>
      {card.lines.map((line, index) => {
        const mine = line.adds === null ? -1 : (at += 1);
        return (
          <fieldset key={index} className="x-card x-status-choice" disabled={sending}>
            <legend className="x-sr">{line.title === null ? '' : say(line.title)}</legend>
            <div className="x-status-choice-top">
              <span className="x-status-marks">
                {line.marks.map((mark, i) => (
                  <span key={i} className="x-status-mark">
                    {say(mark)}
                  </span>
                ))}
              </span>
              {line.adds === null ? null : <bdi className="x-status-price">{amount(line.adds.gross)}</bdi>}
            </div>
            <div className="x-status-choice-text">
              {line.title === null ? null : <bdi className="x-status-line-name">{say(line.title)}</bdi>}
              {line.note === null ? null : <p className="x-status-choice-note">{say(line.note)}</p>}
            </div>
            {line.pictures.length === 0 ? null : (
              <div className="x-status-pictures">
                {line.pictures.map((handle, i) => (
                  <Picture key={i} handle={handle} name={t('xStatus:ask.picture', 'Picture {n} of {name}', { n: i + 1, name: line.title === null ? '' : say(line.title) })} />
                ))}
              </div>
            )}
            {mine === -1 ? null : (
              <div className="x-status-yesno">
                {[true, false].map((yes) => (
                  <label key={String(yes)} className="x-status-pick">
                    <input
                      type="radio"
                      name={`${id}-${String(mine)}`}
                      checked={choices[mine] === yes}
                      onChange={() => choose(mine, yes)}
                      ref={(node) => {
                        if (yes) boxes.current[mine] = node;
                      }}
                    />
                    <span>
                      {choices[mine] === yes ? <Icon of={yes ? Check : X} size={18} /> : null}
                      {yes ? t('xStatus:yes', 'Yes') : t('xStatus:no', 'No')}
                    </span>
                  </label>
                ))}
              </div>
            )}
          </fieldset>
        );
      })}
      <div className="x-card x-status-total">
        <p className="x-status-sum" aria-live="polite">
          <span>{t('xStatus:ask.chosen', 'Chosen')}</span> <bdi>{amount(total.gross)}</bdi>
        </p>
        {card.taxed ? <p className="x-status-tax">{t('xStatus:ask.tax', 'includes {amount} VAT', { amount: amount(total.tax) })}</p> : null}
        {card.before === null ? null : <p className="x-status-before">{t('xStatus:ask.before', 'You agreed to {before} before. Together that would be {all}.', { before: amount(card.before), all: amount(micro(card.before) + total.gross) })}</p>}
        <p className="x-status-small">
          {card.validUntil === null ? null : <>{t('xStatus:ask.valid', 'Valid until {day}.', { day: say(card.validUntil) })} </>}
          {card.terms === null ? null : (
            <a href={card.terms} target="_blank" rel="noreferrer">
              {t('xStatus:ask.terms', 'Terms of the business')}
            </a>
          )}
        </p>
        {apart !== undefined || total.gross < 0n ? (
          <p className="x-alert" data-tone="warning" role="status">
            <span>{t('xStatus:ask.apart', '“{name}” is taken off only when you say yes to everything. For anything else, call the business.', { name: apart?.title == null ? '–' : say(apart.title) })}</span>
            {phone === null ? null : <CallLink phone={phone} />}
          </p>
        ) : null}
        {over ? (
          <p className="x-alert" data-tone="warning" role="status">
            <span>{t('xStatus:ask.over', 'The business asks you to call for an amount like this.')}</span>
            {phone === null ? null : <CallLink phone={phone} />}
          </p>
        ) : null}
        {declining && none ? <p className="x-status-small">{t('xStatus:ask.declining', 'You are about to say no to everything here.')}</p> : null}
        <button type="button" className="x-button x-status-send" aria-disabled={open.length > 0 || sending || held} aria-describedby={`${id}-open`} onClick={() => (held ? undefined : void send())}>
          {sending ? <Icon of="spinner" /> : null}
          <span>{sending ? t('xStatus:ask.sending', 'Sending your answer …') : words}</span>
        </button>
        <p id={`${id}-open`} className="x-status-open">
          {open.length === 0
            ? ''
            : open.length === choices.length
              ? t('xStatus:ask.every', 'Please say yes or no to every line.')
              : t('xStatus:ask.still', 'Still open: {names}', { names: open.map((i) => (asks[i]!.title === null ? String(i + 1) : say(asks[i]!.title!))).join(', ') })}
        </p>
      </div>
      {none ? null : (
        <button
          type="button"
          className="x-button-secondary"
          disabled={sending}
          onClick={() => {
            onTouch();
            setDeclining(true);
            setChoices(asks.map(() => false));
          }}
        >
          {t('xStatus:ask.declineAll', 'Decline everything')}
        </button>
      )}
    </section>
  );
}

/** One picture, fetched with the link's token in a body, so that no address shows it to anybody else. */
function Picture({ handle, name }: { handle: string; name: string }): ReactNode {
  const t = useT();
  const [url, setUrl] = useState<string | null>(null);
  const large = useRef<HTMLDialogElement>(null);
  const first = useRef(handle);
  useEffect(() => {
    const token = tokenOf(window.location.hash);
    let mine: string | null = null;
    let left = false;
    // Its handle changes at every read of the page; the picture of one card does not.
    if (token !== null) {
      void readPicture(token, first.current).then((blob) => {
        if (blob === null || left) return;
        mine = URL.createObjectURL(blob);
        setUrl(mine);
      });
    }
    return () => {
      left = true;
      if (mine !== null) URL.revokeObjectURL(mine);
    };
  }, []);
  if (url === null) return null;
  return (
    <>
      <button type="button" className="x-status-picture" onClick={() => large.current?.showModal()}>
        <img src={url} alt={name} />
        <span className="x-status-zoom">
          <Icon of={ZoomIn} size={16} />
        </span>
      </button>
      <dialog ref={large} className="x-status-large" aria-label={name}>
        <form method="dialog">
          <button type="submit" className="x-button-secondary">
            <Icon of={X} size={16} />
            <span>{t('xStatus:ask.close', 'Close')}</span>
          </button>
        </form>
        <img src={url} alt="" />
      </dialog>
    </>
  );
}

/** One that was answered, with what was said; or one that ran out. */
function Closed({ card, say, zone }: { card: ClosedCard; say: Say; zone: string }): ReactNode {
  const t = useT();
  const { language } = useI18n();
  const id = useId();
  const { said } = card;
  const amount = useAmount(said?.currency ?? null);
  if (card.state === 'expired' || said === null) {
    return (
      <section className="x-card x-status-closed" aria-labelledby={id}>
        <Title id={id} card={card} say={say} />
        <p>{card.state === 'expired' ? t('xStatus:ask.ranOut', 'This is no longer valid. Ask the business for a new one.') : t('xStatus:ask.done', 'This was answered.')}</p>
      </section>
    );
  }
  const yes = said.lines.filter((line) => line.chosen).length;
  const at = said.at === '' ? '' : new Intl.DateTimeFormat(`${language}-u-nu-latn`, { dateStyle: 'medium', timeStyle: 'short', timeZone: zone }).format(new Date(said.at));
  const how = {
    link: t('xStatus:ask.how.link', 'Answered here on {at}.', { at }),
    phone: t('xStatus:ask.how.phone', 'Noted on the phone on {at}.', { at }),
    counter: t('xStatus:ask.how.counter', 'Noted at the counter on {at}.', { at }),
    message: t('xStatus:ask.how.message', 'Noted from a message of {at}.', { at }),
  }[said.channel];
  return (
    <section className="x-card x-status-closed" aria-labelledby={id}>
      <Title id={id} card={card} say={say} />
      <p>{yes === 0 ? t('xStatus:ask.saidNone', 'You said no to everything.') : t('xStatus:ask.saidSome', 'You said yes to {yes} of {all}.', { yes, all: said.lines.length })}</p>
      <ul className="x-status-answers">
        {said.lines.map((line, index) => (
          <li key={index} data-chosen={line.chosen}>
            <Icon of={line.chosen ? CircleCheck : CircleX} size={22} />
            <span>
              <bdi className="x-status-line-name">{line.title}</bdi>
              <span className="x-status-at">{line.chosen ? t('xStatus:ask.yes', 'You said yes') : t('xStatus:ask.no', 'You said no')}</span>
            </span>
            <bdi className="x-status-price">{line.chosen && line.gross !== null ? amount(line.gross) : '–'}</bdi>
          </li>
        ))}
      </ul>
      {said.gross === null ? null : (
        <p className="x-status-sum">
          <span className="x-status-tax">{said.tax === null ? '' : t('xStatus:ask.tax', 'includes {amount} VAT', { amount: amount(said.tax) })}</span> <bdi>{amount(said.gross)}</bdi>
        </p>
      )}
      <p className="x-status-small">
        {how} {t('xStatus:ask.mind', 'Changed your mind? Call soon: the work may already have begun.')}
      </p>
      <button type="button" className="x-button-secondary x-status-print" onClick={() => window.print()}>
        <Icon of={Printer} size={18} />
        <span>{t('xStatus:ask.print', 'Print')}</span>
      </button>
    </section>
  );
}

/** What is due, with a button where it can be paid online. */
export function Owed({ read }: { read: StatusOpened }): ReactNode {
  return (read.pay ?? []).map((one) => <Due key={one.ref} due={one} />);
}

function Due({ due }: { due: NonNullable<StatusOpened['pay']>[number] }): ReactNode {
  const t = useT();
  const amount = useAmount(due.currency);
  const [state, setState] = useState<'idle' | 'going' | 'not'>('idle');
  const go = async (): Promise<void> => {
    const token = tokenOf(window.location.hash);
    if (token === null || state === 'going') return;
    setState('going');
    const url = await payAddress(token, due.ref);
    if (url === null) return setState('not');
    window.location.assign(url);
  };
  return (
    <section className="x-card x-status-due">
      <p className="x-status-sum">
        <span>
          {t('xStatus:pay.due', 'To pay')} <bdi className="x-status-tax">{due.label}</bdi>
        </span>{' '}
        <bdi>{amount(due.due)}</bdi>
      </p>
      {due.online ? (
        <button type="button" className="x-button" aria-disabled={state === 'going'} onClick={() => void go()}>
          {state === 'going' ? <Icon of="spinner" /> : null}
          <span>{t('xStatus:pay.go', 'Pay now')}</span>
        </button>
      ) : null}
      <p className="x-status-small" role="status">
        {state === 'not' ? t('xStatus:pay.not', 'It cannot be paid online right now. You can pay the business directly.') : ''}
      </p>
    </section>
  );
}

/** Asking to be called, and asking a question: neither answers anything. */
export function Asking({ read, say }: { read: StatusOpened; say: Say }): ReactNode {
  const t = useT();
  const id = useId();
  const asks = read.asks ?? null;
  const [about, setAbout] = useState(asks?.about[0]?.ref ?? '');
  const [asking, setAsking] = useState(false);
  const [text, setText] = useState('');
  const [state, setState] = useState<'idle' | 'sending' | 'called' | 'asked' | 'tries' | 'offline'>('idle');
  const press = useRef<{ what: string; key: string } | null>(null);
  if (asks === null || asks.say.length === 0 || asks.about.length === 0) return null;
  const subject = asks.about.some((one) => one.ref === about) ? about : asks.about[0]!.ref;
  const waits = asks.cards.some((card) => card.state === 'open');
  const send = async (kind: 'call' | 'question'): Promise<void> => {
    const token = tokenOf(window.location.hash);
    const words = text.trim();
    if (token === null || state === 'sending' || (kind === 'question' && words === '')) return;
    const what = JSON.stringify([kind, subject, words]);
    if (press.current?.what !== what) press.current = { what, key: pressKey() };
    setState('sending');
    const sent = await sendWord(token, { language: read.language, about: subject, kind, ...(kind === 'question' ? { text: words } : {}), key: press.current.key });
    if (sent !== 'sent') return setState(sent);
    press.current = null;
    if (kind === 'question') {
      setText('');
      setAsking(false);
    }
    setState(kind === 'call' ? 'called' : 'asked');
  };
  const told = {
    idle: '',
    sending: '',
    called: waits ? t('xStatus:say.called', 'The business knows that you want a call. You can still answer here.') : t('xStatus:say.calledPlain', 'The business knows that you want a call.'),
    asked: t('xStatus:say.asked', 'Your question was sent.'),
    tries: t('xStatus:ask.triesBody', 'This was tried too often. Try again in ten minutes, or call the business.'),
    offline: t('xStatus:say.offline', 'It was not sent. Check your connection and try again.'),
  }[state];
  return (
    <section className="x-status-asking" aria-label={t('xStatus:say.title', 'Contact')}>
      {read.phone == null ? null : <CallLink phone={read.phone} />}
      {asks.about.length < 2 ? null : (
        <label className="x-status-about">
          <span>{t('xStatus:say.about', 'What is it about?')}</span>
          <select className="x-input" value={subject} onChange={(event) => setAbout(event.target.value)}>
            {asks.about.map((one, index) => (
              <option key={one.ref} value={one.ref}>
                {one.label === null ? String(index + 1) : say(one.label)}
              </option>
            ))}
          </select>
        </label>
      )}
      {asks.say.includes('call') ? (
        <button type="button" className="x-button-secondary" disabled={state === 'sending'} onClick={() => void send('call')}>
          <Icon of={Phone} size={18} />
          <span>{t('xStatus:say.call', 'Please call me')}</span>
        </button>
      ) : null}
      {!asks.say.includes('question') ? null : asking ? (
        <div className="x-card x-status-question">
          <label htmlFor={`${id}-text`}>{t('xStatus:say.question', 'Ask a question')}</label>
          <textarea id={`${id}-text`} className="x-input x-textarea" maxLength={QUESTION_MAX} value={text} autoFocus aria-describedby={`${id}-count`} onChange={(event) => setText(event.target.value)} />
          <p id={`${id}-count`} className="x-status-small">
            {t('xStatus:say.count', '{n} of {max} characters.', { n: text.length, max: QUESTION_MAX })} {waits ? t('xStatus:say.notAnswer', 'This is not an answer. Your choices are kept.') : ''}
          </p>
          <button type="button" className="x-button" aria-disabled={text.trim() === '' || state === 'sending'} onClick={() => void send('question')}>
            <span>{t('xStatus:say.send', 'Send the question')}</span>
          </button>
        </div>
      ) : (
        <button type="button" className="x-button-secondary" onClick={() => (setAsking(true), setState('idle'))}>
          <Icon of={MessageSquare} size={18} />
          <span>{t('xStatus:say.question', 'Ask a question')}</span>
        </button>
      )}
      <p className="x-status-open" role="status">
        {told}
      </p>
    </section>
  );
}
