// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE RIGHT PANEL'S CONTROLS: a section that opens and closes, a property
 * with its "Differs from Desktop" mark and "Reset to Desktop", a row of
 * choices (a radio group: one tab stop, the arrows choose, mirrored under
 * RTL), a list, a switch and a check box.
 */
import { useId, type KeyboardEvent, type ReactNode } from 'react';
import { ChevronDown, RotateCcw } from 'lucide-react';

import { t } from '../../../i18n/t.js';

export const FIELD = 'h-8 w-full min-w-0 rounded-[9px] border border-fg-subtle bg-surface-2 px-2.5 text-[12.5px] font-medium text-fg disabled:cursor-not-allowed disabled:opacity-55 read-only:opacity-75';
export const MONO = 'font-mono font-semibold';
export const QUIET = 'inline-flex h-6 items-center gap-1 rounded-md px-1.5 text-[11.5px] font-bold text-accent hover:bg-surface-2';
export const SEC_BUTTON =
  'inline-flex h-7 items-center gap-1 rounded-lg border border-border-strong bg-surface px-2.5 text-[12px] font-bold text-fg hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-45';

export function Section(props: { id: string; title: string; open: boolean; onToggle: () => void; children: ReactNode }): ReactNode {
  const body = `${props.id}-body`;
  return (
    <section data-sec={props.id} className="border-b border-border">
      <h3 className="m-0">
        <button type="button" aria-expanded={props.open} aria-controls={body} onClick={props.onToggle} className="flex min-h-10 w-full items-center gap-2 px-3.5 text-start text-[12.5px] font-extrabold text-fg hover:bg-surface-2">
          <span className="flex-1">{props.title}</span>
          <ChevronDown aria-hidden="true" className={`size-3.5 text-fg-subtle ${props.open ? 'rotate-180' : ''}`} />
        </button>
      </h3>
      {props.open ? (
        <div id={body} className="flex flex-col gap-3 px-3.5 pb-3.5">
          {props.children}
        </div>
      ) : null}
    </section>
  );
}

/** A property: its name, the frame's mark when it differs from Desktop, then its control and a note. */
export function Prop(props: { label: string; over?: boolean; onReset?: () => void; note?: ReactNode; disabled?: boolean; children: ReactNode }): ReactNode {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex min-h-5 items-center gap-1.5">
        {props.over === true ? <span role="img" aria-label={t('designer:canvas.style.differs', 'Differs from Desktop')} className="size-[7px] shrink-0 rounded-full bg-accent" /> : null}
        <span className="text-[12px] font-bold text-fg-muted">{props.label}</span>
        {props.over === true && props.onReset !== undefined ? <ResetButton label={props.label} onReset={props.onReset} disabled={props.disabled} /> : null}
      </div>
      {props.children}
      {props.note === undefined || props.note === null ? null : <p className="m-0 text-[11.5px] leading-[1.45] text-fg-muted">{props.note}</p>}
    </div>
  );
}

export function ResetButton(props: { label: string; onReset: () => void; disabled?: boolean | undefined }): ReactNode {
  return (
    <button type="button" disabled={props.disabled} aria-label={t('designer:canvas.style.resetOne', 'Reset to Desktop: {what}', { what: props.label })} onClick={props.onReset} className={`ms-auto ${QUIET}`}>
      <RotateCcw aria-hidden="true" className="size-3 rtl:-scale-x-100" />
      {t('designer:canvas.style.reset', 'Reset to Desktop')}
    </button>
  );
}

function isRtl(element: Element): boolean {
  return element.closest('[dir]')?.getAttribute('dir') === 'rtl';
}

/** A row of choices: a radio group. `value` may be none of them (nothing checked; the first takes the tab stop). */
export function Seg<V extends string | number>(props: { label: string; options: readonly { value: V; text: string }[]; value: V | undefined; onChange: (value: V) => void; disabled?: boolean; mono?: boolean }): ReactNode {
  const at = props.options.findIndex((option) => option.value === props.value);
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const back = isRtl(event.currentTarget) ? 'ArrowRight' : 'ArrowLeft';
    const next = isRtl(event.currentTarget) ? 'ArrowLeft' : 'ArrowRight';
    const from = Math.max(at, 0);
    let to: number;
    if (event.key === next || event.key === 'ArrowDown') to = (from + 1) % props.options.length;
    else if (event.key === back || event.key === 'ArrowUp') to = (from - 1 + props.options.length) % props.options.length;
    else return;
    event.preventDefault();
    const option = props.options[to];
    if (option === undefined) return;
    props.onChange(option.value);
    event.currentTarget.querySelectorAll<HTMLElement>('[role="radio"]')[to]?.focus();
  };
  return (
    <div role="radiogroup" aria-label={props.label} onKeyDown={props.disabled === true ? undefined : onKeyDown} className="inline-flex max-w-full flex-wrap gap-0.5 self-start rounded-[10px] bg-surface-3 p-0.5">
      {props.options.map((option, index) => {
        const on = index === at;
        return (
          <button
            key={String(option.value)}
            type="button"
            role="radio"
            aria-checked={on}
            tabIndex={index === Math.max(at, 0) ? 0 : -1}
            disabled={props.disabled}
            onClick={() => props.onChange(option.value)}
            className={`inline-flex h-7 shrink-0 items-center justify-center whitespace-nowrap rounded-lg px-[9px] text-[12px] font-bold disabled:cursor-not-allowed disabled:opacity-55 ${props.mono === true ? `${MONO} min-w-[30px]` : ''} ${on ? 'bg-surface text-fg shadow-[0_1px_2px_rgba(20,20,35,.1),0_0_0_1px_var(--border)]' : 'text-fg-muted hover:text-fg'}`}
          >
            {option.text}
          </button>
        );
      })}
    </div>
  );
}

/** A list of choices: `none` names the empty choice (the theme's own value). */
export function Pick(props: { label: string; options: readonly { value: string; text: string }[]; value: string | undefined; none?: string; onChange: (value: string | undefined) => void; disabled?: boolean; mono?: boolean }): ReactNode {
  const known = props.value === undefined || props.options.some((option) => option.value === props.value);
  return (
    <select aria-label={props.label} disabled={props.disabled} value={props.value ?? ''} onChange={(event) => props.onChange(event.target.value === '' ? undefined : event.target.value)} className={`${FIELD} ${props.mono === true ? MONO : 'font-semibold'}`}>
      {props.none === undefined ? null : <option value="">{props.none}</option>}
      {known || props.value === undefined ? null : <option value={props.value}>{props.value}</option>}
      {props.options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.text}
        </option>
      ))}
    </select>
  );
}

export function Switch(props: { label: string; on: boolean; onChange: (on: boolean) => void; disabled?: boolean; over?: boolean; onReset?: () => void }): ReactNode {
  const id = useId();
  return (
    <div className="flex min-h-7 items-center gap-2.5">
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={props.on}
        disabled={props.disabled}
        onClick={() => props.onChange(!props.on)}
        className={`relative inline-flex h-5 w-[34px] shrink-0 items-center rounded-full p-0.5 disabled:cursor-not-allowed disabled:opacity-55 ${props.on ? 'justify-end bg-accent' : 'justify-start bg-fg-subtle'}`}
      >
        <span aria-hidden="true" className="size-4 rounded-full bg-surface shadow-[0_1px_2px_rgba(0,0,0,.2)]" />
      </button>
      <label htmlFor={id} className="cursor-pointer text-[12.5px] font-bold">
        {props.label}
      </label>
      {props.over === true ? <span role="img" aria-label={t('designer:canvas.style.differs', 'Differs from Desktop')} className="size-[7px] shrink-0 rounded-full bg-accent" /> : null}
      {props.over === true && props.onReset !== undefined ? <ResetButton label={props.label} onReset={props.onReset} disabled={props.disabled} /> : null}
    </div>
  );
}

export function Check(props: { label: string; checked: boolean; onChange: (checked: boolean) => void; disabled?: boolean }): ReactNode {
  return (
    <label className="flex min-h-7 cursor-pointer items-center gap-2 text-[12.5px] font-semibold">
      <input type="checkbox" checked={props.checked} disabled={props.disabled} onChange={(event) => props.onChange(event.target.checked)} className="size-4 accent-[var(--accent)]" />
      {props.label}
    </label>
  );
}
