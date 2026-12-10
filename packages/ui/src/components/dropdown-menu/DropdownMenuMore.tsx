// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The menu parts few menus draw: the choice-list radio item and the menu inside a menu. A module of their own so an
 * app's first paint, which draws plain menus, does not carry them (a bundler keeps a module whole in one chunk).
 */
import * as DropdownMenuPrimitive from '@radix-ui/react-dropdown-menu';
import { ChevronRight } from 'lucide-react';
import type * as React from 'react';

import { cn } from '../../lib/cn.js';
import { itemClasses } from './DropdownMenu.js';

/**
 * One choice of a radio group drawn as a choice list draws it: a round mark at the START (filled when chosen), the
 * label, and a quieter value at the end ("7 days … 4–10 Dec"). Same `menuitemradio` as `DropdownMenuRadioItem`;
 * only the look differs.
 */
export function DropdownMenuRadioDotItem({
  className,
  children,
  trailing,
  ...props
}: Omit<React.ComponentPropsWithRef<typeof DropdownMenuPrimitive.RadioItem>, 'style'> & { trailing?: React.ReactNode | undefined }) {
  return (
    <DropdownMenuPrimitive.RadioItem className={cn(itemClasses, 'group gap-2.5 py-2 font-semibold', className)} {...props}>
      <span
        aria-hidden="true"
        className="size-[15px] shrink-0 rounded-full border-[1.5px] border-fg-subtle group-data-[state=checked]:border-[4.5px] group-data-[state=checked]:border-accent"
      />
      <span data-part="choice" className="min-w-0 flex-1 truncate">
        {children}
      </span>
      {trailing ? <span className="ms-auto shrink-0 text-[11.5px] font-medium text-fg-muted">{trailing}</span> : null}
    </DropdownMenuPrimitive.RadioItem>
  );
}

/** A menu inside a menu (Download ▸ PNG, CSV, Excel). */
export const DropdownMenuSub = DropdownMenuPrimitive.Sub;

/** The item that opens a {@link DropdownMenuSub}: an arrow at the end, pointing the way the reading goes. */
export function DropdownMenuSubTrigger({
  className,
  children,
  icon,
  ...props
}: Omit<React.ComponentPropsWithRef<typeof DropdownMenuPrimitive.SubTrigger>, 'style'> & { icon?: React.ReactNode | undefined }) {
  return (
    <DropdownMenuPrimitive.SubTrigger className={cn(itemClasses, 'data-[state=open]:bg-surface-2', className)} {...props}>
      {icon ? (
        <span aria-hidden="true" className="flex items-center text-fg-muted">
          {icon}
        </span>
      ) : null}
      <span className="min-w-0 flex-1 truncate">{children}</span>
      <ChevronRight aria-hidden="true" className="ms-auto text-fg-muted rtl:-scale-x-100" />
    </DropdownMenuPrimitive.SubTrigger>
  );
}

/** The panel a {@link DropdownMenuSubTrigger} opens, drawn as the menu's own panel. */
export function DropdownMenuSubContent({ className, sideOffset = 4, ...props }: Omit<React.ComponentPropsWithRef<typeof DropdownMenuPrimitive.SubContent>, 'style'>) {
  return (
    <DropdownMenuPrimitive.Portal>
      <DropdownMenuPrimitive.SubContent
        sideOffset={sideOffset}
        className={cn('z-50 min-w-[150px] rounded-lg border border-border bg-surface p-1 shadow-menu', 'data-[state=closed]:animate-none', className)}
        {...props}
      />
    </DropdownMenuPrimitive.Portal>
  );
}
