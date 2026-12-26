// SPDX-License-Identifier: MIT
/**
 * A SHARED TABLET AT THE DOOR (`/x/pin`): a name, a few digits, one press.
 *
 * It is signed in to nothing. It holds its own token, shows short names, and
 * decides nothing: the server says whether a PIN was right, what fits now and
 * what became of a press.
 *
 * NO PRESS IS LOST. Without a signal, where the server does not answer soon,
 * and whatever else it answers than that a press arrived, a press is kept
 * here with its own time and its PIN locked for the server (`lock.ts`), and
 * the person reads that it was noted. When the line is
 * back the kept ones go first, the oldest first; until they are gone a new
 * press joins them, so they arrive in the order they were made. One the
 * server does not take today stays here, is said, and is sent again later; it
 * keeps nobody else from their PIN.
 *
 * It opens again without a signal, with the names it read last (`keep.ts`,
 * `store.ts`): what is pressed then is kept like any other.
 *
 * NOTHING STAYS OPEN. Every screen but the names closes after 20 seconds
 * without a touch, and a PIN is held only while its own screens are open.
 *
 * A tablet somebody guesses on tells nobody any more whether a PIN was right:
 * the server answers all alike, and this page adds nothing of its own to it.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { useI18n, useT } from '@adminium/i18n/react';
import { CircleCheck, ClipboardCheck, Info, Tablet, X, type LucideIcon } from 'lucide-react';

import { Icon } from '../parts.js';
import { ACCENTS, applyDirection } from '../XApp.js';
import { takeWords } from '../words.js';
import { Acts } from './Acts.js';
import * as api from './api.js';
import { NoLine, NoRoom, SwitchedOff, Unconnected, type PinAct, type PinNames, type PinOpen } from './api.js';
import { DigitEntry } from './Digits.js';
import { keepPage, letPageGo } from './keep.js';
import { lockPin } from './lock.js';
import { NameList, NumberEntry } from './Names.js';
import { Brand, NotYou, RunsOut, Strip, type Line } from './parts.js';
import { clock, longDay, type Say } from './say.js';
import { dropPresses, forgetRead, keepPress, keepRead, keepToken, pressesKept, pressKey, readKept, tokenKept } from './store.js';
import { addPinWords } from './words.js';
import './pin.css';

export { addPinWords };

/** Without a touch a screen closes after this long. */
const IDLE_MS = 20_000;
/** What was written is said this long, what was only noted a little longer. */
const DONE_MS = 3_000;
const NOTED_MS = 10_000;
/** The names are read again this often; without a line it is tried more often. */
const READ_MS = 30_000;
const TRY_MS = 10_000;
/** What was sent is judged after it arrived: who is here is read once more then. */
const JUDGED_MS = 3_000;
/** "One moment" is said this long; then the tablet says that it does not work, and whom to tell. */
const STUCK_MS = 10 * 60_000;
/** The most presses in one sending. */
const PART = 25;

interface Who {
  person: string;
  by: 'row' | 'number';
  /** Their short name; where the names are switched off, nothing but the number is known here. */
  name: string;
}

type View =
  | { kind: 'names' }
  | { kind: 'pin'; who: Who }
  | { kind: 'acts'; who: Who; pin: string; ticket: string | null; opened: PinOpen | null; acts: PinAct[]; /** They chose this PIN just now. */ chosen?: true }
  | { kind: 'none'; who: Who }
  | { kind: 'code'; who: Who; old: boolean }
  | { kind: 'choose'; who: Who; code: string; wrong: { easy: string } | 'differ' | null; first: string | null }
  | { kind: 'said'; done: boolean; icon?: LucideIcon; title: string; body: string; ms: number; again?: Who };

/** Why the server did not take a step: no line, in a moment again, or enough of this person's for today. */
type Why = 'off' | 'wait' | 'full';
type Stage = 'loading' | 'connect' | 'gone' | 'off' | 'unread' | 'ready';

export function PinApp({ lang }: { lang: string | null }): ReactNode {
  const t = useT();
  const i18n = useI18n();
  const [stage, setStage] = useState<Stage>('loading');
  const [read, setRead] = useState<PinNames | null>(null);
  const [view, setView] = useState<View>({ kind: 'names' });
  const [line, setLine] = useState<Line>('on');
  const [kept, setKept] = useState(() => pressesKept().length);
  /** The kept presses the server did not take when they were sent last. */
  const left = useRef<ReadonlySet<string>>(new Set());
  /** Kept, and not refused yet: these go first, and a new press joins them. */
  const fresh = useCallback(() => pressesKept().filter((one) => !left.current.has(one.key)), []);
  /** Since when the server says "in a moment", and whether that was too long ago. */
  const waitsSince = useRef<number | null>(null);
  const [stuck, setStuck] = useState(false);
  const [busy, setBusy] = useState(false);
  const [touched, setTouched] = useState(0);
  const [pairing, setPairing] = useState<'wrong' | 'old' | 'wait' | 'off' | null>(null);
  const [connected, setConnected] = useState(false);
  /** The server's clock against this tablet's, so a clock set wrong here does no harm. */
  const ahead = useRef(0);
  const [minute, setMinute] = useState(() => Date.now());
  const token = useRef(tokenKept());
  const language = lang ?? document.documentElement.lang;
  /** Which visit this is: an answer to one that is over is not drawn. */
  const visit = useRef(0);

  const now = (): number => Date.now() + ahead.current;
  const show = (next: View): void => {
    setView(next);
    setTouched((n) => n + 1);
  };
  const home = useCallback((): void => {
    visit.current += 1;
    setBusy(false);
    setView({ kind: 'names' });
  }, []);

  // ── The line: kept presses first, then the names ───────────────────────
  const syncing = useRef<Promise<void> | null>(null);
  /** Whether the names were drawn since the page was opened. */
  const drawn = useRef(false);
  const [sent, setSent] = useState(0);
  const sync = useCallback((): Promise<void> => {
    const draw = async (answer: PinNames, clockAhead: number): Promise<void> => {
      ahead.current = clockAhead;
      await addPinWords(i18n, answer.language);
      applyDirection(await takeWords(i18n, answer.language, answer.i18n));
      if (ACCENTS.has(answer.accent)) document.documentElement.dataset['accent'] = answer.accent;
      document.title = answer.business.name === '' ? answer.title : `${answer.title} · ${answer.business.name}`;
      drawn.current = true;
      setRead(answer);
      setMinute(Date.now() + ahead.current);
      setStage('ready');
    };
    const run = async (): Promise<void> => {
      const device = token.current;
      if (device === null) return setStage('connect');
      try {
        // Asked first whether the line is back at all: "Sending" is said only when it is.
        if (pressesKept().length > 0) await api.names(device, fresh().length, language);
        const refused = new Set<string>();
        let some = false;
        for (;;) {
          // Those refused before go last, so they hold up none that is new.
          const waiting = [...fresh(), ...pressesKept().filter((one) => left.current.has(one.key))].filter((one) => !refused.has(one.key));
          if (waiting.length === 0) break;
          if (!left.current.has(waiting[0]!.key)) setLine('sending');
          const part = waiting.slice(0, PART);
          const { taken } = await api.queue(device, part, waiting.length > part.length);
          for (const one of part) if (!taken.includes(one.key)) refused.add(one.key);
          dropPresses(taken);
          some ||= taken.length > 0;
          setKept(pressesKept().length);
        }
        left.current = refused;
        if (some) setSent((n) => n + 1);
        const answer = await api.names(device, fresh().length, language);
        waitsSince.current = null;
        setStuck(false);
        await draw(answer, Date.parse(answer.now) - Date.now());
        setLine('on');
        if (answer.keeps === true) {
          keepRead({ read: answer, ahead: ahead.current });
          void keepPage();
        } else {
          forgetRead();
          void letPageGo();
        }
      } catch (caught) {
        if (caught instanceof Unconnected) {
          forgetRead();
          setStage((was) => (was === 'connect' ? was : 'gone'));
          home();
        } else if (caught instanceof SwitchedOff) {
          forgetRead();
          setStage((was) => (was === 'connect' ? was : 'off'));
          home();
        } else {
          const wait = caught instanceof NoLine && caught.wait;
          setLine(wait ? 'wait' : 'off');
          if (wait) {
            waitsSince.current ??= Date.now();
            setStuck(Date.now() - waitsSince.current >= STUCK_MS);
          }
          // Opened anew without a signal: the names it had stand there, and every press is kept.
          const held = drawn.current ? null : readKept();
          if (held !== null) await draw(held.read, held.ahead);
          setStage((was) => (was === 'loading' ? 'unread' : was));
        }
      }
    };
    syncing.current ??= run().finally(() => {
      syncing.current = null;
    });
    return syncing.current;
  }, [fresh, home, i18n, language]);

  useEffect(() => {
    void sync();
    const back = (): void => {
      if (document.visibilityState === 'visible') void sync();
    };
    window.addEventListener('online', back);
    document.addEventListener('visibilitychange', back);
    return () => {
      window.removeEventListener('online', back);
      document.removeEventListener('visibilitychange', back);
    };
  }, [sync]);
  useEffect(() => {
    // Somebody may have touched "Connect" on a tablet that is connected: it goes on asking.
    if (stage === 'connect' && token.current === null) return undefined;
    const timer = setInterval(() => void sync(), line === 'off' || line === 'wait' ? TRY_MS : READ_MS);
    return () => clearInterval(timer);
  }, [line, stage, sync]);
  useEffect(() => {
    if (sent === 0) return undefined;
    const timer = setTimeout(() => void sync(), JUDGED_MS);
    return () => clearTimeout(timer);
  }, [sent, sync]);
  useEffect(() => {
    const timer = setInterval(() => setMinute((was) => (Math.trunc(was / 60_000) === Math.trunc(now() / 60_000) ? was : now())), 1_000);
    return () => clearInterval(timer);
  }, []);

  // ── Connecting it ──────────────────────────────────────────────────────
  async function connect(code: string): Promise<void> {
    setBusy(true);
    try {
      const answer = await api.pair(code, language);
      if ('token' in answer) {
        token.current = answer.token;
        keepToken(answer.token);
        setPairing(null);
        setConnected(true);
        await syncing.current;
        await sync();
      } else setPairing(answer.state);
    } catch {
      setPairing('off');
    }
    setBusy(false);
  }
  useEffect(() => {
    if (!connected || read === null || stage !== 'ready') return;
    setConnected(false);
    show({ kind: 'said', done: true, title: t('xPin:connect.done', 'Connected: {place}', { place: read.place }), body: t('xPin:connect.doneBody', 'Everybody at this place can clock in here now.'), ms: NOTED_MS });
  }, [connected, read, stage, t]);

  // ── A visit ────────────────────────────────────────────────────────────
  /** Runs one step of a visit; what comes back after it is over is not drawn. `without`: what is done when the server did not take it, whatever its reason. */
  async function step(ask: (device: string) => Promise<() => void>, without: (here: boolean, why: Why) => void | Promise<void>): Promise<void> {
    const mine = (visit.current += 1);
    setBusy(true);
    try {
      const draw = await ask(token.current!);
      if (mine === visit.current) draw();
    } catch (caught) {
      if (caught instanceof Unconnected || caught instanceof SwitchedOff) {
        await without(false, 'off');
        forgetRead();
        setStage(caught instanceof Unconnected ? 'gone' : 'off');
        home();
      } else if (caught instanceof NoRoom) await without(mine === visit.current, 'full');
      else {
        const why = caught instanceof NoLine && caught.wait ? 'wait' : 'off';
        setLine(why);
        await without(mine === visit.current, why);
      }
    }
    if (mine === visit.current) setBusy(false);
  }

  const say: Say = { language: read?.language ?? 'en-US', zone: read?.zone ?? 'UTC', now: minute };
  const noted = (at: number, body: string, again?: Who): void => show({ kind: 'said', done: false, title: t('xPin:noted.title', 'Noted {time}.', { time: clock(say, at) }), body, ms: NOTED_MS, ...(again === undefined ? {} : { again }) });
  const leadWill = (): string => t('xPin:noted.body', 'Your lead will check it.');

  function typed(who: Who, pin: string): void {
    // The tablet checks nothing itself: without a line it asks what to keep.
    const blind = (here: boolean): void => {
      if (here) show({ kind: 'acts', who, pin, ticket: null, opened: null, acts: read!.acts });
    };
    if (line !== 'on' || fresh().length > 0) return blind(true);
    void step(async (device) => {
      const answer = await api.open(device, who.person, pin);
      return () => {
        if (answer.state === 'none') show({ kind: 'none', who });
        else if (answer.state === 'noted') noted(Date.parse(answer.at), leadWill(), who);
        else show({ kind: 'acts', who, pin, ticket: answer.ticket, opened: answer.state === 'open' ? answer : null, acts: answer.acts });
      };
    }, blind);
  }

  function pressed(on: Extract<View, { kind: 'acts' }>, act: PinAct): void {
    const at = now();
    const about = { person: on.who.person, act: act.id, key: pressKey(), saidAt: new Date(at).toISOString() };
    const keep = async (here: boolean, why: Why = line === 'wait' ? 'wait' : 'off'): Promise<void> => {
      keepPress({ ...about, by: on.who.by, sealed: await lockPin(read!.lock, on.pin, about) });
      if (why === 'full') left.current = new Set([...left.current, about.key]);
      setKept(pressesKept().length);
      if (!here) return;
      const said = {
        off: t('xPin:noted.later', 'It is checked when the line is back.'),
        wait: stuck ? t('xPin:noted.stuck', 'It stays on this tablet until it works again. Tell your lead.') : t('xPin:noted.soon', 'It is checked in a moment.'),
        full: t('xPin:noted.left', 'It stays on this tablet and goes later by itself. Tell your lead.'),
      };
      noted(at, said[why]);
    };
    if (on.ticket === null) {
      setBusy(true);
      void keep(true).finally(() => {
        setBusy(false);
        // It may be back by now; then this press goes at once.
        void sync();
      });
      return;
    }
    void step(async (device) => {
      let answer = await api.act(device, { ...about, ticket: on.ticket! });
      if (answer.state === 'over') {
        // The ticket ran out while somebody stood there: the same press, with a new one.
        const again = await api.open(device, on.who.person, on.pin);
        if (again.state === 'open' || again.state === 'alike') answer = await api.act(device, { ...about, ticket: again.ticket });
      }
      // No ticket for it any more: it goes the way of a press without a signal, and the lead finds it.
      if (answer.state === 'over') await keep(false);
      return () => {
        if (answer.state === 'over') {
          noted(at, leadWill());
          return void sync();
        }
        const said = Date.parse(answer.at);
        if (answer.state === 'noted') noted(said, leadWill());
        else show({ kind: 'said', done: true, title: act.done === null ? `${act.label}, ${clock(say, said)}` : act.done.replace('{time}', clock(say, said)), body: on.opened?.name ?? on.who.name, ms: DONE_MS });
        void sync();
      };
    }, keep);
  }

  const noLineNow = (here: boolean, why: Why): void => {
    if (!here) return;
    show({
      kind: 'said',
      done: false,
      icon: Info,
      title: why === 'off' ? t('xPin:code.off', 'No connection.') : t('xPin:line.wait', 'One moment.'),
      body: why === 'off' ? t('xPin:code.offBody', 'A start code needs one. Try again when it is back.') : stuck ? t('xPin:gone.body', 'Ask your lead.') : t('xPin:code.wait', 'Try again in a minute.'),
      ms: NOTED_MS,
    });
  };
  function coded(who: Who, code: string, pin?: string): void {
    void step(async (device) => {
      const answer = await api.setUp(device, who.person, code, pin);
      return () => {
        if (answer.state === 'choose') show({ kind: 'choose', who, code, wrong: null, first: null });
        else if (answer.state === 'easy') show({ kind: 'choose', who, code, wrong: { easy: pin ?? '' }, first: null });
        else if (answer.state === 'old') show({ kind: 'code', who, old: true });
        else if (answer.state === 'noted') noted(Date.parse(answer.at), leadWill());
        else if (answer.state === 'later') show({ kind: 'said', done: false, icon: Info, title: t('xPin:code.later', 'Not possible here just now.'), body: t('xPin:gone.body', 'Ask your lead.'), ms: NOTED_MS });
        // They came to clock in, so they go on as if they had typed it.
        else show({ kind: 'acts', who, pin: pin ?? '', ticket: answer.ticket, opened: { ...answer, state: 'open', newCode: null }, acts: answer.acts, chosen: true });
      };
    }, noLineNow);
  }

  // ── What is drawn ──────────────────────────────────────────────────────
  const touch = { onPointerDownCapture: () => setTouched((n) => n + 1), onKeyDownCapture: () => setTouched((n) => n + 1) };

  const says = line === 'wait' && stuck ? 'stuck' : line === 'on' && kept > 0 && left.current.size > 0 ? 'left' : line;
  if (stage === 'loading') return <div className="x-pin" aria-busy="true" />;
  if (stage === 'unread')
    return (
      <div className="x-pin">
        <Strip line={says} kept={kept} />
        <Said icon={Info} title={says === 'stuck' ? t('xPin:line.stuck', 'This tablet is not working just now. Tell your lead.') : line === 'wait' ? t('xPin:line.wait', 'One moment.') : t('x:ending.offline', 'This page could not be reached.')} body={t('xPin:gone.retry', 'It tries again by itself.')} />
      </div>
    );
  // What was pressed here and is not sent yet stays, and is said.
  const waits = kept === 0 ? null : <Strip line="held" kept={kept} />;
  if (stage === 'off')
    return (
      <div className="x-pin">
        {waits}
        <Said icon={Tablet} title={t('xPin:gone.off', 'This tablet is switched off just now.')} body={t('xPin:gone.body', 'Ask your lead.')} />
      </div>
    );
  if (stage === 'gone')
    return (
      <div className="x-pin">
        {waits}
        <Said icon={Tablet} title={t('xPin:gone.title', 'This tablet is not connected.')} body={t('xPin:gone.body', 'Ask your lead.')}>
          <button type="button" className="x-pin-button" onClick={() => setStage('connect')}>
            {t('xPin:connect.title', 'Connect this tablet')}
          </button>
        </Said>
      </div>
    );
  if (stage === 'connect' || read === null)
    return (
      <div className="x-pin">
        <DigitEntry
          who={null}
          title={t('xPin:connect.title', 'Connect this tablet')}
          body={
            pairing === 'old'
              ? t('xPin:connect.old', 'These six digits have run out. They live for 10 minutes. Ask for new ones.')
              : pairing === 'wrong'
                ? t('xPin:connect.wrong', 'These six digits do not fit. Type them again.')
                : pairing === 'wait'
                  ? t('xPin:connect.wait', 'Too many tries. Wait ten minutes.')
                  : pairing === 'off'
                    ? t('x:ending.offlineBody', 'Check your connection and try again.')
                    : t('xPin:connect.body', 'Type the six digits from your lead’s screen.')
          }
          wrong={pairing !== null}
          length={6}
          open
          busy={busy}
          onAll={(code) => void connect(code)}
        />
      </div>
    );

  const time = <span className="x-pin-clock">{clock(say, minute)}</span>;
  const head = (close: boolean): ReactNode => (
    <header className="x-pin-head">
      <Brand business={read.business} place={read.place} />
      {time}
      {close ? (
        <button type="button" className="x-pin-button x-pin-close" aria-label={t('xPin:acts.close', 'Back to the names')} onClick={home}>
          <Icon of={X} size={30} />
        </button>
      ) : null}
    </header>
  );
  const strip = <Strip line={says} kept={kept} />;
  const runs = (ms: number): ReactNode => (busy ? <div className="x-pin-time" data-busy="" /> : <RunsOut ms={ms} touched={touched} onOver={home} />);

  if (view.kind === 'names')
    return (
      <div className="x-pin">
        {strip}
        <header className="x-pin-head" data-first="">
          <Brand business={read.business} place={read.place} />
          <div className="x-pin-now">
            <b>{clock(say, minute)}</b>
            <span>{longDay(say)}</span>
          </div>
        </header>
        {read.people === null ? (
          <NumberEntry onNumber={(number) => show({ kind: 'pin', who: { person: number, by: 'number', name: number } })} />
        ) : (
          <NameList read={read} people={read.people} say={say} onWho={(one) => show({ kind: 'pin', who: { person: one.key, by: 'row', name: one.name } })} />
        )}
      </div>
    );

  if (view.kind === 'said')
    return (
      <div className="x-pin" {...touch}>
        {strip}
        {head(false)}
        <Said icon={view.icon ?? (view.done ? CircleCheck : ClipboardCheck)} done={view.done} title={view.title} body={view.body} live>
          {view.again === undefined ? null : (
            <button type="button" className="x-pin-button" onClick={() => show({ kind: 'pin', who: view.again! })}>
              {t('xPin:noted.again', 'Type my PIN again')}
            </button>
          )}
        </Said>
        {/* What is said goes by itself: a touch does not hold it. */}
        <RunsOut key={view.title} ms={view.ms} touched={0} onOver={home} />
      </div>
    );

  if (view.kind === 'acts')
    return (
      <div className="x-pin" {...touch}>
        {runs(IDLE_MS)}
        {strip}
        {head(true)}
        <Acts who={view.who.by === 'row' ? view.who.name : null} chosen={view.chosen === true ? view.who.by : null} opened={view.opened} acts={view.acts} say={say} busy={busy} onAct={(act) => pressed(view, act)} />
      </div>
    );

  if (view.kind === 'none')
    return (
      <div className="x-pin" {...touch}>
        {runs(IDLE_MS)}
        {strip}
        {head(false)}
        <main className="x-pin-none">
          <h1>
            <bdi>{view.who.name}</bdi>
          </h1>
          <p className="x-pin-text">
            <b>{t('xPin:none.body', 'Ask your lead for a start code.')}</b>
          </p>
          <div>
            <NotYou onClick={home} />
            <button type="button" className="x-pin-button" data-look="only" onClick={() => show({ kind: 'code', who: view.who, old: false })}>
              {t('xPin:none.have', 'I have a code')}
            </button>
          </div>
        </main>
      </div>
    );

  const six = read.digits === 6;
  return (
    <div className="x-pin" {...touch}>
      {runs(IDLE_MS)}
      {strip}
      {head(false)}
      {view.kind === 'pin' ? (
        <DigitEntry key="pin" who={view.who.name} title={null} body={six ? t('xPin:pin.six', 'Your six digits') : t('xPin:pin.four', 'Your four digits')} length={read.digits} busy={busy} onAll={(pin) => typed(view.who, pin)} onBack={home}>
          {/* It stands here for everybody, so it tells nothing of who has no PIN yet: they are asked for digits they never chose. */}
          <button type="button" className="x-pin-button" onClick={() => show({ kind: 'code', who: view.who, old: false })}>
            {t('xPin:pin.start', 'I have a start code')}
          </button>
        </DigitEntry>
      ) : view.kind === 'code' ? (
        <DigitEntry
          key={`code-${String(view.old)}`}
          who={view.who.name}
          title={t('xPin:code.title', 'Type your start code')}
          body={view.old ? t('xPin:code.old', 'This start code is older than 24 hours. Ask your lead for a new one.') : t('xPin:code.body', 'Six digits, from your lead.')}
          wrong={view.old}
          length={6}
          open
          busy={busy}
          onAll={(code) => coded(view.who, code)}
          onBack={home}
        />
      ) : view.first === null ? (
        <DigitEntry
          key="choose"
          who={view.who.name}
          title={six ? t('xPin:choose.six', 'Choose six digits') : t('xPin:choose.four', 'Choose four digits')}
          body={
            view.wrong === null
              ? t('xPin:choose.body', 'Only you know them.')
              : view.wrong === 'differ'
                ? t('xPin:choose.differ', 'The two were not the same. Start again.')
                : t('xPin:choose.easy', '{digits} is easy to guess. Take another one.', { digits: view.wrong.easy })
          }
          wrong={view.wrong !== null}
          length={read.digits}
          busy={busy}
          onAll={(pin) => show({ ...view, first: pin })}
          onBack={home}
        />
      ) : (
        <DigitEntry
          key="again"
          who={view.who.name}
          title={t('xPin:choose.again', 'Once more, the same')}
          body=""
          length={read.digits}
          busy={busy}
          onAll={(pin) => (pin === view.first ? coded(view.who, view.code, pin) : show({ ...view, first: null, wrong: 'differ' }))}
          onBack={home}
        />
      )}
    </div>
  );
}

function Said({ icon, title, body, done = false, live = false, children }: { icon: LucideIcon; title: string; body: string; done?: boolean; live?: boolean; children?: ReactNode }): ReactNode {
  return (
    <main className="x-pin-said" data-done={done ? '' : undefined}>
      <div role={live ? 'status' : undefined}>
        <Icon of={icon} size={72} />
        <h1>{title}</h1>
        <p>{body}</p>
      </div>
      {children}
    </main>
  );
}
