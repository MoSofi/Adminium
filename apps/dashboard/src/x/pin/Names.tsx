// SPDX-License-Identifier: MIT
/** "Who are you?": those who come or go about now, then everybody of the place; or, with the names switched off, a number. */
import { useRef, useState, type ReactNode } from 'react';
import { useT } from '@adminium/i18n/react';

import type { PinName, PinNames } from './api.js';
import { Face, Pad } from './parts.js';
import { clock, type Say } from './say.js';

/** From here on the list is longer than the tablet: letters lead down it. */
const MANY = 24;
const STEPS = 7;

const firstOf = (name: string, language: string): string => ([...name.trim()][0] ?? '').toLocaleUpperCase(language);

/** The first letters there are, in at most seven steps: "A–C", "D–F", each with the first name it leads to. */
export function letterSteps(people: readonly PinName[], language: string): { label: string; key: string }[] {
  const letters: { letter: string; key: string }[] = [];
  for (const one of people) {
    const letter = firstOf(one.name, language);
    if (!letters.some((known) => known.letter === letter)) letters.push({ letter, key: one.key });
  }
  const size = Math.ceil(letters.length / STEPS);
  const steps: { label: string; key: string }[] = [];
  for (let i = 0; i < letters.length; i += size) {
    const part = letters.slice(i, i + size);
    steps.push({ label: part.length === 1 ? part[0]!.letter : `${part[0]!.letter}–${part.at(-1)!.letter}`, key: part[0]!.key });
  }
  return steps;
}

export function NameList({ read, people, say, onWho }: { read: PinNames; people: readonly PinName[]; say: Say; onWho: (who: PinName) => void }): ReactNode {
  const t = useT();
  const list = useRef<HTMLDivElement | null>(null);
  const near = people.filter((one) => one.near !== null).sort((a, b) => (a.near!.at ?? '').localeCompare(b.near!.at ?? ''));
  const many = people.length > MANY;
  const button = (one: PinName, around: boolean): ReactNode => {
    const at = around && one.near?.at != null ? clock(say, Date.parse(one.near.at)) : null;
    return (
      <button key={one.key} type="button" className="x-pin-name" data-who={around ? undefined : one.key} data-around={around ? '' : undefined} onClick={() => onWho(one)}>
        <Face name={one.name} size={52} />
        <span>
          <bdi className="x-pin-short" data-long={/\S{11,}/.test(one.name) ? '' : undefined}>
            {one.name}
          </bdi>
          {one.here || at !== null ? (
            <span className="x-pin-sub">
              {one.here ? (
                <span className="x-pin-here">
                  <i aria-hidden="true" />
                  {t('xPin:names.in', 'in')}
                </span>
              ) : null}
              {at === null ? null : <b>{one.near!.ends ? t('xPin:names.until', 'until {time}', { time: at }) : at}</b>}
            </span>
          ) : null}
        </span>
      </button>
    );
  };
  return (
    <main className="x-pin-names" data-many={many ? '' : undefined}>
      <div ref={list} className="x-pin-list">
        <h1 className="x-sr">{read.title}</h1>
        {near.length === 0 ? null : (
          <section>
            <h2>{t('xPin:names.around', 'Around now')}</h2>
            <div className="x-pin-grid" data-cols="around">
              {near.map((one) => button(one, true))}
            </div>
          </section>
        )}
        <section>
          <h2>{t('xPin:names.everybody', 'Everybody')}</h2>
          <div className="x-pin-grid">{people.map((one) => button(one, false))}</div>
        </section>
      </div>
      {many ? (
        <nav className="x-pin-letters" aria-label={t('xPin:names.letters', 'Letters')}>
          {letterSteps(people, read.language).map((step) => (
            <button
              key={step.key}
              type="button"
              className="x-pin-button"
              onClick={() => [...(list.current?.querySelectorAll<HTMLElement>('[data-who]') ?? [])].find((one) => one.dataset['who'] === step.key)?.scrollIntoView({ block: 'start' })}
            >
              {step.label}
            </button>
          ))}
        </nav>
      ) : null}
    </main>
  );
}

const NUMBER_MOST = 12;

/** With the names switched off nothing here says who works at this place. */
export function NumberEntry({ onNumber }: { onNumber: (typed: string) => void }): ReactNode {
  const t = useT();
  const [typed, setTyped] = useState('');
  return (
    <main className="x-pin-type">
      <div className="x-pin-left">
        <h1>{t('xPin:names.number', 'Type your staff number')}</h1>
        <div className="x-pin-number" dir="ltr" role="status">
          {typed}
        </div>
      </div>
      <Pad busy={false} onDigit={(digit) => setTyped((now) => (now.length < NUMBER_MOST ? now + digit : now))} onDelete={() => setTyped((now) => now.slice(0, -1))} onNext={() => typed !== '' && onNumber(typed)} />
    </main>
  );
}
