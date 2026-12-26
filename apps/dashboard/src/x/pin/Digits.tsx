// SPDX-License-Identifier: MIT
/** A screen that takes a set number of digits and goes on by itself after the last. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Info } from 'lucide-react';

import { Icon } from '../parts.js';
import { Boxes, Face, NotYou, Pad } from './parts.js';

export function DigitEntry({
  who,
  title,
  body,
  wrong = false,
  length,
  open = false,
  busy,
  onAll,
  onBack,
  children,
}: {
  /** Whose digits: their name, or their number where the names are switched off. */
  who: string | null;
  title: string | null;
  body: string;
  /** The words say what did not work. */
  wrong?: boolean;
  length: number;
  /** A code is used up at once, so its digits are shown; a PIN never is. */
  open?: boolean;
  busy: boolean;
  onAll: (typed: string) => void;
  onBack?: (() => void) | undefined;
  /** Another way on, beside the way back. */
  children?: ReactNode;
}): ReactNode {
  const [typed, setTyped] = useState('');
  // Two quick touches come before the page is drawn again: what is typed is kept beside it.
  const now = useRef('');
  const heading = useRef<HTMLHeadingElement | null>(null);
  useEffect(() => heading.current?.focus({ preventScroll: true }), []);
  const take = (next: string): void => {
    if (busy || now.current.length >= length) return;
    now.current = next;
    setTyped(next);
    if (next.length === length) onAll(next);
  };
  const last = useRef(busy);
  useEffect(() => {
    // An answer that leaves this screen where it is asks for the digits anew.
    if (last.current && !busy) {
      now.current = '';
      setTyped('');
    }
    last.current = busy;
  }, [busy]);
  return (
    <main className="x-pin-type" data-asks={title === null ? undefined : ''} aria-busy={busy}>
      <div className="x-pin-left">
        {who === null ? null : (
          <div className="x-pin-id" data-small={title === null ? undefined : ''}>
            <Face name={who} size={title === null ? 76 : 60} />
            {title === null ? (
              <h1 ref={heading} tabIndex={-1}>
                <bdi>{who}</bdi>
              </h1>
            ) : (
              <b>
                <bdi>{who}</bdi>
              </b>
            )}
          </div>
        )}
        {title === null ? null : (
          <h1 ref={heading} tabIndex={-1} className="x-pin-ask">
            {title}
          </h1>
        )}
        {body === '' ? null : (
          <p className="x-pin-text" role={wrong ? 'alert' : undefined} data-wrong={wrong ? '' : undefined}>
            {wrong ? <Icon of={Info} size={26} /> : null}
            <span>{body}</span>
          </p>
        )}
        <Boxes typed={typed} length={length} open={open} />
        {onBack === undefined ? null : (
          <div className="x-pin-ways">
            <NotYou onClick={onBack} />
            {children}
          </div>
        )}
      </div>
      <Pad
        busy={busy}
        onDigit={(digit) => take(now.current + digit)}
        onDelete={() => {
          if (busy) return;
          now.current = now.current.slice(0, -1);
          setTyped(now.current);
        }}
      />
    </main>
  );
}
