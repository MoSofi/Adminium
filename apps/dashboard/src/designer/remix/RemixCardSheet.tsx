// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The Remix card: what a site template will do, said before anything of it is
 * written, and the person's answer.
 *
 * Every word is the server's: the tables and columns the site shows to anyone
 * and takes from anyone, the mail its rules send (always to staff), the
 * add-ons it needs, the made-up sample rows it brings. An add-on runs on this
 * server, so it is installed only when the person ticks it; left unticked,
 * the remix is made without it. The remix is the person's own copy under a
 * name and key they may change, and stays unpublished until they publish it.
 *
 * "Remix" writes it and opens the site; "Cancel" says no, and the session that
 * waited on the card goes with it.
 */
import { useId, useState, type ReactNode } from 'react';
import { CircleAlert, CopyPlus, Eye, FileWarning, Inbox, LoaderCircle, Mail, Puzzle } from 'lucide-react';
import { Input, Sheet, SheetBody, SheetFooter, SheetHeader } from '@adminium/ui';

import { ApiError } from '../../app/api.js';
import { t } from '../../i18n/t.js';
import { designerApi, type DesignerSession, type RemixCard } from '../api.js';

const KEY = /^[a-z][a-z0-9-]{1,39}$/;

const PRIMARY = 'inline-flex items-center gap-1.5 rounded-[10px] bg-accent px-3.5 py-2 text-[13px] font-bold text-accent-fg hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50';
const SECONDARY = 'rounded-[10px] border border-border-strong bg-surface px-3.5 py-2 text-[13px] font-bold text-fg hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-50';

function Row({ icon, label, children }: { icon: ReactNode; label: string; children: ReactNode }): ReactNode {
  return (
    <li className="flex items-start gap-3 border-b border-border px-4 py-3 last:border-b-0">
      <span aria-hidden="true" className="mt-0.5 flex size-5 shrink-0 items-center justify-center text-fg-muted">
        {icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[12.5px] font-bold text-fg">{label}</span>
        <span className="mt-0.5 block text-[12.5px] leading-normal text-fg-muted">{children}</span>
      </span>
    </li>
  );
}

/** A table and its columns, as refs: the server's names, never the template's words. */
const tableWords = (one: { table: string; columns: string[] }): string => (one.columns.length === 0 ? one.table : `${one.table} (${one.columns.join(', ')})`);

export function RemixCardSheet({
  sessionId,
  card,
  onMade,
  onDeclined,
}: {
  sessionId: string;
  card: RemixCard;
  /** The remix was written and the session is the site's. */
  onMade: (session: DesignerSession, problems: string[]) => void;
  /** The person said no: the session is gone. */
  onDeclined: () => void;
}): ReactNode {
  const ids = { name: useId(), key: useId(), keyError: useId() };
  const [name, setName] = useState(card.name);
  const [appKey, setAppKey] = useState(card.appKey);
  const [changingKey, setChangingKey] = useState(false);
  const [install, setInstall] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [taken, setTaken] = useState<string | null>(null);
  const [refused, setRefused] = useState<string | null>(null);
  const { template } = card;
  const keyOk = KEY.test(appKey) && !appKey.startsWith('template-');
  const nameOk = name.trim() !== '' && name.trim().length <= 80;
  const left = card.addOns.filter((addOn) => !install.includes(addOn.key));

  const answer = async (accept: boolean): Promise<void> => {
    setBusy(true);
    setRefused(null);
    try {
      if (!accept) {
        await designerApi.answerRemix(sessionId, { accept: false });
        onDeclined();
        return;
      }
      const made = await designerApi.answerRemix(sessionId, { accept: true, name: name.trim(), appKey, addOns: install });
      if ('session' in made) onMade(made.session, made.problems);
    } catch (error) {
      if (error instanceof ApiError && (error.details as { reason?: unknown } | undefined)?.reason === 'KEY') {
        setTaken(appKey);
        setChangingKey(true);
      } else {
        setRefused(error instanceof Error ? error.message : String(error));
      }
    } finally {
      setBusy(false);
    }
  };

  const button =
    card.addOns.length === 0
      ? t('designer:remix.remix', 'Remix')
      : left.length === 0
        ? t('designer:remix.remixInstall', 'Remix and install')
        : t('designer:remix.remixWithout', 'Remix without {names}', { names: left.map((addOn) => addOn.name).join(', ') });

  return (
    <Sheet
      open
      maxWidth={520}
      onOpenChange={(open) => {
        if (!open && !busy) void answer(false);
      }}
    >
      <SheetHeader icon={<CopyPlus />} title={t('designer:remix.title', 'Remix {name}?', { name: template.name })} subtitle={t('designer:remix.by', 'by {author}', { author: template.author })} closeLabel={t('designer:sheet.close', 'Close')} />
      <SheetBody className="flex flex-col gap-4 p-5">
        {template.reviewed ? null : (
          <div role="note" className="flex items-start gap-2 rounded-xl border border-border bg-surface-2 p-3.5 text-[12.5px] leading-normal text-fg">
            <FileWarning aria-hidden="true" className="mt-px size-4 shrink-0 text-warn" />
            <span>
              <span className="font-bold">{t('designer:remix.fromFile', 'From a file')}</span> · {t('designer:remix.notReviewed', 'Not reviewed by Adminium. Remix it only if you trust {author}.', { author: template.author })}
            </span>
          </div>
        )}
        <ul className="m-0 list-none overflow-hidden rounded-xl border border-border p-0">
          {card.shows.length === 0 ? null : (
            <Row icon={<Eye className="size-4" />} label={t('designer:remix.shows', 'Shows anyone')}>
              {card.shows.map(tableWords).join('; ')}
            </Row>
          )}
          {card.takes.length === 0 ? null : (
            <Row icon={<Inbox className="size-4" />} label={t('designer:remix.takes', 'Takes from anyone')}>
              {card.takes.map(tableWords).join('; ')}
            </Row>
          )}
          {card.sends.length === 0 ? null : (
            <Row icon={<Mail className="size-4" />} label={t('designer:remix.sends', 'Sends mail to your staff')}>
              {card.sends.map((one) => (one.table === null ? one.rule : `${one.rule} (${one.table})`)).join(', ')}
            </Row>
          )}
          {card.addOns.map((addOn) => (
            <Row key={addOn.key} icon={<Puzzle className="size-4" />} label={t('designer:remix.needs', 'Needs {name}', { name: addOn.name })}>
              <span className="flex flex-col gap-1.5">
                <span>
                  {addOn.publisher === null ? null : `${t('designer:remix.by', 'by {author}', { author: addOn.publisher })} · `}
                  <span className="font-semibold">{t('designer:remix.notInstalled', 'Not installed')}</span>
                </span>
                <label className="flex cursor-pointer items-start gap-2 font-semibold text-fg">
                  <input
                    type="checkbox"
                    checked={install.includes(addOn.key)}
                    onChange={(event) => setInstall((now) => (event.target.checked ? [...now, addOn.key] : now.filter((key) => key !== addOn.key)))}
                    className="mt-0.5 size-4 accent-[var(--accent)]"
                  />
                  {t('designer:remix.install', 'Install {name}', { name: addOn.name })}
                </label>
                <span className="text-[11.5px] text-fg-subtle">{t('designer:remix.installHelp', 'It runs on this server with the template’s site. Install it only if you trust {author}.', { author: addOn.publisher ?? template.author })}</span>
              </span>
            </Row>
          ))}
          {card.sampleRows === 0 ? null : (
            <Row icon={<CopyPlus className="size-4" />} label={t('designer:remix.sample', 'Sample rows')}>
              {t('designer:remix.sampleRows', '{count} made-up rows to try it with. You can remove them in Studio.', { count: card.sampleRows })}
            </Row>
          )}
        </ul>
        <p className="m-0 text-[12.5px] leading-normal text-fg-muted">{t('designer:remix.unpublished', 'It becomes your own site, unpublished: nobody sees it until you publish it. The template’s author is credited.')}</p>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={ids.name} className="text-[12.5px] font-bold text-fg">
            {t('designer:remix.name', 'Name')}
          </label>
          <Input id={ids.name} value={name} maxLength={80} onChange={(event) => setName(event.target.value)} />
        </div>
        <div className="flex flex-col gap-1.5">
          {changingKey ? (
            <>
              <label htmlFor={ids.key} className="text-[12.5px] font-bold text-fg">
                {t('designer:remix.key', 'Key')}
              </label>
              <Input id={ids.key} value={appKey} maxLength={40} className="font-mono" aria-invalid={!keyOk || taken === appKey} aria-describedby={ids.keyError} onChange={(event) => setAppKey(event.target.value.trim())} />
            </>
          ) : (
            <span className="flex items-center gap-2 text-[12.5px] text-fg-muted">
              <code dir="ltr" className="rounded-md bg-surface-2 px-1.5 py-0.5 font-mono text-[12px] text-fg">
                {appKey}
              </code>
              <button type="button" onClick={() => setChangingKey(true)} className="font-bold text-accent hover:underline">
                {t('designer:remix.changeKey', 'Change')}
              </button>
            </span>
          )}
          {taken === appKey ? (
            <div id={ids.keyError} className="flex items-center gap-1.5 text-xs font-semibold text-danger">
              <CircleAlert aria-hidden="true" className="size-[13px] shrink-0" />
              {t('designer:remix.taken', '{key} is taken on this server.', { key: appKey })}
            </div>
          ) : !keyOk ? (
            <div id={ids.keyError} className="flex items-center gap-1.5 text-xs font-semibold text-danger">
              <CircleAlert aria-hidden="true" className="size-[13px] shrink-0" />
              {t('designer:remix.keyRule', 'Lowercase letters, digits and dashes, starting with a letter. It can’t start with template-.')}
            </div>
          ) : null}
        </div>
        {refused === null ? null : (
          <p role="alert" className="m-0 text-xs font-semibold text-danger">
            {refused}
          </p>
        )}
      </SheetBody>
      <SheetFooter className="flex items-center justify-end gap-2.5">
        <button type="button" disabled={busy} onClick={() => void answer(false)} className={SECONDARY}>
          {t('designer:remix.cancel', 'Cancel')}
        </button>
        <button type="button" disabled={busy || !keyOk || !nameOk || taken === appKey} onClick={() => void answer(true)} className={PRIMARY}>
          {busy ? <LoaderCircle aria-hidden="true" className="size-[15px] animate-spin motion-reduce:animate-none" /> : null}
          {button}
        </button>
      </SheetFooter>
    </Sheet>
  );
}
