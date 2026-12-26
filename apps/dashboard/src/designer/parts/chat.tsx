// SPDX-License-Identifier: MIT
/**
 * The Designer's chat, piece by piece: the person's message, the Designer's
 * answer with its steps, the cards that wait for the person, and the lines
 * that say how a turn ended. Each takes its data as props and says nothing
 * of where it came from.
 *
 * Milo's chat parts are not used: they carry Milo's own turn model (a page's
 * context, option groups, a token hint) and the `assistant` words.
 */
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { ArrowDown, ArrowRight, Ban, Blocks, Camera, Check, ChevronDown, CircleAlert, CirclePause, CircleSlash2, CircleStop, CircleX, Copy, Eye, FileSpreadsheet, Gauge, GitCommitHorizontal, Globe, Image as ImageIcon, ImageMinus, Images, Info, LayoutGrid, ListChecks, ListPlus, LoaderCircle, MessageCircleQuestion, Minus, Package, Palette, Play, Plug, RotateCcw, RotateCw, Shapes, ShieldAlert, Sparkles, TriangleAlert, Type, Undo2, UserPlus, UsersRound, Wind } from 'lucide-react';
import { AdminiumMark } from '@adminium/ui';

import { getI18nInstance, t } from '../../i18n/t.js';
import { designerApi, LOOK_DIRECTIONS, type AccessChangeView, type DesignerCard, type LimitKind, type MakeJob, type NeedItem, type NextStep, type PictureShape, type PicturesMode, type RoleRights, type SpendMark, type StyleChoice } from '../api.js';
import { figmaPausedLine, SUBJECT, secondsOf, shortSubject, stepCost, stepLine } from '../build/stepLine.js';
import type { PictureLine, StepRow } from '../build/turns.js';
import { versionName } from '../build/versionName.js';
import { lookLine, lookName, LookSwatch, StyleSwatch } from './look.js';
import { Markdown } from './markdown.js';

const SECONDARY = 'inline-flex items-center gap-1.5 rounded-[10px] border border-border-strong bg-surface px-3 py-[7px] text-[12.5px] font-bold text-fg hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-50';
const PRIMARY = 'inline-flex items-center gap-1.5 rounded-[10px] bg-accent px-3 py-[7px] text-[12.5px] font-bold text-accent-fg hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50';
const DANGER = 'inline-flex items-center gap-1.5 rounded-[10px] border border-danger/40 bg-danger-soft px-3 py-[7px] text-[12.5px] font-bold text-danger hover:brightness-97 disabled:cursor-not-allowed disabled:opacity-50';

function number(value: number): string {
  return new Intl.NumberFormat(getI18nInstance()?.language ?? 'en-US').format(value);
}

/** A sentence with `MARK` where a value goes, the value drawn in mono. */
function withMono(sentence: string, marks: readonly string[], values: readonly ReactNode[]): ReactNode {
  const out: ReactNode[] = [];
  let rest = sentence;
  for (;;) {
    let at = -1;
    let which = -1;
    marks.forEach((mark, index) => {
      const found = rest.indexOf(mark);
      if (found !== -1 && (at === -1 || found < at)) {
        at = found;
        which = index;
      }
    });
    if (at === -1) break;
    out.push(rest.slice(0, at));
    out.push(
      <span key={out.length} className="font-mono font-semibold text-fg">
        {values[which]}
      </span>,
    );
    rest = rest.slice(at + (marks[which]?.length ?? 1));
  }
  out.push(rest);
  return out;
}

const M1 = '\u0001';
const M2 = '\u0002';
const M3 = '\u0003';

/** How long "Copied" stays before the button is its icon again. */
const COPIED_MS = 1800;

/**
 * A person's own message. Its text can be selected like any text, and a small
 * button at its lower corner copies the whole of it: shown when the message is
 * pointed at or reached by the keyboard, and always where nothing can hover.
 */
export function PersonMessage({ text }: { text: string }): ReactNode {
  const [copied, setCopied] = useState(false);
  const back = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (back.current !== null) clearTimeout(back.current);
    },
    [],
  );
  const copy = (): void => {
    // A page that may not write to the clipboard (an http address on a network) says nothing more than it can: the text is still there to select.
    void navigator.clipboard
      ?.writeText(text)
      .then(() => {
        setCopied(true);
        if (back.current !== null) clearTimeout(back.current);
        back.current = setTimeout(() => setCopied(false), COPIED_MS);
      })
      .catch(() => undefined);
  };
  return (
    <div className="group/message flex justify-end">
      <div className="relative min-w-0 max-w-[86%]">
        <p dir="auto" className="m-0 cursor-text select-text whitespace-pre-wrap text-pretty [overflow-wrap:anywhere] rounded-2xl rounded-ee-[6px] bg-surface-3 px-3.5 py-[11px] text-[13.5px] leading-normal text-fg">{text}</p>
        <button
          type="button"
          onClick={copy}
          data-copied={copied}
          aria-label={copied ? t('designer:chat.copied', 'Copied') : t('designer:chat.copy', 'Copy this message')}
          className={`absolute -bottom-3 -start-3 inline-flex h-[26px] min-w-[26px] items-center justify-center gap-[5px] rounded-[8px] border border-border-strong bg-surface text-[11.5px] font-bold leading-[normal] shadow-md transition-opacity focus-visible:opacity-100 focus-visible:outline-2 focus-visible:outline-accent group-focus-within/message:opacity-100 group-hover/message:opacity-100 [@media(hover:none)]:opacity-100 ${copied ? 'pe-[9px] ps-2 text-fg opacity-100' : 'text-fg-muted opacity-0 hover:text-fg'}`}
        >
          {copied ? (
            <>
              <Check aria-hidden="true" className="size-[13px] text-pos" />
              <span aria-hidden="true">{t('designer:chat.copied', 'Copied')}</span>
            </>
          ) : (
            <Copy aria-hidden="true" className="size-[13px]" />
          )}
        </button>
      </div>
    </div>
  );
}

export function DesignerMessage({ text, streaming, children }: { text: string; streaming: boolean; children?: ReactNode }): ReactNode {
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-center gap-2 text-xs font-extrabold text-fg-muted">
        <span aria-hidden="true" className="flex size-5 items-center justify-center rounded-md bg-accent text-accent-fg">
          <AdminiumMark className="size-[13px]" />
        </span>
        {t('designer:brand', 'Adminium Designer')}
      </div>
      {text === '' && !streaming ? null : (
        <div aria-live={streaming ? 'polite' : undefined}>
          <Markdown text={text} caret={streaming ? <span aria-hidden="true" className="ms-0.5 inline-block h-[1em] w-[2px] translate-y-[2px] animate-pulse bg-accent" /> : null} />
        </div>
      )}
      {children}
    </div>
  );
}

function StepLine({ row }: { row: StepRow }): ReactNode {
  const line = stepLine(row);
  const subject = row.subject === undefined ? '' : shortSubject(row.subject);
  const cost = stepCost(row);
  // What the step cost the person (Figma reads), in the row's quiet weight, its number in mono.
  const count = String(row.count ?? '');
  const at = cost === null ? -1 : cost.indexOf(count);
  return (
    <>
      {withMono(line, [SUBJECT], [subject])}
      {cost === null ? null : (
        <span className="font-medium text-fg-muted">
          {at < 0 ? (
            cost
          ) : (
            <>
              {cost.slice(0, at)}
              <span className="font-mono">{count}</span>
              {cost.slice(at + count.length)}
            </>
          )}
        </span>
      )}
    </>
  );
}

/** Under a turn whose Figma reads were paused: until when, and that the Designer works from what was imported. */
export function FigmaPausedLine({ rows }: { rows: readonly StepRow[] }): ReactNode {
  const line = figmaPausedLine(rows, getI18nInstance()?.language);
  if (line === null) return null;
  return (
    <p className="m-0 flex items-start gap-2 text-[12.5px] leading-normal text-fg-muted">
      <Info aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-info" />
      <span>{line}</span>
    </p>
  );
}

export function StepsBlock({
  rows,
  stepCount,
  live,
  ms,
  open,
  onToggle,
}: {
  rows: readonly StepRow[];
  stepCount: number;
  live: boolean;
  ms: number | null;
  open: boolean;
  onToggle: () => void;
}): ReactNode {
  const listId = useId();
  if (rows.length === 0 && !live) return null;
  const summary =
    ms === null
      ? t('designer:steps.count', '{count, plural, one {# step} other {# steps}}', { count: stepCount })
      : t('designer:steps.summary', '{count, plural, one {# step} other {# steps}} · {seconds} s', { count: stepCount, seconds: secondsOf(ms) });
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-surface-2">
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-controls={listId}
        className="flex w-full items-center gap-2 px-[11px] py-2 text-start text-xs font-bold text-fg-muted hover:text-fg"
      >
        {live ? (
          <>
            <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin text-accent" />
            <span className="flex-1">{t('designer:steps.working', 'Working')}</span>
          </>
        ) : (
          <>
            <ListChecks aria-hidden="true" className="size-3.5 text-fg-subtle" />
            <span className="flex-1 font-mono text-[11.5px] font-semibold">{summary}</span>
          </>
        )}
        <ChevronDown aria-hidden="true" className={`size-3.5 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open ? (
        <ul id={listId} className="m-0 flex list-none flex-col gap-1.5 border-t border-border px-[11px] py-2.5">
          {rows.map((row) => {
            const tone = row.state === 'failed' ? 'text-danger' : row.state === 'running' ? 'text-accent' : 'text-fg-subtle';
            return (
              <li key={row.id} className="flex flex-col gap-1">
                <div className="flex items-start gap-2">
                  <span aria-hidden="true" className={`mt-0.5 flex shrink-0 ${tone}`}>
                    {row.state === 'running' ? (
                      <LoaderCircle className="size-[13px] animate-spin" />
                    ) : row.state === 'failed' ? (
                      <CircleX className="size-[13px]" />
                    ) : row.state === 'missed' && row.tool === 'read_figma' ? (
                      <CirclePause className="size-[13px]" />
                    ) : row.state === 'missed' ? (
                      <CircleSlash2 className="size-[13px]" />
                    ) : row.tool === 'sight' ? (
                      <Camera className="size-[13px]" />
                    ) : (
                      <Check className="size-[13px]" />
                    )}
                  </span>
                  <span className={`min-w-0 flex-1 break-words text-[12.5px] leading-snug ${row.state === 'failed' ? 'font-bold text-danger' : row.state === 'running' ? 'font-bold text-fg' : 'text-fg-muted'}`}>
                    <StepLine row={row} />
                    {row.state === 'running' ? <span className="sr-only"> {t('designer:steps.running', '(running)')}</span> : null}
                    {row.state === 'failed' ? <span className="sr-only"> {t('designer:steps.failedMark', '(failed)')}</span> : null}
                    {row.state === 'missed' && row.tool === 'read_figma' ? <span className="sr-only"> {t('designer:steps.skippedMark', '(skipped)')}</span> : null}
                  </span>
                  {row.ms === null || row.state === 'running' ? null : (
                    <span className="shrink-0 font-mono text-[11px] text-fg-subtle">{t('designer:steps.seconds', '{seconds} s', { seconds: secondsOf(row.ms) })}</span>
                  )}
                </div>
                {row.detail !== null && row.state === 'failed' ? (
                  <pre dir="ltr" className="m-0 ms-[21px] whitespace-pre-wrap text-start break-words rounded-md bg-surface-3 px-2 py-1.5 font-mono text-[11px] leading-snug text-fg-muted">{row.detail}</pre>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

export function UsageLine({ step, tokens }: { step: number; tokens: number }): ReactNode {
  return (
    <p className="m-0 text-[11.5px] text-fg-subtle">
      {withMono(t('designer:steps.usage', 'Step {step} · {tokens} tokens so far', { step: M1, tokens: M2 }), [M1, M2], [String(step), number(tokens)])}
    </p>
  );
}

export function SavedChip({ name }: { name: string }): ReactNode {
  return (
    <span className="inline-flex items-center gap-1.5 self-start rounded-full bg-surface-3 px-[9px] py-[3px] text-[11px] font-bold text-fg-muted">
      <GitCommitHorizontal aria-hidden="true" className="size-3" />
      {withMono(t('designer:turn.saved', 'Saved as {version}', { version: M1 }), [M1], [versionName(name)])}
    </span>
  );
}

/** After "Change the look": what it was changed to. */
export function LookChip({ direction }: { direction: string }): ReactNode {
  return (
    <span className="inline-flex items-center gap-1.5 self-start rounded-full bg-surface-3 px-[9px] py-[3px] text-[11px] font-bold text-fg-muted">
      <Palette aria-hidden="true" className="size-3" />
      {t('designer:look.changed', 'Look changed to {look}', { look: lookName(direction) })}
    </span>
  );
}

/** After "Change the style": what it was changed to, and that its fonts come with the next message when the project lacks them. */
export function StyleChip({ title, fontsLater }: { title: string; fontsLater: boolean }): ReactNode {
  return (
    <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5 self-start rounded-full bg-accent-soft px-[9px] py-[3px] text-[11px] font-bold text-accent">
      <Palette aria-hidden="true" className="size-3" />
      {t('designer:style.changed', 'Style changed to {style}', { style: title })}
      {fontsLater ? <span className="font-normal">{t('designer:style.fontsLater', 'Its fonts are added when you next send a message.')}</span> : null}
    </span>
  );
}

export function CardShell({
  tone = 'plain',
  icon,
  title,
  children,
  role = 'group',
  cardId,
}: {
  tone?: 'plain' | 'danger';
  icon: ReactNode;
  title: ReactNode;
  children: ReactNode;
  role?: 'group' | 'alert';
  /** The page finds a waiting card by this, to scroll to it and focus it. */
  cardId: string;
}): ReactNode {
  const titleId = useId();
  return (
    <div
      role={role}
      aria-labelledby={titleId}
      data-card-id={cardId}
      tabIndex={-1}
      className={`flex flex-col gap-3 rounded-xl border bg-surface p-3.5 shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-accent/60 ${tone === 'danger' ? 'border-danger/35' : 'border-border-strong'}`}
    >
      <div className="flex items-start gap-[9px]">
        <span aria-hidden="true" className={`flex size-7 shrink-0 items-center justify-center rounded-lg ${tone === 'danger' ? 'bg-danger-soft text-danger' : 'bg-surface-3 text-fg-muted'}`}>
          {icon}
        </span>
        <span id={titleId} dir="auto" className="mt-[3px] text-[13.5px] font-extrabold leading-snug text-fg">
          {title}
        </span>
      </div>
      {children}
    </div>
  );
}

export function QuestionCard({
  card,
  answered,
  answer,
  busy,
  onChoose,
  onOwnWords,
}: {
  card: Extract<DesignerCard, { type: 'question' }>;
  answered: boolean;
  answer?: string | undefined;
  busy: boolean;
  onChoose: (choice: string) => void;
  onOwnWords: () => void;
}): ReactNode {
  if (card.style !== undefined) return <StyleQuestion card={card} styles={card.style} answered={answered} answer={answer} busy={busy} onChoose={onChoose} onOwnWords={onOwnWords} />;
  if (card.look === true) {
    // The look of the app's screens: the server asks by direction, and the page says it in its own words.
    return (
      <CardShell cardId={card.id} icon={<Palette className="size-4" />} title={t('designer:look.question', 'How should it look?')}>
        {answered ? (
          <p className="m-0 text-[12.5px] text-fg-muted">
            {answer === undefined || answer === '' ? t('designer:card.noAnswer', 'No answer was given.') : t('designer:card.youAnswered', 'You answered: {answer}', { answer: lookName(answer) })}
          </p>
        ) : (
          <>
            <p className="m-0 text-[12.5px] leading-normal text-fg-muted">{t('designer:look.lead', 'Pick a direction for the screens people will see. You can change it afterwards.')}</p>
            <div className="flex flex-col gap-1.5">
              {LOOK_DIRECTIONS.filter((direction) => card.choices.includes(direction)).map((direction) => (
                <button
                  key={direction}
                  type="button"
                  disabled={busy}
                  onClick={() => onChoose(direction)}
                  className="flex items-center gap-2.5 rounded-[10px] border border-border-strong bg-surface px-2.5 py-2 text-start hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <LookSwatch direction={direction} />
                  <span className="flex min-w-0 flex-col">
                    <span className="text-[12.5px] font-bold text-fg">{lookName(direction)}</span>
                    <span className="text-[11.5px] leading-snug text-fg-muted">{lookLine(direction)}</span>
                  </span>
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
              <button type="button" disabled={busy} onClick={() => onChoose('surprise')} className={PRIMARY}>
                {t('designer:look.surprise', 'Surprise me')}
              </button>
              <button type="button" onClick={onOwnWords} className="text-[12.5px] font-bold text-accent hover:underline">
                {t('designer:look.ownWords', 'Describe it in my own words')}
              </button>
            </div>
          </>
        )}
      </CardShell>
    );
  }
  return (
    <CardShell cardId={card.id} icon={<MessageCircleQuestion className="size-4" />} title={card.question}>
      {answered ? (
        <p className="m-0 text-[12.5px] text-fg-muted">
          {answer === undefined || answer === '' ? t('designer:card.noAnswer', 'No answer was given.') : t('designer:card.youAnswered', 'You answered: {answer}', { answer })}
        </p>
      ) : (
        <>
          {card.choices.length === 0 ? null : (
            <div className="flex flex-wrap gap-2">
              {card.choices.map((choice) => (
                <button key={choice} type="button" disabled={busy} onClick={() => onChoose(choice)} className={SECONDARY}>
                  {choice}
                </button>
              ))}
            </div>
          )}
          {card.choices.length === 0 ? (
            // No choices: the answer box under the chat is simply there, and takes the answer.
            <p className="m-0 flex items-center gap-1.5 text-[12.5px] text-fg-muted">
              <ArrowDown aria-hidden="true" className="size-3.5" />
              {t('designer:card.typeBelow', 'Type your answer below.')}
            </p>
          ) : (
            <button type="button" onClick={onOwnWords} className="self-start text-[12.5px] font-bold text-accent hover:underline">
              {t('designer:card.ownWords', 'Answer in my own words')}
            </button>
          )}
        </>
      )}
    </CardShell>
  );
}

/** "How should it look?": a few styles that suit, the rest behind "Show all", and the person's own words. */
function StyleQuestion({
  card,
  styles,
  answered,
  answer,
  busy,
  onChoose,
  onOwnWords,
}: {
  card: Extract<DesignerCard, { type: 'question' }>;
  styles: readonly StyleChoice[];
  answered: boolean;
  answer?: string | undefined;
  busy: boolean;
  onChoose: (choice: string) => void;
  onOwnWords: () => void;
}): ReactNode {
  const [all, setAll] = useState(false);
  const byKey = new Map(styles.map((style) => [style.key, style]));
  const first = card.choices.flatMap((key) => byKey.get(key) ?? []);
  const rest = (card.more ?? []).flatMap((key) => byKey.get(key) ?? []);
  const said = answer === undefined || answer === '' ? null : answer === 'surprise' ? t('designer:look.surprise', 'Surprise me') : (byKey.get(answer)?.title ?? answer);
  return (
    <CardShell cardId={card.id} icon={<Palette className="size-4" />} title={t('designer:look.question', 'How should it look?')}>
      {answered ? (
        <p className="m-0 text-[12.5px] text-fg-muted">{said === null ? t('designer:card.noAnswer', 'No answer was given.') : t('designer:card.youAnswered', 'You answered: {answer}', { answer: said })}</p>
      ) : (
        <>
          <p className="m-0 text-[12.5px] leading-normal text-fg-muted">{t('designer:style.lead', 'Pick a style for the screens people will see. You can change it afterwards.')}</p>
          <div className="flex flex-col gap-1.5">
            {[...first, ...(all ? rest : [])].map((style) => (
              <button
                key={style.key}
                type="button"
                disabled={busy}
                onClick={() => onChoose(style.key)}
                className="flex items-center gap-2.5 rounded-[10px] border border-border-strong bg-surface px-2.5 py-2 text-start hover:bg-surface-2 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <StyleSwatch swatch={style.swatch} />
                <span className="flex min-w-0 flex-col">
                  <span className="text-[12.5px] font-bold text-fg">{style.title}</span>
                  <span dir="auto" className="text-[11.5px] leading-snug text-fg-muted">
                    {style.description}
                  </span>
                </span>
              </button>
            ))}
            {rest.length === 0 || all ? null : (
              <button type="button" onClick={() => setAll(true)} className="self-start text-[12.5px] font-bold text-accent hover:underline">
                {t('designer:style.showAll', 'Show all {count}', { count: first.length + rest.length })}
              </button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <button type="button" disabled={busy} onClick={() => onChoose('surprise')} className={PRIMARY}>
              {t('designer:look.surprise', 'Surprise me')}
            </button>
            <button type="button" onClick={onOwnWords} className="text-[12.5px] font-bold text-accent hover:underline">
              {t('designer:look.ownWords', 'Describe it in my own words')}
            </button>
          </div>
        </>
      )}
    </CardShell>
  );
}

/** What a thing on the needs card is, in the page's words: the server sends what it is, never a sentence. */
export function needLine(item: NeedItem): string {
  if (item.kind === 'picture-site') return t('designer:needs.site', 'Pictures from {host} — shown straight from that site', { host: item.host });
  if (item.kind === 'font') {
    if (item.use === 'heading') return t('designer:needs.fontHeading', '{family} — a typeface, for headings', { family: item.family });
    if (item.use === 'body') return t('designer:needs.fontBody', '{family} — a typeface, for the body text', { family: item.family });
    return t('designer:needs.font', '{family} — a typeface', { family: item.family });
  }
  switch (item.role) {
    case 'screens':
      return t('designer:needs.screens', '{name} — what the app’s own screens are built with', { name: item.name });
    case 'public-client':
      return t('designer:needs.publicClient', '{name} — lets the public page talk to your Adminium', { name: item.name });
    case 'tailwind':
      return t('designer:needs.tailwind', 'Tailwind CSS — a styling toolkit, for a finer design');
    case 'icons':
      return t('designer:needs.icons', '{name} — a set of icons', { name: item.name });
    case 'ui':
      return t('designer:needs.ui', '{name} — a small helper for the page’s parts', { name: item.name });
    default:
      return t('designer:needs.other', '{name}', { name: item.name });
  }
}

/** A thing's short name, for "Added: …" and "Left out: …". */
function needShort(item: NeedItem): string {
  if (item.kind === 'picture-site') return t('designer:needs.sitePictures', 'pictures from {host}', { host: item.host });
  if (item.kind === 'font') return item.family;
  return item.role === 'tailwind' ? 'Tailwind CSS' : item.name;
}

export function NeedIcon({ item }: { item: NeedItem }): ReactNode {
  const cls = 'mt-[2px] size-3.5 shrink-0 text-fg-subtle';
  if (item.kind === 'picture-site') return <ImageIcon aria-hidden="true" className={cls} />;
  if (item.kind === 'font') return <Type aria-hidden="true" className={cls} />;
  if (item.role === 'public-client') return <Plug aria-hidden="true" className={cls} />;
  if (item.role === 'tailwind') return <Wind aria-hidden="true" className={cls} />;
  if (item.role === 'icons') return <Shapes aria-hidden="true" className={cls} />;
  return <Package aria-hidden="true" className={cls} />;
}

/** Whether Adminium itself knows the thing: those are offered ticked. A name only the Designer vouches for is not. */
export const knownNeed = (item: NeedItem): boolean => item.kind !== 'package' || item.role !== 'other';

/**
 * Everything a step needs from outside the project, on one card: a checkbox
 * each, "Select all" and "Deselect all" at the start of the footer, "Send"
 * at its end.
 */
export function NeedsCard({
  card,
  answered,
  closed = false,
  accepted,
  answeredPictures,
  busy,
  onSend,
}: {
  card: Extract<DesignerCard, { type: 'needs' }>;
  answered: boolean;
  /** The turn ended without an answer. */
  closed?: boolean;
  /** The ids ticked, once answered. */
  accepted?: readonly string[] | undefined;
  /** The pictures choice, once answered (on a card that asked it). */
  answeredPictures?: PicturesMode | undefined;
  busy: boolean;
  onSend: (ids: string[], pictures?: PicturesMode) => void;
}): ReactNode {
  const [ticked, setTicked] = useState<ReadonlySet<string>>(() => new Set(card.items.filter(knownNeed).map((item) => item.id)));
  const [pictures, setPictures] = useState<PicturesMode | undefined>(card.pictures?.preselect);
  const group = useId();
  const known = card.items.filter(knownNeed);
  const unknown = card.items.filter((item) => !knownNeed(item));
  const toggle = (id: string): void => {
    setTicked((before) => {
      const next = new Set(before);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  const row = (item: NeedItem): ReactNode => {
    const on = ticked.has(item.id);
    const id = `${group}-${item.id}`;
    return (
      <li key={item.id} className="flex items-start gap-2.5">
        <input id={id} type="checkbox" checked={on} disabled={busy} onChange={() => toggle(item.id)} className="mt-[3px] size-3.5 shrink-0 accent-[var(--color-accent)]" />
        <NeedIcon item={item} />
        <label htmlFor={id} className={`flex min-w-0 flex-col gap-0.5 text-[12.5px] leading-snug ${on ? 'text-fg' : 'text-fg-muted'}`}>
          <span>
            <span className="font-semibold">{needLine(item)}</span>
            {item.kind === 'picture-site' ? null : (
              <span dir="ltr" className="ms-1.5 font-mono text-[11px] text-fg-subtle">
                {item.kind === 'package' && item.role === 'other' ? `${item.name} ` : ''}
                {item.version}
              </span>
            )}
          </span>
          {item.kind === 'picture-site' ? <span className="text-[11.5px] text-fg-subtle">{t('designer:needs.siteNote', 'That site then sees each visit to a page that shows its pictures.')}</span> : null}
          {item.why === undefined ? null : (
            <span dir="auto" className="text-[11.5px] text-fg-subtle">
              {t('designer:needs.note', 'The Designer’s note: {why}', { why: item.why })}
            </span>
          )}
        </label>
      </li>
    );
  };
  const title = t('designer:needs.title', 'The design needs a few things. Add them?');
  if (answered || closed) {
    const yes = new Set(accepted ?? []);
    const added = card.items.filter((item) => yes.has(item.id));
    const left = card.items.filter((item) => !yes.has(item.id));
    return (
      <CardShell cardId={card.id} icon={<Package className="size-[15px]" />} title={title}>
        {!answered ? (
          <p className="m-0 text-[12.5px] font-semibold text-fg-muted">{t('designer:card.noAnswer', 'No answer was given.')}</p>
        ) : card.items.length === 0 ? null : added.length === 0 ? (
          <p className="m-0 text-[12.5px] font-semibold text-fg-muted">{t('designer:needs.none', 'You chose to add nothing.')}</p>
        ) : (
          <div className="flex flex-col gap-1 text-[12.5px] text-fg-muted">
            <p dir="auto" className="m-0 font-semibold">
              {t('designer:needs.added', 'Added: {list}.', { list: added.map(needShort).join(', ') })}
            </p>
            {left.length === 0 ? null : (
              <p dir="auto" className="m-0">
                {t('designer:needs.left', 'Left out: {list}.', { list: left.map(needShort).join(', ') })}
              </p>
            )}
          </div>
        )}
        {answered && answeredPictures !== undefined ? (
          <p className="m-0 flex items-start gap-2 text-[12.5px] text-fg-muted">
            <ImageIcon aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-fg-subtle" />
            {answeredPictures === 'choose' ? t('designer:needs.picturesChoose', 'Pictures: you choose.') : t('designer:needs.picturesPlaceholders', 'Pictures: placeholders.')}
          </p>
        ) : null}
      </CardShell>
    );
  }
  const picturesTitle = `${group}-pictures`;
  return (
    <CardShell cardId={card.id} icon={<Package className="size-[15px]" />} title={title}>
      {known.length === 0 ? null : (
        <>
          <p className="m-0 text-[12.5px] leading-normal text-fg-muted">
            {t('designer:needs.lead', 'These are common, free and widely used. Adminium asks because it adds nothing to your project without your yes.')}
          </p>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">{known.map(row)}</ul>
        </>
      )}
      {unknown.length === 0 ? null : (
        <div className="flex flex-col gap-2 rounded-lg border border-border-strong bg-surface-2 p-2.5">
          <p className="m-0 text-[12px] font-bold text-fg">{t('designer:needs.unknownHead', 'Asked for by the Designer')}</p>
          <p className="m-0 text-[12px] leading-normal text-fg-muted">{t('designer:needs.unknownLead', 'Adminium does not know these. Add one only if you recognise it.')}</p>
          <ul className="m-0 flex list-none flex-col gap-2 p-0">{unknown.map(row)}</ul>
        </div>
      )}
      {card.pictures === undefined ? null : (
        // Its own choice, outside the ticks: "Select all" and the Send label never touch it.
        <div role="radiogroup" aria-labelledby={picturesTitle} className="-mx-3.5 flex flex-col gap-0.5 border-t border-border bg-surface-2 px-3.5 pb-2 pt-3">
          <div id={picturesTitle} className="pb-1 text-[10.5px] font-bold uppercase tracking-[.05em] text-fg-subtle">
            {t('designer:needs.picturesTitle', 'Pictures on the pages')}
          </div>
          {(
            [
              ['placeholders', t('designer:needs.placeholdersLabel', 'Placeholders for now'), t('designer:needs.placeholdersHelp', 'Grey frames with each picture’s name. You fill them any time from Pictures.')],
              ['choose', t('designer:needs.chooseLabel', 'Let me choose them now'), t('designer:needs.chooseHelp', 'After the design, a card opens the picture chooser with each spot’s words already typed.')],
            ] as const
          ).map(([value, label, help]) => (
            <label key={value} className="flex cursor-pointer items-start gap-2.5 py-1.5">
              <input type="radio" name={picturesTitle} value={value} checked={pictures === value} disabled={busy} onChange={() => setPictures(value)} className="mt-0.5 size-[18px] shrink-0 accent-[var(--color-accent)]" />
              <span className="flex flex-col gap-0.5">
                <span className="text-[13px] font-bold text-fg">{label}</span>
                <span className="text-pretty text-[12.5px] leading-normal text-fg-muted">{help}</span>
              </span>
            </label>
          ))}
        </div>
      )}
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <div className={`flex flex-wrap items-center gap-x-3 gap-y-1 ${card.items.length === 0 ? 'invisible' : ''}`}>
          <button type="button" disabled={busy} onClick={() => setTicked(new Set(card.items.map((item) => item.id)))} className="text-[12.5px] font-bold text-accent hover:underline disabled:opacity-50">
            {t('designer:needs.selectAll', 'Select all')}
          </button>
          <button type="button" disabled={busy} onClick={() => setTicked(new Set())} className="text-[12.5px] font-bold text-accent hover:underline disabled:opacity-50">
            {t('designer:needs.deselectAll', 'Deselect all')}
          </button>
        </div>
        <button type="button" disabled={busy} onClick={() => onSend(card.items.filter((item) => ticked.has(item.id)).map((item) => item.id), pictures)} className={PRIMARY}>
          {busy ? <LoaderCircle aria-hidden="true" className="size-3.5 animate-spin" /> : null}
          {/* The label counts the ticks only: the pictures choice is not something added. */}
          {busy ? t('designer:needs.adding', 'Adding…') : ticked.size === 0 && card.items.length > 0 ? t('designer:needs.sendNone', 'Send — add nothing') : t('designer:needs.send', 'Send')}
        </button>
      </div>
    </CardShell>
  );
}

type Removal = Extract<DesignerCard, { type: 'removal' }>;

function removalSentence(change: Removal['changes'][number]): ReactNode {
  const rows = number(change.rows);
  if (change.kind === 'table') {
    return withMono(t('designer:card.removeTable', 'Removing the table {table} deletes its {rows, plural, one {# row} other {# rows}}.', { table: M1, rows: change.rows }), [M1], [change.tableName]);
  }
  if (change.kind === 'narrow') {
    return withMono(
      t('designer:card.narrow', 'Narrowing {column} on {table}: {rows, plural, one {# row no longer fits} other {# rows no longer fit}}. They stay either way.', { column: M1, table: M2, rows: change.rows }),
      [M1, M2],
      [change.column ?? '', change.tableName],
    );
  }
  return withMono(
    t('designer:card.removeColumn', 'Removing the column {column} from {table} deletes what is stored in it: {rows} rows have a value.', { column: M1, table: M2, rows: M3 }),
    [M1, M2, M3],
    [change.column ?? '', change.tableName, rows],
  );
}

export function RemovalCard({
  card,
  answered,
  closed = false,
  kept,
  busy,
  onKeep,
  onRemove,
}: {
  card: Removal;
  answered: boolean;
  /** The turn ended without an answer. */
  closed?: boolean;
  kept?: boolean | undefined;
  busy: boolean;
  onKeep: () => void;
  onRemove: () => void;
}): ReactNode {
  const only = card.changes.length === 1 ? card.changes[0] : undefined;
  const narrowing = card.changes.every((change) => change.kind === 'narrow');
  const keepLabel = narrowing
    ? t('designer:card.keepAsWas', 'Keep it as it was')
    : only?.kind === 'column'
      ? t('designer:card.keepColumn', 'Keep the column')
      : only?.kind === 'table'
        ? t('designer:card.keepTable', 'Keep the table')
        : t('designer:card.keepAll', 'Keep them');
  const goLabel = narrowing ? t('designer:card.narrowIt', 'Narrow it') : only !== undefined ? t('designer:card.removeIt', 'Remove it and its data') : t('designer:card.removeAll', 'Remove them and their data');
  return (
    <CardShell cardId={card.id} role="alert" tone="danger" icon={<TriangleAlert className="size-[15px]" />} title={narrowing ? t('designer:card.narrowTitle', 'This change narrows a column') : t('designer:card.removalTitle', 'This change removes data')}>
      <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
        {card.changes.map((change) => (
          <li key={`${change.table}.${change.column ?? ''}.${change.kind}`} className="text-[13px] leading-normal text-fg-muted">
            {removalSentence(change)}
          </li>
        ))}
      </ul>
      {closed && !answered ? (
        <p className="m-0 text-[12.5px] font-semibold text-fg-muted">{t('designer:card.noAnswer', 'No answer was given.')}</p>
      ) : answered ? (
        <p className="m-0 text-[12.5px] font-semibold text-fg-muted">
          {kept === true ? t('designer:card.kept', 'Kept.') : narrowing ? t('designer:card.narrowed', 'Narrowed.') : t('designer:card.removed', 'Removed.')}
        </p>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={onKeep} className={PRIMARY}>
            {keepLabel}
          </button>
          <button type="button" disabled={busy} onClick={onRemove} className={DANGER}>
            {goLabel}
          </button>
        </div>
      )}
    </CardShell>
  );
}

export function PackageCard({
  card,
  answered,
  closed = false,
  accepted,
  busy,
  onAdd,
  onSkip,
}: {
  card: Extract<DesignerCard, { type: 'package' }>;
  answered: boolean;
  /** The turn ended without an answer. */
  closed?: boolean;
  accepted?: boolean | undefined;
  busy: boolean;
  onAdd: () => void;
  onSkip: () => void;
}): ReactNode {
  const all = [{ name: card.name, version: card.version }, ...(card.also ?? [])];
  const many = all.length > 1;
  const title = many
    ? withMono(
        t('designer:card.packages', 'Packages are needed: {list}. Add them?', { list: M1 }),
        [M1],
        [all.map((entry) => `${entry.name} (${entry.version})`).join(', ')],
      )
    : withMono(t('designer:card.package', 'A package is needed: {name} ({version}). Add it?', { name: M1, version: M2 }), [M1, M2], [card.name, card.version]);
  return (
    <CardShell cardId={card.id} icon={<Package className="size-[15px]" />} title={title}>
      {card.why === '' ? null : (
        <p dir="auto" className="m-0 text-[12.5px] leading-normal text-fg-muted">
          {card.why}
        </p>
      )}
      {closed && !answered ? (
        <p className="m-0 text-[12.5px] font-semibold text-fg-muted">{t('designer:card.noAnswer', 'No answer was given.')}</p>
      ) : answered ? (
        <p className="m-0 text-[12.5px] font-semibold text-fg-muted">{accepted === true ? t('designer:card.packageYes', 'You said yes.') : t('designer:card.packageNo', 'You said to do without it.')}</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={onAdd} className={PRIMARY}>
            {many ? t('designer:card.addThem', 'Add them') : t('designer:card.addIt', 'Add it')}
          </button>
          <button type="button" disabled={busy} onClick={onSkip} className={SECONDARY}>
            {t('designer:card.doWithout', 'Do without')}
          </button>
        </div>
      )}
    </CardShell>
  );
}

/** An add-on the app needs and this server does not have. Every word of it is the server's own: the model gave a key. */
export function AddOnCard({
  card,
  answered,
  closed = false,
  accepted,
  busy,
  onGet,
  onSkip,
}: {
  card: Extract<DesignerCard, { type: 'add-on' }>;
  answered: boolean;
  /** The turn ended without an answer. */
  closed?: boolean;
  accepted?: boolean | undefined;
  busy: boolean;
  onGet: () => void;
  onSkip: () => void;
}): ReactNode {
  const off = card.listOff === true;
  const here = card.here === true;
  const title = off
    ? withMono(t('designer:card.addOnOff', 'This app needs the add-on {key}, which is not on this server. Switch the list of adminium.dev on to look for it?', { key: M1 }), [M1], [card.key])
    : here
      ? t('designer:card.addOnHere', 'This app needs the add-on {name} ({version}). It is on this server and not installed. Install it?', { name: card.name, version: card.version ?? '' })
      : t('designer:card.addOn', 'This app needs the add-on {name} ({version}), which is not on this server. Get it?', { name: card.name, version: card.version ?? '' });
  return (
    <CardShell cardId={card.id} icon={<Blocks className="size-[15px]" />} title={title}>
      {card.line === '' ? null : (
        <p dir="auto" className="m-0 text-[12.5px] leading-normal text-fg-muted">
          {card.line}
        </p>
      )}
      {card.tables === undefined || off ? null : (
        <p className="m-0 text-[12.5px] leading-normal text-fg-muted">
          {t('designer:card.addOnTables', '{count, plural, one {It adds # table to your database.} other {It adds # tables to your database.}}', { count: card.tables })}
        </p>
      )}
      <p className="m-0 text-[12.5px] leading-normal text-fg-muted">
        {off
          ? t(
              'designer:card.addOnOffSends',
              'The list of adminium.dev is off on this server. Switching it on asks adminium.dev for the list, now and once a day, which tells it this server’s address, the time and its Adminium version. Nothing is downloaded yet: if the add-on is in the list, you are asked again, by its name and version. Admin → Add-ons switches the list off again.',
            )
          : here
            ? t('designer:card.addOnHereSends', 'Nothing is downloaded. It is installed on this server, as Admin → Add-ons would install it.')
            : t('designer:card.addOnSends', 'It is downloaded from adminium.dev, which names this add-on and its version to adminium.dev, and installed on this server, as Admin → Add-ons would install it.')}
      </p>
      {closed && !answered ? (
        <p className="m-0 text-[12.5px] font-semibold text-fg-muted">{t('designer:card.noAnswer', 'No answer was given.')}</p>
      ) : answered ? (
        <p className="m-0 text-[12.5px] font-semibold text-fg-muted">{accepted === true ? t('designer:card.packageYes', 'You said yes.') : t('designer:card.packageNo', 'You said to do without it.')}</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={onGet} className={PRIMARY}>
            {off ? t('designer:card.addOnSwitchOn', 'Switch the list on') : here ? t('designer:card.addOnInstall', 'Install it') : t('designer:card.addOnGet', 'Get it')}
          </button>
          <button type="button" disabled={busy} onClick={onSkip} className={SECONDARY}>
            {t('designer:card.doWithout', 'Do without')}
          </button>
        </div>
      )}
    </CardShell>
  );
}

/** Where the Apps page opens on one app of the list, as the Designer's home sends a person there too. */
export const appsPagePath = (key: string): string => `/studio/apps#app=${encodeURIComponent(key)}`;

/**
 * A published app that already does what the person asked for, offered before one is built. Every word of it is the
 * server's own: the model gave a key. A yes builds nothing here: the page goes to the Apps page, where it is installed.
 */
export function AppOfferCard({
  card,
  answered,
  closed = false,
  accepted,
  busy,
  onUse,
  onSkip,
}: {
  card: Extract<DesignerCard, { type: 'app' }>;
  answered: boolean;
  /** The turn ended without an answer. */
  closed?: boolean;
  accepted?: boolean | undefined;
  busy: boolean;
  onUse: () => void;
  onSkip: () => void;
}): ReactNode {
  return (
    <CardShell cardId={card.id} icon={<LayoutGrid className="size-[15px]" />} title={t('designer:card.app', 'There is a ready-made app for this: {name}', { name: card.name })}>
      {card.line === '' ? null : (
        <p dir="auto" className="m-0 text-[12.5px] leading-normal text-fg">
          {card.line}
        </p>
      )}
      <p className="m-0 text-pretty text-[12.5px] leading-normal text-fg-muted">
        {t('designer:card.appSends', 'It is a published app, whole and tested. You install it in Admin → Apps, where you choose its add-ons and sample data. Nothing is built here, so none of your AI is spent on it.')}
        {card.copy === true ? ` ${t('designer:card.appCopy', 'To change it afterwards, copy it into this project from the Designer’s home (“Start with an app”).')}` : null}
      </p>
      {closed && !answered ? (
        <p className="m-0 text-[12.5px] font-semibold text-fg-muted">{t('designer:card.noAnswer', 'No answer was given.')}</p>
      ) : answered ? (
        accepted === true ? (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <p className="m-0 text-[12.5px] font-semibold text-fg-muted">{t('designer:card.appYes', 'You chose {name}.', { name: card.name })}</p>
            <a href={appsPagePath(card.key)} className={SECONDARY}>
              {t('designer:card.appOpen', 'Open Admin → Apps')}
              <ArrowRight aria-hidden="true" className="size-[14px] rtl:-scale-x-100" />
            </a>
          </div>
        ) : (
          <p className="m-0 text-[12.5px] font-semibold text-fg-muted">{t('designer:card.appNo', 'Your own app is being built instead.')}</p>
        )
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={onUse} className={PRIMARY}>
            {t('designer:card.appUse', 'Use {name}', { name: card.name })}
          </button>
          <button type="button" disabled={busy} onClick={onSkip} className={SECONDARY}>
            {t('designer:card.appOwn', 'Build my own')}
          </button>
        </div>
      )}
    </CardShell>
  );
}

/** A site template offered before an app is built: a yes leaves this session for a remix of it, which asks before it writes. */
export function TemplateOfferCard({
  card,
  answered,
  closed = false,
  accepted,
  busy,
  onRemix,
  onSkip,
}: {
  card: Extract<DesignerCard, { type: 'template' }>;
  answered: boolean;
  /** The turn ended without an answer. */
  closed?: boolean;
  accepted?: boolean | undefined;
  busy: boolean;
  onRemix: () => void;
  onSkip: () => void;
}): ReactNode {
  return (
    <CardShell cardId={card.id} icon={<LayoutGrid className="size-[15px]" />} title={t('designer:card.template', 'There is a site template for this: {name}', { name: card.name })}>
      <p className="m-0 text-[12px] text-fg-subtle">{t('designer:remix.by', 'by {author}', { author: card.author })}</p>
      {card.line === '' ? null : (
        <p dir="auto" className="m-0 text-[12.5px] leading-normal text-fg">
          {card.line}
        </p>
      )}
      <p className="m-0 text-pretty text-[12.5px] leading-normal text-fg-muted">
        {t('designer:card.templateSends', 'Remix it to make it your own site: you see what it shows and takes before anything is made, and none of your AI is spent on building it.')}
      </p>
      {closed && !answered ? (
        <p className="m-0 text-[12.5px] font-semibold text-fg-muted">{t('designer:card.noAnswer', 'No answer was given.')}</p>
      ) : answered ? (
        <p className="m-0 text-[12.5px] font-semibold text-fg-muted">{accepted === true ? t('designer:card.templateYes', 'You chose to remix {name}.', { name: card.name }) : t('designer:card.appNo', 'Your own app is being built instead.')}</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={onRemix} className={PRIMARY}>
            {t('designer:card.templateRemix', 'Remix {name}', { name: card.name })}
          </button>
          <button type="button" disabled={busy} onClick={onSkip} className={SECONDARY}>
            {t('designer:card.appOwn', 'Build my own')}
          </button>
        </div>
      )}
    </CardShell>
  );
}

/** Where Studio lists skins to install and use: Add-ons, on its Skins tab. */
export const SKINS_PAGE = '/studio/add-ons#skins';

/**
 * Skins that already fit the shop: each with "Use it" (installed and used in Studio › Add-ons › Skins)
 * and, for one installed here, "Start from this one" (a skin session copying it); or a new look of their own.
 */
export function SkinsOfferCard({
  card,
  answered,
  closed = false,
  picked,
  busy,
  onUse,
  onStart,
  onNew,
}: {
  card: Extract<DesignerCard, { type: 'skins' }>;
  answered: boolean;
  closed?: boolean;
  /** The answer given: the skin taken, or null for a new one. */
  picked?: { key: string; action: 'use' | 'start' } | null | undefined;
  busy: boolean;
  onUse: (key: string) => void;
  onStart: (key: string) => void;
  onNew: () => void;
}): ReactNode {
  const chosen = picked === null || picked === undefined ? undefined : card.skins.find((skin) => skin.key === picked.key);
  return (
    <CardShell cardId={card.id} icon={<LayoutGrid className="size-[15px]" />} title={t('designer:card.skins', '{count, plural, one {A skin already fits this shop} other {# skins already fit this shop}}', { count: card.skins.length })}>
      <p className="m-0 text-pretty text-[12.5px] leading-normal text-fg-muted">{t('designer:card.skinsSends', 'Taking one spends none of your AI. A skin from the catalog is installed in Admin › Add-ons › Skins first.')}</p>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {card.skins.map((skin) => (
          <li key={skin.key} className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-[10px] border border-border px-2.5 py-2">
            <span className="flex min-w-0 flex-[1_1_180px] flex-col">
              <span dir="auto" className="text-[13px] font-bold text-fg">
                {skin.name}
              </span>
              <span dir="auto" className="text-[12px] text-fg-muted">
                {skin.source === 'installed' ? t('designer:card.skinHere', 'By {author}, on this server', { author: skin.author }) : t('designer:card.skinCatalog', 'By {author}, in the catalog', { author: skin.author })}
                {skin.line === undefined ? null : ` · ${skin.line}`}
              </span>
            </span>
            {answered || closed ? null : (
              <span className="flex flex-wrap gap-2">
                <button type="button" disabled={busy} onClick={() => onUse(skin.key)} className={SECONDARY}>
                  {t('designer:card.skinUse', 'Use it')}
                </button>
                {skin.source === 'installed' ? (
                  <button type="button" disabled={busy} onClick={() => onStart(skin.key)} className={SECONDARY}>
                    {t('designer:card.skinStart', 'Start from this one')}
                  </button>
                ) : null}
              </span>
            )}
          </li>
        ))}
      </ul>
      {closed && !answered ? (
        <p className="m-0 text-[12.5px] font-semibold text-fg-muted">{t('designer:card.noAnswer', 'No answer was given.')}</p>
      ) : answered ? (
        chosen === undefined ? (
          <p className="m-0 text-[12.5px] font-semibold text-fg-muted">{t('designer:card.skinsNew', 'A new look is being made instead.')}</p>
        ) : (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
            <p className="m-0 text-[12.5px] font-semibold text-fg-muted">{t('designer:card.appYes', 'You chose {name}.', { name: chosen.name })}</p>
            {picked?.action === 'use' ? (
              <a href={SKINS_PAGE} className={SECONDARY}>
                {t('designer:card.skinsOpen', 'Open Admin › Add-ons › Skins')}
                <ArrowRight aria-hidden="true" className="size-[14px] rtl:-scale-x-100" />
              </a>
            ) : null}
          </div>
        )
      ) : (
        <button type="button" disabled={busy} onClick={onNew} className={`${PRIMARY} self-start`}>
          {t('designer:card.skinsMake', 'Make a new one')}
        </button>
      )}
    </CardShell>
  );
}

/** What a press of an add-on's step sends the Designer: the add-on by the server's name, and what it is for. */
export function addOnStepMessage(step: Extract<NextStep, { kind: 'add-on' }>): string {
  return step.installed
    ? t('designer:next.addOnUseMessage', 'Use the {name} add-on in this app: {what}', { name: step.name, what: step.text })
    : t('designer:next.addOnMessage', 'Add the {name} add-on to this app: {what}', { name: step.name, what: step.text });
}

/**
 * What the person can do next, as buttons under the newest reply. A request's button says the whole of what it sends.
 * An add-on's button asks the Designer for it (the add-on's own card then asks before anything is installed). A table's
 * button opens its page in the dashboard, where its rows are added.
 */
export function NextSteps({ steps, disabled, onSay }: { steps: readonly NextStep[]; disabled: boolean; onSay: (message: string) => void }): ReactNode {
  const titleId = useId();
  if (steps.length === 0) return null;
  return (
    <div role="group" aria-labelledby={titleId} data-part="next-steps" className="flex flex-col gap-2">
      <span id={titleId} className="text-[11.5px] font-extrabold uppercase tracking-[0.04em] text-fg-muted">
        {t('designer:next.title', 'What next?')}
      </span>
      <ul className="m-0 flex list-none flex-col gap-2 p-0">
        {steps.map((step) => {
          if (step.kind === 'rows') {
            return (
              <li key={`rows:${step.table}`}>
                <a href={step.path} className={`${SECONDARY} max-w-full`}>
                  <ListPlus aria-hidden="true" className="size-[15px] shrink-0" />
                  <span dir="auto" className="min-w-0 text-start">
                    {t('designer:next.rows', 'Add your {table}', { table: step.name })}
                  </span>
                  <ArrowRight aria-hidden="true" className="size-[14px] shrink-0 rtl:-scale-x-100" />
                </a>
              </li>
            );
          }
          if (step.kind === 'add-on') {
            return (
              <li key={`add-on:${step.key}`} className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                <button type="button" disabled={disabled} onClick={() => onSay(addOnStepMessage(step))} className={`${SECONDARY} shrink-0`}>
                  <Blocks aria-hidden="true" className="size-[15px] shrink-0" />
                  {step.installed ? t('designer:next.addOnUse', 'Use {name}', { name: step.name }) : t('designer:next.addOn', 'Add {name}', { name: step.name })}
                </button>
                <span dir="auto" className="min-w-0 flex-1 basis-[160px] text-pretty text-[12.5px] leading-normal text-fg-muted">
                  {step.text}
                </span>
              </li>
            );
          }
          return (
            <li key={`ask:${step.text}`}>
              <button type="button" disabled={disabled} onClick={() => onSay(step.text)} className={`${SECONDARY} max-w-full`}>
                <Sparkles aria-hidden="true" className="size-[15px] shrink-0" />
                <span dir="auto" className="min-w-0 text-start">
                  {step.text}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** Rows of a CSV the person attached, into one of the app's tables. Every word is the server's own; nothing is loaded before the yes. */
export function RowsCard({
  card,
  answered,
  closed = false,
  accepted,
  busy,
  onLoad,
  onSkip,
}: {
  card: Extract<DesignerCard, { type: 'rows' }>;
  answered: boolean;
  /** The turn ended without an answer. */
  closed?: boolean;
  accepted?: boolean | undefined;
  busy: boolean;
  onLoad: () => void;
  onSkip: () => void;
}): ReactNode {
  const title = withMono(
    t('designer:card.rows', '{count, plural, one {Load # row from {file} into {table}?} other {Load # rows from {file} into {table}?}}', { count: card.rows, file: M1, table: M2 }),
    [M1, M2],
    [card.file, card.table],
  );
  return (
    <CardShell cardId={card.id} icon={<FileSpreadsheet className="size-[15px]" />} title={title}>
      <ul className="m-0 flex list-none flex-col gap-0.5 p-0 text-[12.5px] leading-normal text-fg-muted">
        {card.mapping.map((pair) => (
          <li key={`${pair.from}\u0000${pair.to}`} dir="auto">
            <span className="font-semibold text-fg">{pair.from}</span> → <span className="font-mono text-[12px]">{pair.to}</span>
          </li>
        ))}
      </ul>
      {card.left === 0 ? null : (
        <p dir="auto" className="m-0 text-[12.5px] leading-normal text-fg-muted">
          {t('designer:card.rowsLeft', '{count, plural, one {# row does not pass the table’s checks and is left out.} other {# rows do not pass the table’s checks and are left out.}}', { count: card.left })}
          {card.reasons.length === 0 ? null : ` ${card.reasons.slice(0, 3).join('; ')}`}
        </p>
      )}
      <p className="m-0 text-[12.5px] leading-normal text-fg-muted">
        {t('designer:card.rowsHow', 'They are added as new rows, through the same checks as any import. Imports in the dashboard keeps the report.')}
      </p>
      {closed && !answered ? (
        <p className="m-0 text-[12.5px] font-semibold text-fg-muted">{t('designer:card.noAnswer', 'No answer was given.')}</p>
      ) : answered ? (
        <p className="m-0 text-[12.5px] font-semibold text-fg-muted">{accepted === true ? t('designer:card.packageYes', 'You said yes.') : t('designer:card.rowsNo', 'You said not to load them.')}</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={onLoad} className={PRIMARY}>
            {t('designer:card.rowsLoad', 'Load them')}
          </button>
          <button type="button" disabled={busy} onClick={onSkip} className={SECONDARY}>
            {t('designer:card.rowsSkip', 'Do not load')}
          </button>
        </div>
      )}
    </CardShell>
  );
}

/**
 * A site change that would show more to anyone, asked before it is written. Every word on it is the server's (the
 * table and its columns by the app's labels). The safe answer comes first: "Don't" leaves the site as it was.
 */
export function SiteReachCard({
  card,
  answered,
  closed = false,
  accepted,
  busy,
  onShow,
  onDont,
}: {
  card: Extract<DesignerCard, { type: 'site-reach' }>;
  answered: boolean;
  /** The turn ended without an answer. */
  closed?: boolean;
  accepted?: boolean | undefined;
  busy: boolean;
  onShow: () => void;
  onDont: () => void;
}): ReactNode {
  const columns = card.columns.map((column) => column.label).join(', ');
  return (
    <CardShell cardId={card.id} role="alert" icon={<Eye className="size-[15px]" />} title={t('designer:siteReach.title', 'This change shows more to anyone')}>
      {card.columns.length === 0 ? null : (
        <p dir="auto" data-part="site-reach-chip" className="m-0 self-start rounded-[9px] border border-border bg-surface-2 px-2.5 py-[5px] text-[13px] font-bold">
          {card.opens ? t('designer:siteReach.opens', '{table}: {columns}', { table: card.table.label, columns }) : t('designer:siteReach.more', '{table}: + {columns}', { table: card.table.label, columns })}
        </p>
      )}
      {card.columns.length === 0 ? null : (
        <p dir="auto" className="m-0 text-[13px] leading-normal text-fg-muted">
          {t('designer:siteReach.line', '{count, plural, one {Visitors will see this column on every page that lists {table}.} other {Visitors will see these columns on every page that lists {table}.}}', {
            count: card.columns.length,
            table: card.table.label,
          })}
        </p>
      )}
      {card.rows ? <p className="m-0 text-[13px] leading-normal text-fg-muted">{t('designer:siteReach.rows', 'Rows its filters kept back may show too.')}</p> : null}
      {closed && !answered ? (
        <p className="m-0 text-[12.5px] font-semibold text-fg-muted">{t('designer:card.noAnswer', 'No answer was given.')}</p>
      ) : answered ? (
        <p className="m-0 text-[12.5px] font-semibold text-fg-muted">{accepted === true ? t('designer:siteReach.shown', 'Shown.') : t('designer:siteReach.notShown', 'Not shown.')}</p>
      ) : (
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy} onClick={onDont} className={SECONDARY}>
            {t('designer:siteReach.dont', 'Don’t')}
          </button>
          <button type="button" disabled={busy} onClick={onShow} className={PRIMARY}>
            {t('designer:siteReach.show', 'Show it')}
          </button>
        </div>
      )}
    </CardShell>
  );
}

export function StoppedNote({ onContinue, onPutBack, busy }: { onContinue?: (() => void) | undefined; onPutBack?: (() => void) | undefined; busy: boolean }): ReactNode {
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <span className="flex items-center gap-[7px] text-[12.5px] text-fg-muted">
        <CircleStop aria-hidden="true" className="size-3.5" />
        {t('designer:turn.stopped', 'Stopped. Nothing from this turn was saved as a version.')}
      </span>
      {onContinue === undefined ? null : (
        <button type="button" disabled={busy} onClick={onContinue} className={SECONDARY}>
          <Play aria-hidden="true" className="size-[13px] rtl:-scale-x-100" />
          {t('designer:turn.continue', 'Continue')}
        </button>
      )}
      {onPutBack === undefined ? null : (
        <button type="button" disabled={busy} onClick={onPutBack} className={SECONDARY}>
          <RotateCcw aria-hidden="true" className="size-[13px]" />
          {t('designer:turn.putBack', 'Put the files back')}
        </button>
      )}
    </div>
  );
}

export function LimitNote({ which, value, version, onKeepGoing, busy }: { which: LimitKind; value: number; version: string | null; onKeepGoing?: (() => void) | undefined; busy: boolean }): ReactNode {
  const head =
    which === 'steps'
      ? withMono(t('designer:turn.limitSteps', 'This turn reached its limit of {value} steps.', { value: M1 }), [M1], [number(value)])
      : which === 'turn-tokens'
        ? withMono(t('designer:turn.limitTurnTokens', 'This turn reached its limit of {value} tokens.', { value: M1 }), [M1], [number(value)])
        : withMono(t('designer:turn.limitSessionTokens', 'This session reached its spending limit of {value} tokens.', { value: M1 }), [M1], [number(value)]);
  return (
    <div className="flex flex-col gap-[11px] rounded-xl bg-surface-3 px-3.5 py-[13px]">
      <p className="m-0 flex items-start gap-[9px] text-[13px] leading-normal text-fg-muted">
        <Gauge aria-hidden="true" className="mt-0.5 size-[15px] shrink-0" />
        <span>
          {head}
          {version === null ? null : <> {withMono(t('designer:turn.limitSaved', 'The work so far is saved as {version}.', { version: M1 }), [M1], [version])}</>}
        </span>
      </p>
      {onKeepGoing === undefined ? null : (
        <button type="button" disabled={busy} onClick={onKeepGoing} className={`${SECONDARY} self-start`}>
          {t('designer:turn.keepGoing', 'Keep going')}
        </button>
      )}
    </div>
  );
}

/**
 * Above the message box, for as long as a spending mark is passed. It stops
 * nothing: the person reads it, hears it once, and decides.
 */
export function SpendNotice({ warnings, onNewSession }: { warnings: readonly { which: SpendMark; mark: number }[]; onNewSession?: (() => void) | undefined }): ReactNode {
  if (warnings.length === 0) return null;
  return (
    <div role="alert" className="mx-3.5 mt-2.5 flex shrink-0 flex-col gap-1 rounded-xl border border-danger/30 bg-danger-soft px-3.5 py-2.5">
      {warnings.map(({ which, mark }) => (
        <p key={which} className="m-0 flex items-start gap-[9px] text-[12.5px] font-semibold leading-normal text-danger">
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-[15px] shrink-0" />
          <span>
            {which === 'turn-tokens'
              ? withMono(t('designer:spend.turn', 'This turn has used more than {value} tokens and is still working. Stop it if that is more than you meant to spend.', { value: M1 }), [M1], [number(mark)])
              : withMono(t('designer:spend.session', 'This session has used more than {value} tokens. Nothing is stopped. A new session starts the count again.', { value: M1 }), [M1], [number(mark)])}
            {which === 'session-tokens' && onNewSession !== undefined ? (
              <>
                {' '}
                <button type="button" onClick={onNewSession} className="font-extrabold underline underline-offset-2 hover:no-underline">
                  {t('designer:spend.newSession', 'Start a new session')}
                </button>
              </>
            ) : null}
          </span>
        </p>
      ))}
    </div>
  );
}

/**
 * What a provider said, out of "provider: HTTP 402 — {"error":"…"}": the sentence alone, cut short. On the operator's
 * connection the server leaves the provider's name out, and the words open with "HTTP 402 — ".
 */
export function providerWords(message: string): string {
  const after = message.replace(/^(?:[a-z0-9-]+: )?HTTP \d+\s*[—-]\s*/i, '').trim();
  let words = after;
  try {
    const parsed = JSON.parse(after) as { error?: unknown; message?: unknown };
    const inner = typeof parsed.error === 'string' ? parsed.error : typeof (parsed.error as { message?: unknown } | undefined)?.message === 'string' ? (parsed.error as { message: string }).message : parsed.message;
    if (typeof inner === 'string') words = inner;
  } catch {
    // Not JSON: the words as they are.
  }
  return words.length > 300 ? `${words.slice(0, 299)}…` : words;
}

export function FailedNote({ error, onRetry, busy }: { error: { code: string; message: string; provider?: string | undefined; status?: number | undefined }; onRetry?: (() => void) | undefined; busy: boolean }): ReactNode {
  // A status with no provider: the call ran on the connection the operator set, and the server did not name the provider.
  const said =
    error.status === undefined
      ? t('designer:turn.failed', 'The turn failed: {message} Nothing was lost.', { message: error.message })
      : error.provider === undefined
        ? withMono(t('designer:turn.modelFailedIncluded', 'The included AI stopped answering ({status}). Nothing was lost.', { status: M1 }), [M1], [String(error.status)])
        : withMono(t('designer:turn.modelFailed', 'The model stopped answering ({provider}, {status}). Nothing was lost.', { provider: error.provider, status: M1 }), [M1], [String(error.status)]);
  // The provider's own words, when it gave a reason a person can act on ("add usage credits"): shown as text, never as a link.
  const theirs = error.status !== undefined && error.status >= 400 && error.status < 500 ? providerWords(error.message) : '';
  return (
    <div role="alert" className="flex flex-col gap-[11px] rounded-xl border border-danger/30 bg-danger-soft px-3.5 py-[13px]">
      <p className="m-0 flex items-start gap-[9px] text-[13px] font-semibold leading-normal text-danger">
        <CircleAlert aria-hidden="true" className="mt-0.5 size-[15px] shrink-0" />
        <span>{said}</span>
      </p>
      {theirs === '' ? null : (
        <p dir="auto" className="m-0 ms-6 break-words text-[12px] leading-normal text-fg-muted">
          {theirs}
        </p>
      )}
      {onRetry === undefined ? null : (
        <button type="button" disabled={busy} onClick={onRetry} className={`${SECONDARY} self-start`}>
          <RotateCw aria-hidden="true" className="size-[13px]" />
          {t('designer:turn.retry', 'Try again')}
        </button>
      )}
    </div>
  );
}

export function NotAppliedNote({ message }: { message: string }): ReactNode {
  return (
    <p role="alert" className="m-0 flex items-start gap-2 text-[12.5px] font-semibold leading-normal text-danger">
      <CircleAlert aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
      <span>{t('designer:turn.notApplied', 'This turn’s changes were not applied: {message}', { message })}</span>
    </p>
  );
}

/**
 * A card of pictures the Designer found, from a session made before picture
 * spots: drawn as it was answered, never asked again (nothing finds pictures
 * in a turn now; the picture dialog fills spots).
 */
export function PicturesCard({ card, answered, accepted }: { card: Extract<DesignerCard, { type: 'pictures' }>; answered: boolean; accepted?: readonly string[] | undefined }): ReactNode {
  const count = (accepted ?? []).length;
  return (
    <CardShell cardId={card.id} icon={<ImageIcon className="size-[15px]" />} title={t('designer:pictures.title', 'Pictures for the page. Use them?')}>
      <p className="m-0 text-[12.5px] font-semibold text-fg-muted">
        {!answered
          ? t('designer:card.noAnswer', 'No answer was given.')
          : count === 0
            ? t('designer:pictures.noneChosen', 'You chose none. The Designer will draw tiles instead.')
            : t('designer:pictures.added', 'Pictures added: {count}. Their credits are kept with them.', { count })}
      </p>
    </CardShell>
  );
}

/** A spot's empty frame, in its shape: hatched, with the picture icon. */
function SpotFrame({ shape }: { shape: PictureShape }): ReactNode {
  return (
    <span
      aria-hidden="true"
      className={`flex items-center justify-center rounded-[6px] border border-border-strong bg-[repeating-linear-gradient(135deg,var(--color-surface-3)_0_6px,var(--color-surface-2)_6px_12px)] text-fg-subtle ${shape === 'wide' ? 'aspect-video w-[92px]' : shape === 'square' ? 'aspect-square w-[52px]' : 'aspect-[3/4] w-[52px]'}`}
    >
      <ImageIcon className="size-[15px]" />
    </span>
  );
}

/** "Hero, Team" in the page's language. */
export function listOf(names: readonly string[]): string {
  try {
    return new Intl.ListFormat(getI18nInstance()?.language ?? 'en-US', { style: 'long', type: 'conjunction' }).format(names);
  } catch {
    return names.join(', ');
  }
}

/**
 * The spots a design made, waiting for their pictures (the person chose to
 * choose them): one button opens the picture dialog. An Apply is its answer;
 * once pictures are chosen it says which, and which are still placeholders.
 */
export function SpotsCard({ card, chosen, onChoose }: { card: Extract<DesignerCard, { type: 'spots' }>; chosen: readonly string[]; onChoose: () => void }): ReactNode {
  const title = t('designer:spots.title', 'Choose the pictures');
  const count = card.spots.length;
  const rows = card.rows;
  if (chosen.length > 0) {
    const left = card.spots.filter((spot) => !chosen.includes(spot.label)).map((spot) => spot.label);
    return (
      <CardShell cardId={card.id} icon={<Images className="size-[15px]" />} title={title}>
        <p className="m-0 flex items-start gap-2 text-[12.5px] leading-normal text-fg">
          <Check aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-pos" />
          <span dir="auto">
            {t('designer:spots.chosen', 'Pictures chosen: {list}.', { list: listOf(chosen) })}
            {left.length === 0 ? null : ` ${t('designer:spots.left', '{count, plural, one {{list} is still a placeholder.} other {{list} are still placeholders.}}', { count: left.length, list: listOf(left) })}`}
          </span>
        </p>
        {/* Spots or rows still waiting: the way to them stays. */}
        {left.length === 0 && rows === undefined ? null : (
          <button type="button" aria-haspopup="dialog" onClick={onChoose} className={`${SECONDARY} self-start`}>
            <Images aria-hidden="true" className="size-[15px]" />
            {t('designer:spots.choose', 'Choose pictures…')}
          </button>
        )}
      </CardShell>
    );
  }
  const table = rows === undefined ? '' : rows.table.toLocaleLowerCase(getI18nInstance()?.language ?? 'en-US');
  const sentence =
    rows === undefined
      ? t('designer:spots.lead', '{count, plural, one {# spot on the page is waiting for a picture.} other {# spots on the page are waiting for pictures.}}', { count })
      : count === 0
        ? t('designer:spots.leadRows', '{rows} {table} are waiting for pictures.', { rows: M1, table })
        : t('designer:spots.leadBoth', '{count, plural, one {# spot on the page} other {# spots on the page}} and {rows} {table} are waiting for pictures.', { count, rows: M1, table });
  return (
    <CardShell cardId={card.id} icon={<Images className="size-[15px]" />} title={title}>
      <p className="m-0 text-pretty text-[12.5px] leading-normal text-fg-muted">{withMono(sentence, [M1], [number(rows?.count ?? 0)])}</p>
      {count === 0 ? null : (
        <ul aria-label={t('designer:spots.list', 'Spots on the page')} className="m-0 flex list-none flex-wrap items-end gap-2 p-0">
          {card.spots.map((spot) => (
            <li key={spot.id} className="flex flex-col gap-[5px]">
              <SpotFrame shape={spot.shape} />
              <span className="max-w-[92px] truncate text-[11.5px] font-bold text-fg-muted">{spot.label}</span>
            </li>
          ))}
        </ul>
      )}
      <button type="button" aria-haspopup="dialog" onClick={onChoose} className={`${PRIMARY} self-start`}>
        <Images aria-hidden="true" className="size-[15px]" />
        {t('designer:spots.choose', 'Choose pictures…')}
      </button>
    </CardShell>
  );
}

/** A turn took a picture the person placed off the screen it was on: keep it there, or let it go. */
export function KeepSpotCard({
  card,
  answered,
  closed = false,
  kept,
  busy,
  onKeep,
  onLetGo,
}: {
  card: Extract<DesignerCard, { type: 'keep-spot' }>;
  answered: boolean;
  closed?: boolean;
  kept?: boolean | undefined;
  busy: boolean;
  onKeep: () => void;
  onLetGo: () => void;
}): ReactNode {
  const label = <span className="font-bold text-fg">{card.label}</span>;
  if (answered || closed) {
    return (
      <div role="group" aria-label={t('designer:keepSpot.answered', 'Keep the picture, answered')} data-card-id={card.id} tabIndex={-1} className="flex items-start gap-2 rounded-xl border border-border bg-surface px-3.5 py-2.5 text-[12.5px] leading-normal outline-none">
        {!answered ? (
          <span className="font-semibold text-fg-muted">{t('designer:card.noAnswer', 'No answer was given.')}</span>
        ) : kept === true ? (
          <>
            <Check aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-pos" />
            <span dir="auto">{t('designer:keepSpot.kept', 'Kept {spot} on {screen}.', { spot: card.label, screen: card.screen })}</span>
          </>
        ) : (
          <>
            <Minus aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-fg-subtle" />
            <span dir="auto" className="text-fg-muted">
              {t('designer:keepSpot.gone', '{spot} is off {screen}.', { spot: card.label, screen: card.screen })}
            </span>
          </>
        )}
      </div>
    );
  }
  const sentence = t('designer:keepSpot.ask', 'The Designer took your picture {spot} off {screen}. Keep it there?', { spot: M1, screen: card.screen });
  const [before = '', after = ''] = sentence.split(M1);
  return (
    <CardShell cardId={card.id} icon={<ImageMinus className="size-[15px] text-warn" />} title={<span className="font-normal">{[before, label, after]}</span>}>
      <div className="flex flex-wrap gap-1.5">
        <button type="button" disabled={busy} onClick={onKeep} className={PRIMARY}>
          {t('designer:keepSpot.keep', 'Keep it on {screen}', { screen: card.screen })}
        </button>
        <button type="button" disabled={busy} onClick={onLetGo} className={SECONDARY}>
          {t('designer:keepSpot.letGo', 'Let it go')}
        </button>
      </div>
    </CardShell>
  );
}

/** An action a role is granted on a table, as a person says it. One this page does not know is shown as it is written. */
function rightAction(name: string): string {
  switch (name) {
    case 'read':
      return t('designer:access.action.read', 'read');
    case 'read_pii':
      return t('designer:access.action.readPii', 'read personal details');
    case 'history':
      return t('designer:access.action.history', 'see who changed it');
    case 'create':
      return t('designer:access.action.create', 'add');
    case 'update':
      return t('designer:access.action.update', 'change');
    case 'delete':
      return t('designer:access.action.delete', 'delete');
    default:
      return name.replace(/_/g, ' ');
  }
}

/** A role's new rights, named: each table with what could be done to it, the pages counted, the rest as the server gave it. */
function rightsWords(rights: RoleRights): string {
  return [
    ...rights.tables.map((table) => t('designer:access.rightTable', '{table} ({actions})', { table: table.table, actions: listOf(table.actions.map(rightAction)) })),
    ...(rights.pages > 0 ? [t('designer:access.rightPages', '{count, plural, one {# page to open} other {# pages to open}}', { count: rights.pages })] : []),
    ...(rights.limits ? [t('designer:access.rightLimits', 'a change in what it may write')] : []),
    ...rights.other,
    ...(rights.more > 0 ? [t('designer:access.rightMore', '{count, plural, one {# more right} other {# more rights}}', { count: rights.more })] : []),
  ].join('; ');
}

/** One change the access card asks about, in the person's words: what could happen, or once allowed, what can. */
export function accessChangeLine(change: AccessChangeView, allowed: boolean): string {
  if (change.kind === 'call') return allowed ? t('designer:access.callAllowed', 'the {screen} page can call an address outside Adminium', { screen: change.screen }) : t('designer:access.call', 'the {screen} page calls an address outside Adminium', { screen: change.screen });
  if (change.kind === 'role') {
    // What more, by name: "could do more than before" alone asks for a yes to nobody knows what.
    const rights = change.rights === undefined ? '' : rightsWords(change.rights);
    if (rights !== '') {
      if (change.isNew) {
        return allowed
          ? t('designer:access.newRoleRightsAllowed', 'a new role, {role}, can sign in and use the app: {rights}', { role: change.role, rights })
          : t('designer:access.newRoleRights', 'a new role, {role}, could sign in and use the app: {rights}', { role: change.role, rights });
      }
      return allowed
        ? t('designer:access.roleRightsAllowed', 'the role {role} can do more than before: {rights}', { role: change.role, rights })
        : t('designer:access.roleRights', 'the role {role} could do more than before: {rights}', { role: change.role, rights });
    }
    if (change.isNew) return allowed ? t('designer:access.newRoleAllowed', 'a new role, {role}, can sign in and use the app', { role: change.role }) : t('designer:access.newRole', 'a new role, {role}, could sign in and use the app', { role: change.role });
    return allowed ? t('designer:access.roleAllowed', 'the role {role} can do more than before', { role: change.role }) : t('designer:access.role', 'the role {role} could do more than before', { role: change.role });
  }
  const table = change.table;
  // Up to forty: the first four are named, the rest counted.
  const named = change.columns ?? [];
  const columns = named.length <= 4 ? named.join(', ') : t('designer:access.columnsMore', '{columns} and {count, plural, one {# more} other {# more}}', { columns: named.slice(0, 4).join(', '), count: named.length - 4 });
  switch (change.verb) {
    case 'add':
      return allowed ? t('designer:access.addAllowed', 'strangers can add rows to {table}', { table }) : t('designer:access.add', 'strangers could add rows to {table}', { table });
    case 'change':
      return allowed ? t('designer:access.changeAllowed', 'strangers can change rows of {table}', { table }) : t('designer:access.change', 'strangers could change rows of {table}', { table });
    case 'read-columns':
      return allowed ? t('designer:access.readColumnsAllowed', 'strangers can read {columns} of {table}', { columns, table }) : t('designer:access.readColumns', 'strangers could read {columns} of {table}', { columns, table });
    case 'read-all':
      return allowed ? t('designer:access.readAllAllowed', 'strangers can read every column of {table}', { table }) : t('designer:access.readAll', 'strangers could read every column of {table}', { table });
    case 'no-check':
      return allowed ? t('designer:access.noCheckAllowed', 'strangers can add rows to {table} with no check that a person sent them', { table }) : t('designer:access.noCheck', 'strangers could add rows to {table} with no check that a person sent them', { table });
    case 'hidden-rows':
      return allowed ? t('designer:access.hiddenRowsAllowed', 'strangers can reach rows of {table} that were kept from them', { table }) : t('designer:access.hiddenRows', 'strangers could reach rows of {table} that were kept from them', { table });
    case 'write-columns':
      return allowed ? t('designer:access.writeColumnsAllowed', 'strangers can write {columns} of {table}', { columns, table }) : t('designer:access.writeColumns', 'strangers could write {columns} of {table}', { columns, table });
    default:
      return allowed ? t('designer:access.readAllowed', 'strangers can read {table}', { table }) : t('designer:access.read', 'strangers could read {table}', { table });
  }
}

/** Before it goes live, in a session of outside words: what the app would newly allow, each said in the person's words. */
export function AccessChangeCard({
  card,
  answered,
  closed = false,
  allowed,
  busy,
  onAllow,
  onRefuse,
}: {
  card: Extract<DesignerCard, { type: 'access-change' }>;
  answered: boolean;
  closed?: boolean;
  allowed?: boolean | undefined;
  busy: boolean;
  onAllow: () => void;
  onRefuse: () => void;
}): ReactNode {
  const more = card.more ?? 0;
  if (answered || closed) {
    return (
      <div role="group" aria-label={t('designer:access.answeredLabel', 'Check before it goes live, answered')} data-card-id={card.id} tabIndex={-1} className="flex flex-col gap-1 rounded-xl border border-border bg-surface px-3.5 py-2.5 text-[12.5px] leading-normal outline-none">
        <span className="text-[10.5px] font-bold uppercase tracking-[.05em] text-fg-subtle">{t('designer:access.answeredMark', 'Answered')}</span>
        {!answered ? (
          <span className="font-semibold text-fg-muted">{t('designer:card.noAnswer', 'No answer was given.')}</span>
        ) : allowed === true ? (
          <>
            {card.changes.map((change, index) => (
              <span key={index} className="flex items-start gap-2">
                <Check aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-pos" />
                <span dir="auto">{t('designer:access.allowed', 'Allowed: {change}.', { change: accessChangeLine(change, true) })}</span>
              </span>
            ))}
            {more === 0 ? null : (
              <span className="flex items-start gap-2">
                <Check aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-pos" />
                <span>{t('designer:access.moreAllowed', 'Also allowed: {count, plural, one {# more change} other {# more changes}} like these.', { count: more })}</span>
              </span>
            )}
          </>
        ) : (
          <span className="flex items-start gap-2 text-fg-muted">
            <Ban aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-fg-subtle" />
            <span>{t('designer:access.notAllowed', 'Not allowed. The Designer will build without it.')}</span>
          </span>
        )}
      </div>
    );
  }
  return (
    <CardShell cardId={card.id} icon={<ShieldAlert className="size-[15px] text-warn" />} title={t('designer:access.title', 'Check this before it goes live')}>
      <p className="m-0 text-[12.5px] leading-normal text-fg-muted">{card.planned ? t('designer:access.lead', 'This was not on the plan you approved:') : t('designer:access.leadNoPlan', 'This needs your yes first:')}</p>
      <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
        {card.changes.map((change, index) => {
          const Mark = change.kind === 'call' ? Globe : change.kind === 'role' ? UsersRound : UserPlus;
          return (
            <li key={index} className="flex items-start gap-2 text-[12.5px] leading-normal text-fg">
              <Mark aria-hidden="true" className="mt-0.5 size-3.5 shrink-0 text-fg-muted" />
              <span dir="auto">{accessChangeLine(change, false)}</span>
            </li>
          );
        })}
      </ul>
      {/* Past the listed ones: the same answer covers them. */}
      {more === 0 ? null : <p className="m-0 text-[12.5px] leading-normal text-fg-muted">{t('designer:access.more', 'And {count, plural, one {# more change} other {# more changes}} like these.', { count: more })}</p>}
      <div className="flex flex-wrap gap-1.5">
        <button type="button" disabled={busy} onClick={onAllow} className={SECONDARY}>
          {t('designer:access.allow', 'Allow it')}
        </button>
        <button type="button" disabled={busy} onClick={onRefuse} className={SECONDARY}>
          {t('designer:access.refuse', 'Do not allow it')}
        </button>
      </div>
    </CardShell>
  );
}

/** The way to the picture dialog, in the saved row: how many pictures are still placeholders. */
export function PicturesChip({ toFill, onOpen }: { toFill: number; onOpen: () => void }): ReactNode {
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={onOpen}
      data-part="pictures-chip"
      className="inline-flex h-[26px] items-center gap-1.5 whitespace-nowrap rounded-full border border-border bg-surface pe-[9px] ps-2 text-xs font-bold text-fg-muted hover:border-border-strong hover:bg-surface-3 hover:text-fg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
    >
      <ImageIcon aria-hidden="true" className="size-[13px]" />
      <span>{t('designer:spots.chip', 'Pictures')}</span>
      {toFill === 0 ? null : (
        <span className="font-medium text-fg-subtle">
          {'· '}
          {withMono(t('designer:spots.toFill', '{count} to fill', { count: M1 }), [M1], [number(toFill)])}
        </span>
      )}
    </button>
  );
}

/**
 * The picture dialog's lasting way in, in the build page's top bar: there for
 * as long as the app has picture spots or picture columns, whatever the chat
 * shows. The chip above goes with the last reply, and a running turn hides it;
 * this one stays, on every tab and at every width. It says how many pictures
 * are still placeholders, and at none it still opens the dialog, to swap one.
 */
export function PicturesButton({ toFill, onOpen }: { toFill: number; onOpen: () => void }): ReactNode {
  const label = toFill === 0 ? t('designer:spots.chip', 'Pictures') : t('designer:spots.openToFill', 'Pictures: {count} to fill', { count: number(toFill) });
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-label={label}
      title={label}
      onClick={onOpen}
      data-part="pictures-button"
      className="inline-flex h-[34px] min-w-[34px] shrink-0 items-center justify-center gap-[7px] whitespace-nowrap rounded-[10px] border border-border-strong bg-surface px-[9px] text-[13px] font-bold leading-[normal] text-fg hover:bg-surface-2 focus-visible:outline-2 focus-visible:outline-accent min-[900px]:px-[11px]"
    >
      <ImageIcon aria-hidden="true" className="size-[15px]" />
      <span aria-hidden="true" className="hidden min-[900px]:inline">
        {t('designer:spots.chip', 'Pictures')}
      </span>
      {toFill === 0 ? null : (
        <>
          {/* Narrow, the number alone; wide, the chip's own words. */}
          <span aria-hidden="true" className="font-mono font-semibold min-[900px]:hidden">
            {number(toFill)}
          </span>
          <span aria-hidden="true" className="hidden font-medium text-fg-subtle min-[900px]:inline">
            {'· '}
            {withMono(t('designer:spots.toFill', '{count} to fill', { count: M1 }), [M1], [number(toFill)])}
          </span>
        </>
      )}
    </button>
  );
}

/** What happened to the pictures under a reply: an Apply of the dialog, or its Undo. */
export function PictureLines({ lines, sessionId }: { lines: readonly PictureLine[]; sessionId?: string }): ReactNode {
  const shown = lines.filter((line) => line.kind !== 'note');
  if (shown.length === 0) return null;
  return (
    <div className="flex flex-col items-start gap-1.5">
      {shown.map((line, index) =>
        line.kind === 'made' ? (
          <MadeLine key={index} job={line.job} sessionId={sessionId} />
        ) : (
        <div key={index} data-part="pictures-line" className="flex items-start gap-1.5 rounded-[10px] bg-surface-3 px-2.5 py-1 text-[11.5px] font-bold leading-normal text-fg-muted">
          {line.kind === 'applied' ? <ImageIcon aria-hidden="true" className="mt-0.5 size-3 shrink-0" /> : <Undo2 aria-hidden="true" className="mt-0.5 size-3 shrink-0" />}
          <span dir="auto">
            {line.kind === 'applied'
              ? line.version === null
                ? withMono(t('designer:spots.changedOnly', 'You changed {count, plural, one {{n} picture} other {{n} pictures}}: {list}.', { count: line.names.length, n: M1, list: listOf(line.names) }), [M1], [number(line.names.length)])
                : withMono(t('designer:spots.changed', 'You changed {count, plural, one {{n} picture} other {{n} pictures}}: {list}. Saved as {version}.', { count: line.names.length, n: M1, list: listOf(line.names), version: M2 }), [M1, M2], [number(line.names.length), versionNumber(line.version.name)])
              : line.kind === 'undone'
                ? withMono(t('designer:spots.undone', 'Undone: back to {version}.', { version: M1 }), [M1], [`v${String(line.to)}`])
                : null}
          </span>
        </div>
        ),
      )}
    </div>
  );
}

/**
 * What the Designer made with AI in a turn: how many, by which service, that it was charged to that
 * account, what is left today, and the pictures. To change them, the Pictures button under the message.
 */
function MadeLine({ job, sessionId }: { job: MakeJob; sessionId: string | undefined }): ReactNode {
  const pictures = job.lines.flatMap((line) => line.pictures);
  const made = pictures.length;
  return (
    <div data-part="pictures-made" className="flex flex-col gap-1.5 rounded-[10px] bg-surface-3 px-2.5 py-1.5 text-[11.5px] font-bold leading-normal text-fg-muted">
      <span className="flex items-start gap-1.5" dir="auto">
        <Sparkles aria-hidden="true" className="mt-0.5 size-3 shrink-0" />
        <span>
          {made === 0
            ? t('designer:spots.madeNone', 'No picture was made with {service}.', { service: `${job.label} · ${job.model}` })
            : t('designer:spots.made', 'Made {count, plural, one {# picture} other {# pictures}} with {service}, charged to that account. {left} left today.', { count: made, service: `${job.label} · ${job.model}`, left: Math.min(job.left.mine, job.left.all) })}
        </span>
      </span>
      {sessionId === undefined || made === 0 ? null : (
        <span className="flex flex-wrap gap-1.5">
          {pictures.map((picture) => (
            <img key={picture.id} src={designerApi.pictureThumbUrl(sessionId, picture.shelf, picture.id)} alt={picture.title} loading="lazy" className="block h-9 w-14 rounded-[6px] object-cover" />
          ))}
        </span>
      )}
    </div>
  );
}

/** The server's word on the pictures as the turn ended, as the last paragraph of the reply. */
export function PictureNote({ lines }: { lines: readonly PictureLine[] }): ReactNode {
  const note = lines.findLast((line): line is Extract<PictureLine, { kind: 'note' }> => line.kind === 'note');
  if (note === undefined) return null;
  return (
    <p data-part="pictures-note" className="m-0 text-pretty text-[13px] leading-normal text-fg">
      {note.note === 'placeholders'
        ? t('designer:spots.notePlaceholders', 'The pictures are placeholders. Choose pictures from Pictures under this message.')
        : withMono(t('designer:spots.noteEmpty', '{count, plural, one {{n} picture is still a placeholder. Visitors see an empty frame until you fill it.} other {{n} pictures are still placeholders. Visitors see empty frames until you fill them.}}', { count: note.count, n: M1 }), [M1], [number(note.count)])}
    </p>
  );
}

/** "v14" of "v14 · Pictures: Hero, Team". */
function versionNumber(name: string): string {
  return /^v\d+/.exec(name)?.[0] ?? versionName(name);
}
