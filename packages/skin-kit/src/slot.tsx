// SPDX-License-Identifier: MIT
/**
 * A SLOT POINT, made once per app: where the app hands a part of its chrome
 * to its look.
 *
 * `makeSlot` gives the app its `Slot` component. Each slot is given its props
 * and its own words in the shopper's language (`t`, from the app's
 * messages), and is drawn by the worn skin package when there is one (the
 * kit's `SkinSlot`), with the app's own drawing as the fallback, and by the
 * app's own drawing otherwise.
 *
 * Two elements, always: the app's wrapper (`display: contents` in the app's
 * CSS, so it draws no box; it marks where a slot's DOM begins and ends with
 * `data-slot`), and inside it the kit's own frame (`data-kit-slot`), the
 * element that contains the skin. A frame drawn as `display: contents`
 * can't contain anything, so the kit draws the app's own part there instead.
 */
import type { ComponentType, ReactNode } from 'react';
import { SkinSlot } from './react.js';

/** A slot's own words, each in the shopper's language. */
type SlotWords = Readonly<Record<string, string>>;

export interface MakeSlotOptions<P extends { [K in keyof P]: { t: SlotWords } }, T> {
  /** The app's wrapper class (`display: contents`). */
  className: string;
  /** Each slot's own words, from the app's messages. */
  words: { [K in keyof P]: (t: T) => P[K]['t'] };
  /** The app's message function (a hook: called while drawing). */
  useT: () => T;
  /** The app's own drawing of a slot, for the look in force (a hook: called while drawing). */
  useDrawing: <K extends keyof P>(id: K) => ComponentType<P[K]>;
}

/** The app's `Slot`: `<Slot id="home.hero" props={…} />`. */
export function makeSlot<P extends { [K in keyof P]: { t: SlotWords } }, T>(options: MakeSlotOptions<P, T>): <K extends keyof P & string>(input: { id: K; props: Omit<P[K], 't'> }) => ReactNode {
  return function Slot<K extends keyof P & string>({ id, props }: { id: K; props: Omit<P[K], 't'> }): ReactNode {
    const t = options.useT();
    const Draw = options.useDrawing(id);
    const all = { ...props, t: options.words[id](t) } as unknown as P[K];
    return (
      <div className={options.className} data-slot={id}>
        <SkinSlot name={id} props={all as unknown as Record<string, unknown>} fallback={<Draw {...(all as P[K] & object)} />} />
      </div>
    );
  };
}
