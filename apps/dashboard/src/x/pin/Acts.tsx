// SPDX-License-Identifier: MIT
/**
 * After the PIN: a word of welcome, what the person's own row says, and what
 * they may press. The likely ones are large, the others stand under
 * "Something else", and none is ever missing. Where the tablet knows nothing
 * (no signal, or it tells nobody about PINs now), it asks and says no more.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useT } from '@adminium/i18n/react';
import { ChevronDown, ChevronUp } from 'lucide-react';

import { Icon } from '../parts.js';
import type { PinAct, PinOpen, PinShown } from './api.js';
import { ActButton } from './parts.js';
import { clock, dayWord, span, valueText, type Say } from './say.js';

/** "This week {value}", the value in figures of one width. */
function Shown({ one, say }: { one: PinShown; say: Say }): ReactNode {
  const t = useT();
  const value = valueText(say, one.value, { yes: t('xPin:acts.yes', 'yes'), no: t('xPin:acts.no', 'no') });
  return <Around label={one.label} value={one.value.kind === 'text' ? value : <span className="x-pin-figure">{value}</span>} />;
}

function Around({ label, value }: { label: string; value: ReactNode }): ReactNode {
  const [before, ...after] = label.split('{value}');
  return after.length === 0 ? (
    <>
      {label} {value}
    </>
  ) : (
    <>
      {before}
      {value}
      {after.join('')}
    </>
  );
}

export function Acts({ who, chosen, opened, acts, say, busy, onAct }: { who: string | null; /** Who has just chosen their PIN, by what they are found next time. */ chosen: 'row' | 'number' | null; opened: PinOpen | null; acts: PinAct[]; say: Say; busy: boolean; onAct: (act: PinAct) => void }): ReactNode {
  const t = useT();
  const [unfolded, setUnfolded] = useState<number | null>(null);
  const heading = useRef<HTMLHeadingElement | null>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  const likely = acts.filter((act) => act.first || act.extra);
  const big = opened === null || likely.length === 0 ? acts : likely;
  const rest = acts.filter((act) => !big.includes(act));
  const hour = Number(clock(say, say.now).slice(0, 2));
  const name = opened === null ? '' : opened.name.split(' ')[0]!;
  const next = opened?.next ?? null;
  const by = opened?.newCode ?? null;
  return (
    <main className="x-pin-acts">
      <div>
        <h1 ref={heading} tabIndex={-1}>
          {opened === null
            ? t('xPin:acts.ask', 'What do you want to do?')
            : hour < 12
              ? t('xPin:acts.morning', 'Good morning, {name}.', { name })
              : hour < 18
                ? t('xPin:acts.hello', 'Hello, {name}.', { name })
                : t('xPin:acts.evening', 'Good evening, {name}.', { name })}
        </h1>
        {opened === null ? (
          who === null ? null : (
            <p className="x-pin-text">
              <bdi>{who}</bdi>
            </p>
          )
        ) : (
          <div className="x-pin-lines">
            {chosen === null ? null : (
              <p>
                <b>{t('xPin:choose.done', 'Your PIN is set.')}</b> {chosen === 'number' ? t('xPin:choose.doneNumber', 'Next time: your number, then these digits.') : t('xPin:choose.doneBody', 'Next time: your name, then these digits.')}
              </p>
            )}
            {next === null ? null : (
              <p>
                {next.starts === null || next.ends === null ? next.label : <Around label={next.label} value={<span className="x-pin-figure">{span(say, Date.parse(next.starts), Date.parse(next.ends))}</span>} />}
                {next.says === null ? null : (
                  <>
                    {', '}
                    <bdi>{next.says}</bdi>
                  </>
                )}
              </p>
            )}
            {opened.shows.map((one, i) =>
              one.more.length === 0 ? (
                <p key={i}>
                  <Shown one={one} say={say} />
                </p>
              ) : (
                <div key={i}>
                  <button type="button" className="x-pin-unfold" aria-expanded={unfolded === i} onClick={() => setUnfolded(unfolded === i ? null : i)}>
                    <span>
                      <Shown one={one} say={say} />
                    </span>
                    <Icon of={unfolded === i ? ChevronUp : ChevronDown} size={26} />
                  </button>
                  {unfolded === i ? (
                    <div className="x-pin-more">
                      {one.more.map((under, u) => (
                        <p key={u}>
                          <Shown one={under} say={say} />
                        </p>
                      ))}
                    </div>
                  ) : null}
                </div>
              ),
            )}
            {by === null ? null : (
              <p>
                {by.by === null
                  ? t('xPin:acts.newCode', 'Your start code was made new on {day}', { day: dayWord(say, Date.parse(by.at)) })
                  : t('xPin:acts.newCodeBy', '{who} made you a new start code on {day}', { who: by.by, day: dayWord(say, Date.parse(by.at)) })}
              </p>
            )}
          </div>
        )}
      </div>
      <div className="x-pin-big" data-count={big.length}>
        {big.map((act) => (
          <ActButton key={act.id} act={act} look={big.length === 1 ? 'only' : 'big'} busy={busy} onClick={() => onAct(act)} />
        ))}
      </div>
      {rest.length === 0 ? null : (
        <section>
          <h2>{t('xPin:acts.else', 'Something else')}</h2>
          <div className="x-pin-rest">
            {rest.map((act) => (
              <ActButton key={act.id} act={act} look="small" busy={busy} onClick={() => onAct(act)} />
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
