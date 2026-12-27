// SPDX-License-Identifier: MIT
/**
 * PUBLISHING A SITE.
 *
 * The toolbar at the end of the Designer's top bar, in its states: (a) unpublished
 * changes on a server that is online, (b) published with nothing new, (c) on
 * the desktop app or a local design, where Publish means "Show it at this
 * computer's address" and "Put it online" leads to the share and deploy
 * panels, (d) a remix never published ("Not online yet"); plus the warning
 * chip when visitors can't reach this server (its reason from the
 * server's reach). Preview as visitor sits before Publish.
 *
 * The Publish dialog: what the AI changed since the last publish,
 * listed by page with "Show" each, and "I've looked at these" before Publish
 * is allowed; "Publishing clears these marks." Nothing is blocked part by
 * part. A first publish says the site opens to anyone with its
 * address. Both say what anyone can see and where the forms go (from the
 * server, never counted here).
 *
 * A Publish the server refuses lists its reasons, each with
 * "Show me".
 */
import { useEffect, useId, useRef, useState, type ReactNode, type RefObject } from 'react';
import { ArrowRight, CircleCheck, CircleX, CloudOff, CloudUpload, ExternalLink, Eye, Globe, Inbox, Info, Monitor, Sparkles, TriangleAlert } from 'lucide-react';
import { Modal, ModalBody, ModalFooter, ModalHeader } from '@adminium/ui';

import { t } from '../../i18n/t.js';

export type PublishState = 'changes' | 'live' | 'local' | 'never';

export interface ReachProblem {
  /** "Visitors can't reach this server yet", in the words of whoever says why (Studio's, loaded with it). */
  title: string;
  /** The server's reason, in words. */
  text: string;
  /** Where to fix it. */
  link: { label: string; href: string };
}

export interface Refusal {
  text: string;
  onShow?: (() => void) | undefined;
  /** The step that fixes it, taken here: its button's words, and the step. */
  fix?: { label: string; run: () => void; busy?: boolean } | undefined;
}

export interface PublishBarProps {
  state: PublishState;
  /** Visitors can't reach this server yet: the chip replaces the state's. */
  unreached?: ReachProblem | null | undefined;
  /** The server refused the last Publish. */
  refused?: readonly Refusal[] | null | undefined;
  onDismissRefused?: () => void;
  onPreview: () => void;
  onPublish: () => void;
  /** (c) only. */
  onShowHere?: () => void;
  /** (c) only; absent where nothing here can put it online (a browser on `adminium design`): the button is left out. */
  onPutOnline?: (() => void) | undefined;
  /** Where the published site answers on this computer (a local design): opened in a tab of its own. */
  address?: string | undefined;
  busy?: boolean;
}

const CHIP = 'inline-flex h-7 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 text-xs font-bold';
export const BTN = 'inline-flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-[9px] px-3 text-[12.5px] font-bold disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none';
export const BTN_PRI = `${BTN} bg-accent text-accent-fg shadow-[0_2px_8px_color-mix(in_srgb,var(--accent)_30%,transparent)] hover:brightness-105`;
export const BTN_SEC = `${BTN} border border-border-strong bg-surface text-fg hover:bg-surface-2`;
const POP = 'absolute end-0 top-[calc(100%+8px)] z-50 flex flex-col gap-2.5 rounded-[14px] border border-border bg-surface p-3.5 shadow-[0_18px_44px_rgba(10,10,20,.22)]';

/** A small popover that closes on Escape and outside clicks and gives focus back to its trigger. */
function usePop(open: boolean, close: () => void, trigger: RefObject<HTMLElement | null>) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    box.current?.querySelector<HTMLElement>('a, button')?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      close();
      trigger.current?.focus();
    };
    const onDown = (event: MouseEvent) => {
      if (event.target instanceof Node && !box.current?.contains(event.target) && !trigger.current?.contains(event.target)) close();
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onDown);
    };
  }, [open, close, trigger]);
  return box;
}

export function PublishBar(props: PublishBarProps): ReactNode {
  const [reachOpen, setReachOpen] = useState(false);
  const reachTrigger = useRef<HTMLButtonElement>(null);
  const pubTrigger = useRef<HTMLButtonElement>(null);
  const reachBox = usePop(reachOpen, () => setReachOpen(false), reachTrigger);
  const refusedOpen = props.refused !== null && props.refused !== undefined && props.refused.length > 0;
  const refusedBox = usePop(refusedOpen, () => props.onDismissRefused?.(), pubTrigger);
  const titleId = useId();
  const live = props.state === 'live';

  let chip: ReactNode;
  if (props.unreached !== null && props.unreached !== undefined) {
    chip = (
      <button ref={reachTrigger} type="button" aria-haspopup="dialog" aria-expanded={reachOpen} onClick={() => setReachOpen((open) => !open)} className={`${CHIP} cursor-pointer border border-[color-mix(in_srgb,var(--warn)_55%,transparent)] bg-warn-soft text-warn`}>
        <TriangleAlert aria-hidden="true" className="size-3.5" />
        {props.unreached.title}
      </button>
    );
  } else if (live) {
    chip = (
      <span className={`${CHIP} bg-pos-soft text-fg`}>
        <CircleCheck aria-hidden="true" className="size-3.5 text-pos" />
        {t('designer:canvas.publish.live', 'Published · live to visitors')}
      </span>
    );
  } else if (props.state === 'never') {
    chip = (
      <span className={`${CHIP} bg-surface-3 text-fg-muted`}>
        <CloudOff aria-hidden="true" className="size-3.5" />
        {t('designer:canvas.publish.never', 'Not online yet')}
      </span>
    );
  } else {
    chip = (
      <span className={`${CHIP} bg-surface-3 text-fg-muted`}>
        <span aria-hidden="true" className="size-[7px] rounded-full bg-warn" />
        {t('designer:canvas.publish.changes', 'Unpublished changes')}
      </span>
    );
  }

  return (
    <div role="group" aria-label={t('designer:canvas.publish.aria', 'Publishing')} className="relative flex items-center gap-1.5">
      {chip}
      <button type="button" aria-label={t('designer:canvas.preview', 'Preview as visitor')} title={t('designer:canvas.preview', 'Preview as visitor')} onClick={props.onPreview} className="flex size-[34px] shrink-0 items-center justify-center rounded-[10px] border border-border-strong bg-surface text-fg hover:bg-surface-2">
        <Eye aria-hidden="true" className="size-4" />
      </button>
      {props.address === undefined ? null : (
        <a href={props.address} target="_blank" rel="noopener noreferrer" title={props.address} className={BTN_SEC}>
          <ExternalLink aria-hidden="true" className="size-[15px]" />
          {t('designer:canvas.publish.openHere', 'Open the site')}
        </a>
      )}
      {props.state === 'local' ? (
        <>
          {props.onPutOnline === undefined ? null : (
            <button type="button" onClick={props.onPutOnline} className={BTN_SEC}>
              <CloudUpload aria-hidden="true" className="size-[15px]" />
              {t('designer:canvas.publish.putOnline', 'Put it online')}
            </button>
          )}
          <button ref={pubTrigger} type="button" disabled={props.busy === true} aria-haspopup="dialog" aria-expanded={refusedOpen ? true : undefined} onClick={props.onShowHere} className={BTN_PRI}>
            <Monitor aria-hidden="true" className="size-[15px]" />
            {t('designer:canvas.publish.showHere', 'Show it at this computer’s address')}
          </button>
        </>
      ) : (
        <button ref={pubTrigger} type="button" disabled={live || props.busy === true} aria-haspopup="dialog" aria-expanded={refusedOpen ? true : undefined} onClick={props.onPublish} className={BTN_PRI}>
          <Globe aria-hidden="true" className="size-[15px]" />
          {t('designer:canvas.publish.publish', 'Publish')}
        </button>
      )}
      {reachOpen && props.unreached !== null && props.unreached !== undefined ? (
        <div ref={reachBox} role="dialog" aria-label={props.unreached.title} className={`${POP} w-[360px]`}>
          <p className="m-0 flex items-start gap-2 text-[13px] leading-[1.55] text-fg">
            <TriangleAlert aria-hidden="true" className="mt-0.5 size-[15px] shrink-0 text-warn" />
            {props.unreached.text}
          </p>
          <a href={props.unreached.link.href} className="ms-6 inline-flex min-h-6 items-center gap-1 self-start text-[13px] font-bold text-accent hover:underline">
            {props.unreached.link.label}
            <ArrowRight aria-hidden="true" className="size-3.5 rtl:-scale-x-100" />
          </a>
          <p className="m-0 flex items-start gap-2 rounded-[10px] border border-border bg-surface-2 px-2.5 py-2 text-[12.5px] leading-normal text-fg-muted">
            <Info aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-info" />
            {t('designer:canvas.publish.unreachedNote', 'You can publish now; visitors see it once the server can be reached.')}
          </p>
        </div>
      ) : null}
      {refusedOpen ? (
        <div ref={refusedBox} role="alertdialog" aria-labelledby={titleId} className={`${POP} w-[380px]`}>
          <h2 id={titleId} className="m-0 flex items-center gap-2 text-sm font-extrabold">
            <CircleX aria-hidden="true" className="size-4 text-danger" />
            {t('designer:canvas.publish.refused', 'Not published. Fix these first:')}
          </h2>
          <ul className="m-0 flex list-none flex-col overflow-hidden rounded-xl border border-border p-0">
            {props.refused?.map((one, i) => (
              <li key={i} className={`flex items-center gap-2.5 py-2 pe-2.5 ps-3 text-[12.5px] leading-normal ${i > 0 ? 'border-t border-border' : ''}`}>
                <span className="flex-1">{one.text}</span>
                {one.fix !== undefined ? (
                  <button type="button" disabled={one.fix.busy === true} onClick={one.fix.run} className={`${BTN_PRI} h-[30px] shrink-0 px-2.5`}>
                    {one.fix.label}
                  </button>
                ) : null}
                {one.onShow !== undefined ? (
                  <button type="button" onClick={one.onShow} className={`${BTN_SEC} h-[30px] px-2.5`}>
                    {t('designer:canvas.publish.showMe', 'Show me')}
                  </button>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

export interface AiPart {
  label: string;
  onShow: () => void;
}

export interface PublishDialogProps {
  open: boolean;
  /** The site's name. */
  name: string;
  /** Never published: the site opens to anyone with the address. */
  first: boolean;
  /** What the AI changed since the last publish, by page. */
  aiParts: readonly { page: string; parts: readonly AiPart[] }[];
  /** "Anyone can see: …" and "Forms go into: …", as the server says them. */
  anyone: readonly string[];
  formsInto: readonly string[];
  busy?: boolean;
  onPublish: () => void;
  onCancel: () => void;
}

export function PublishDialog(props: PublishDialogProps): ReactNode {
  const [looked, setLooked] = useState(false);
  const count = props.aiParts.reduce((sum, page) => sum + page.parts.length, 0);
  const listId = useId();
  const checkId = useId();
  useEffect(() => {
    if (!props.open) setLooked(false);
  }, [props.open]);
  const needsLook = count > 0;
  const heading = t('designer:canvas.publish.aiChanged', 'The AI changed {count, plural, one {# part} other {# parts}} since you last published', { count });
  const lines = (
    <div className="flex flex-col gap-[7px] ps-[52px]">
      <h3 className="m-0 text-[13px] font-extrabold">{t('designer:canvas.publish.whatAnyone', 'What anyone can see')}</h3>
      {props.anyone.map((line) => (
        <p key={line} className="m-0 flex items-start gap-2 text-[12.5px] leading-normal text-fg">
          <Eye aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-fg-muted" />
          {t('designer:canvas.publish.anyone', 'Anyone can see: {what}', { what: line })}
        </p>
      ))}
      {props.formsInto.length > 0 ? (
        <p className="m-0 flex items-start gap-2 text-[12.5px] leading-normal text-fg">
          <Inbox aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-fg-muted" />
          {t('designer:canvas.publish.formsInto', 'Forms go into: {tables}', { tables: props.formsInto.join(', ') })}
        </p>
      ) : null}
    </div>
  );
  return (
    <Modal open={props.open} onOpenChange={(open) => (open ? undefined : props.onCancel())} size={props.first ? 'md' : 'lg'}>
      <ModalHeader
        icon={<Globe aria-hidden="true" className="size-[19px]" />}
        closeLabel={t('designer:canvas.close', 'Close')}
        title={t('designer:canvas.publish.title', 'Publish {name}?', { name: props.name })}
        subtitle={props.first ? t('designer:canvas.publish.firstDesc', 'This site isn’t online yet. Publishing opens it to anyone who has the address.') : undefined}
      />
      <ModalBody className="flex flex-col gap-4">
        {needsLook ? (
          <div role="group" aria-labelledby={listId} className="flex flex-col gap-2 ps-[52px]">
            <h3 id={listId} className="m-0 flex items-center gap-[7px] text-[13px] font-extrabold">
              <Sparkles aria-hidden="true" className="size-3.5 text-info" />
              {heading}
            </h3>
            <div role="region" aria-label={heading} tabIndex={0} className="max-h-[268px] overflow-y-auto rounded-xl border border-border">
              {props.aiParts.map((page) => (
                <div key={page.page}>
                  <div className="sticky top-0 z-[1] border-b border-border bg-surface-2 px-3 py-[5px] text-[10.5px] font-extrabold uppercase tracking-[.05em] text-fg-muted">{page.page}</div>
                  <ul className="m-0 list-none p-0">
                    {page.parts.map((part, i) => (
                      <li key={`${part.label}-${i}`} className={`flex min-h-9 items-center gap-2.5 py-0.5 pe-2 ps-3 text-[13px] font-semibold ${i > 0 ? 'border-t border-border' : ''}`}>
                        <span className="flex-1">{part.label}</span>
                        <button type="button" aria-label={t('designer:canvas.publish.showPart', 'Show {page}: {part}', { page: page.page, part: part.label })} onClick={part.onShow} className={`${BTN_SEC} h-[26px] px-2.5`}>
                          {t('designer:canvas.publish.show', 'Show')}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
            <label htmlFor={checkId} className="flex min-h-7 cursor-pointer items-center gap-2 text-[13px] font-bold">
              <input id={checkId} type="checkbox" checked={looked} onChange={(event) => setLooked(event.target.checked)} className="size-4 accent-[var(--accent)]" />
              {t('designer:canvas.publish.looked', 'I’ve looked at these')}
            </label>
          </div>
        ) : null}
        {lines}
      </ModalBody>
      <ModalFooter>
        <button type="button" onClick={props.onCancel} className={`${BTN_SEC} h-10 rounded-[10px] px-4 text-[13px]`}>
          {t('designer:canvas.cancel', 'Cancel')}
        </button>
        <button type="button" disabled={(needsLook && !looked) || props.busy === true} aria-describedby={needsLook && !looked ? checkId : undefined} onClick={props.onPublish} className={`${BTN_PRI} h-10 rounded-[10px] px-4 text-[13px]`}>
          <Globe aria-hidden="true" className="size-[15px]" />
          {t('designer:canvas.publish.publish', 'Publish')}
        </button>
      </ModalFooter>
      {needsLook ? <p className="m-0 px-[22px] pb-[18px] text-end text-xs text-fg-muted">{t('designer:canvas.publish.clears', 'Publishing clears these marks.')}</p> : null}
    </Modal>
  );
}
