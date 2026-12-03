// SPDX-License-Identifier: MIT
/**
 * THE CONTRACT BUTTON: every press that creates a payment duty.
 *
 * "Order and pay", "Book and pay", and the press again after a price moved
 * or a code ended are all this one button. It carries the kit's class and
 * mark (`kit-contract`, `data-kit-contract`), so the skin guard pins its
 * face and colours where no skin rule or skin token reaches: the app's own
 * text face (`--app-font-text`), the app's own colours (`--app-contract-*`),
 * no small capitals, no skin outline. Its words are a string and never the
 * amount: the total is shown above it, in the app's mono face.
 *
 * The app's own classes may lay it out; any skin class (`sk-…`) passed in is
 * dropped. It takes no `style`: a token value is never written inline.
 * Draw it outside every slot. `@adminiumjs/skin-kit/contract.css` gives it the
 * same look with no skin on.
 *
 * It never takes the native `disabled`: a disabled button leaves the tab
 * order, and in Chromium a pressed button that becomes disabled drops focus
 * to the page, so a keyboard or screen-reader user loses their place while
 * the press runs and after it fails. Instead:
 *  - `busy`: a press is under way. The button keeps focus, says so
 *    (`aria-busy`, `aria-disabled`), and swallows another press;
 *  - `unavailable`: it can't be pressed yet (artwork missing, a field to
 *    fill). It stays in the tab order, says so (`aria-disabled`), swallows
 *    the press, form submission included, and names why (`reasonId`, the
 *    id of the app's own words, read as its description).
 * The app draws both states through its `--app-contract-*` tokens
 * (`.kit-contract[aria-disabled="true"]`).
 *
 * `icon`: a small picture before the words (a lock, a cart). Decorative,
 * hidden from screen readers, and inside the button, so the skin guard
 * pins it with the rest.
 */
import type { MouseEvent, ReactNode } from 'react';
import { CONTRACT_BUTTON } from './locks.js';

export interface ContractButtonProps {
  /** The button's words ("Order and pay"): no figure, no currency sign. */
  children: string;
  type?: 'submit' | 'button';
  onClick?: () => void;
  /** It can't be pressed now: stays focusable, says so, and swallows the press. */
  unavailable?: boolean;
  /** The id of the app's own words saying why it is unavailable: its description while it is. */
  reasonId?: string;
  /** The same as `unavailable` (the button is never natively disabled). */
  disabled?: boolean;
  /** A press is under way: the button keeps focus, can't be pressed again, and says so to a screen reader. */
  busy?: boolean;
  /** A decorative picture before the words; hidden from screen readers. */
  icon?: ReactNode;
  /** The app's own classes, for layout. */
  className?: string;
  id?: string;
  form?: string;
  name?: string;
  value?: string;
  'aria-describedby'?: string;
}

/** The app's classes, with any skin class taken out. */
function ownClasses(className: string | undefined): string {
  const own = (className ?? '').split(/\s+/).filter((name) => name !== '' && !name.startsWith('sk-') && name !== CONTRACT_BUTTON.className);
  return [CONTRACT_BUTTON.className, ...own].join(' ');
}

/** The class of the decorative picture before the words. */
export const CONTRACT_ICON_CLASS = 'kit-contract-icon';

export function ContractButton({
  children,
  type = 'submit',
  onClick,
  unavailable = false,
  reasonId,
  disabled = false,
  busy = false,
  icon,
  className,
  id,
  form,
  name,
  value,
  'aria-describedby': describedBy,
}: ContractButtonProps): ReactNode {
  const off = unavailable || disabled;
  const held = off || busy;
  const described = [describedBy, off ? reasonId : undefined].filter((one): one is string => one !== undefined && one !== '').join(' ');
  const press = (event: MouseEvent<HTMLButtonElement>): void => {
    // A press while busy or unavailable does nothing: no second order, no form sent.
    if (held) {
      event.preventDefault();
      return;
    }
    onClick?.();
  };
  return (
    <button
      type={type}
      className={ownClasses(className)}
      {...{ [CONTRACT_BUTTON.attribute]: '' }}
      {...(held ? { 'aria-disabled': true } : {})}
      {...(busy ? { 'aria-busy': true } : {})}
      onClick={press}
      {...(id === undefined ? {} : { id })}
      {...(form === undefined ? {} : { form })}
      {...(name === undefined ? {} : { name })}
      {...(value === undefined ? {} : { value })}
      {...(described === '' ? {} : { 'aria-describedby': described })}
    >
      {icon === undefined || icon === null || icon === false ? null : (
        <span className={CONTRACT_ICON_CLASS} aria-hidden="true">
          {icon}
        </span>
      )}
      {children}
    </button>
  );
}
