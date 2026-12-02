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
 */
import type { ReactNode } from 'react';
import { CONTRACT_BUTTON } from './locks.js';

export interface ContractButtonProps {
  /** The button's words ("Order and pay"): no figure, no currency sign. */
  children: string;
  type?: 'submit' | 'button';
  onClick?: () => void;
  disabled?: boolean;
  /** A press is under way: the button can't be pressed again, and says so to a screen reader. */
  busy?: boolean;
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

export function ContractButton({ children, type = 'submit', onClick, disabled = false, busy = false, className, id, form, name, value, 'aria-describedby': describedBy }: ContractButtonProps): ReactNode {
  return (
    <button
      type={type}
      className={ownClasses(className)}
      {...{ [CONTRACT_BUTTON.attribute]: '' }}
      disabled={disabled || busy}
      {...(busy ? { 'aria-busy': true } : {})}
      {...(onClick === undefined ? {} : { onClick: () => onClick() })}
      {...(id === undefined ? {} : { id })}
      {...(form === undefined ? {} : { form })}
      {...(name === undefined ? {} : { name })}
      {...(value === undefined ? {} : { value })}
      {...(describedBy === undefined ? {} : { 'aria-describedby': describedBy })}
    >
      {children}
    </button>
  );
}
