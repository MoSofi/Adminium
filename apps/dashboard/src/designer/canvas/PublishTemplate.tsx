// SPDX-License-Identifier: AGPL-3.0-only
/**
 * PUBLISH AS TEMPLATE, in a site session: the "More" menu beside Publish, and
 * its dialog in three steps.
 *
 *  - **Check**: the catalog review of the app as it is now, by tone (to fix, to
 *    look at, note), each with where it is and what can be done in place:
 *    "Fix it" and "Add them" hand the finding to the Designer (the dialog
 *    closes; a running turn hides them), "I confirm" keeps the person's word on
 *    a picture marked Your own. The last note says live rows, people, keys,
 *    chats and secrets are never packed.
 *  - **Describe**: name, description, categories and version. A template packed
 *    before says "New version of {name} `{version}`" and offers the next one
 *    (the server keeps what was packed in `.adminium/designer/templates.json`).
 *  - **Pack**: Download saves the package; Submit to the catalog is closed
 *    while the catalog check has something to fix, and says what. Submitting
 *    saves the catalog package and opens adminium.dev's form, the name filled in.
 *
 * Only site sessions draw it, and the server refuses it without sites.
 */
import { useId, useState, type ReactNode } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowRight, Check, CircleX, Download, Ellipsis, ExternalLink, History, Info, Package, Plus, Send, TriangleAlert, WandSparkles } from 'lucide-react';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger, Modal, ModalBody, ModalFooter, ModalHeader } from '@adminium/ui';

import { t } from '../../i18n/t.js';
import { BTN_PRI, BTN_SEC } from './PublishBar.js';
import {
  actionOf,
  checkTemplate,
  confirmTemplatePicture,
  packTemplate,
  readTemplateDraft,
  saveTarball,
  submitUrl,
  TEMPLATE_CATEGORIES,
  TEMPLATE_VERSION,
  type FindingAction,
  type TemplateCategory,
  type TemplateDescription,
  type TemplateFinding,
} from './site/siteTemplate.js';

const FOOT_SEC = `${BTN_SEC} h-10 rounded-[10px] px-4 text-[13px]`;
const FOOT_PRI = `${BTN_PRI} h-10 rounded-[10px] px-4 text-[13px]`;
const MONO = "font-['JetBrains_Mono',monospace]";

/** A sentence with `{name}` values set in mono: the translation keeps its own word order. */
function withMono(text: (args: Record<string, string>) => string, values: Record<string, string>): ReactNode {
  const keys = Object.keys(values);
  const marks = Object.fromEntries(keys.map((key, at) => [key, `${String(at)}`]));
  return text(marks)
    .split(/(\d+)/)
    .map((part, at) => {
      const hit = /^(\d+)$/.exec(part);
      if (hit === null) return part;
      const key = keys[Number(hit[1])] ?? '';
      return (
        <code key={at} dir="ltr" className={`${MONO} text-[0.95em] font-semibold`}>
          {values[key]}
        </code>
      );
    });
}

export function fileNameOf(key: string, version: string): string {
  return `${key}-${version}.tgz`;
}

/** "2.4" MB, never under 0.1. */
export function megabytes(bytes: number): string {
  return Math.max(0.1, bytes / 1_000_000).toFixed(1);
}

type Tone = 'fix' | 'look' | 'note';
const TONE_OF: Record<TemplateFinding['level'], Tone> = { 'must-fix': 'fix', 'should-fix': 'look', note: 'note' };

function toneWords(tone: Tone): string {
  if (tone === 'fix') return t('designer:canvas.template.toFix', 'To fix');
  if (tone === 'look') return t('designer:canvas.template.toLook', 'To look at');
  return t('designer:canvas.template.note', 'Note');
}

function categoryWords(category: TemplateCategory): string {
  if (category === 'food') return t('designer:canvas.template.cat.food', 'Food');
  if (category === 'beauty') return t('designer:canvas.template.cat.beauty', 'Beauty');
  if (category === 'shops') return t('designer:canvas.template.cat.shops', 'Shops');
  return t('designer:canvas.template.cat.services', 'Services');
}

function ToneIcon({ tone }: { tone: Tone }): ReactNode {
  if (tone === 'fix') return <CircleX aria-hidden="true" className="size-4 text-danger" />;
  if (tone === 'look') return <TriangleAlert aria-hidden="true" className="size-4 text-warn" />;
  return <Info aria-hidden="true" className="size-4 text-fg-muted" />;
}

const TONE_TEXT: Record<Tone, string> = { fix: 'text-danger', look: 'text-warn', note: 'text-fg-muted' };

function Stepper({ step }: { step: number }): ReactNode {
  const names = [t('designer:canvas.template.stepCheck', 'Check'), t('designer:canvas.template.stepDescribe', 'Describe'), t('designer:canvas.template.stepPack', 'Pack')];
  return (
    <ol aria-label={t('designer:canvas.template.steps', 'Steps')} className="m-0 flex list-none items-center gap-2 p-0">
      {names.map((name, at) => {
        const on = at === step;
        const done = at < step;
        return (
          <li key={name} aria-current={on ? 'step' : undefined} className={`flex items-center gap-2 ${at < 2 ? 'flex-auto' : 'flex-none'}`}>
            <span className={`flex size-6 shrink-0 items-center justify-center rounded-full text-xs font-extrabold ${on ? 'bg-accent text-accent-fg' : done ? 'bg-pos-soft text-pos' : 'bg-surface-3 text-fg-muted'}`}>
              {done ? <Check aria-hidden="true" className="size-[13px]" /> : String(at + 1)}
            </span>
            <span className={`whitespace-nowrap text-[13px] ${on ? 'font-extrabold text-fg' : 'font-bold text-fg-muted'}`}>{name}</span>
            {at < 2 ? <span aria-hidden="true" className="h-px min-w-6 flex-1 bg-border-strong" /> : null}
          </li>
        );
      })}
    </ol>
  );
}

const ACTION_ICON: Record<FindingAction, ReactNode> = {
  fix: <WandSparkles aria-hidden="true" className="size-[13px]" />,
  add: <Plus aria-hidden="true" className="size-[13px]" />,
  confirm: <Check aria-hidden="true" className="size-[13px]" />,
};

function actionWords(action: FindingAction): string {
  if (action === 'add') return t('designer:canvas.template.addThem', 'Add them');
  if (action === 'confirm') return t('designer:canvas.template.confirm', 'I confirm');
  return t('designer:canvas.template.fixIt', 'Fix it');
}

interface FindingsProps {
  findings: readonly TemplateFinding[];
  /** Hands a finding to the Designer; absent while it is busy (Fix it and Add them are hidden then). */
  onFix?: ((finding: TemplateFinding) => void) | undefined;
  onConfirm: (finding: TemplateFinding) => void;
  /** A confirmation on its way: its button waits. */
  confirming: string | null;
}

function Findings({ findings, onFix, onConfirm, confirming }: FindingsProps): ReactNode {
  const rows: { tone: Tone; words: string; where: string | null; finding: TemplateFinding | null }[] = [
    ...(['fix', 'look', 'note'] as const).flatMap((tone) => findings.filter((one) => TONE_OF[one.level] === tone).map((one) => ({ tone, words: one.words, where: one.where === '' ? null : one.where, finding: one }))),
    { tone: 'note', words: t('designer:canvas.template.neverPacked', 'Your live rows, people, keys, chats and secrets are never packed. The template takes its sample rows only.'), where: null, finding: null },
  ];
  const count = (tone: Tone) => rows.filter((row) => row.tone === tone).length;
  return (
    <div className="flex flex-col gap-2.5">
      <p role="status" className="m-0 text-[13px] font-extrabold">
        {t('designer:canvas.template.counts', '{fix} to fix · {look} to look at · {note, plural, one {# note} other {# notes}}', { fix: count('fix'), look: count('look'), note: count('note') })}
      </p>
      <ul className="m-0 flex list-none flex-col overflow-hidden rounded-xl border border-border p-0">
        {rows.map((row, at) => (
          <li key={at} className={`grid grid-cols-[16px_minmax(0,1fr)] gap-[9px] px-3 py-[11px] ${at > 0 ? 'border-t border-border' : ''}`}>
            <span className="mt-px flex">
              <ToneIcon tone={row.tone} />
            </span>
            <div className="flex min-w-0 flex-col gap-1.5">
              <span className={`text-[10.5px] font-extrabold uppercase tracking-[.05em] ${TONE_TEXT[row.tone]}`}>{toneWords(row.tone)}</span>
              <span className="text-pretty text-[12.5px] leading-normal text-fg">{row.words}</span>
              {row.where === null && row.finding === null ? null : (
                <div className="flex flex-wrap items-center gap-2">
                  {row.where === null ? null : (
                    <span dir="ltr" className={`${MONO} min-w-0 truncate rounded-md bg-surface-3 px-[7px] py-0.5 text-[11px] font-semibold text-fg-muted`}>
                      {row.where}
                    </span>
                  )}
                  {(() => {
                    const finding = row.finding;
                    const action = finding === null ? null : actionOf(finding);
                    if (finding === null || action === null || (action !== 'confirm' && onFix === undefined)) return null;
                    return (
                      <button
                        type="button"
                        disabled={action === 'confirm' && confirming !== null}
                        onClick={() => (action === 'confirm' ? onConfirm(finding) : onFix?.(finding))}
                        className={`${BTN_SEC} ms-auto h-7 rounded-lg px-2.5 text-xs`}
                      >
                        {ACTION_ICON[action]}
                        {actionWords(action)}
                      </button>
                    );
                  })()}
                </div>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

const FIELD_BOX = 'flex items-center rounded-[10px] border border-fg-subtle bg-surface px-3 focus-within:border-accent';
const FIELD_INPUT = 'w-full border-none bg-transparent text-sm text-fg shadow-none outline-none';

function Describe(props: { value: TemplateDescription; again: { name: string; version: string } | null; onChange: (next: TemplateDescription) => void }): ReactNode {
  const id = useId();
  const { value } = props;
  return (
    <div className="flex flex-col gap-3.5">
      {props.again === null ? null : (
        <p role="status" className="m-0 flex items-center gap-2 rounded-[10px] bg-info-soft px-3 py-2.5 text-[13px] font-bold text-fg">
          <History aria-hidden="true" className="size-[15px] shrink-0 text-info" />
          <span>{withMono((args) => t('designer:canvas.template.again', 'New version of {name} {version}', args), { name: props.again.name, version: props.again.version })}</span>
        </p>
      )}
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-name`} className="text-[12.5px] font-bold">
          {t('designer:canvas.template.name', 'Name')}
        </label>
        <div className={`${FIELD_BOX} h-[38px]`}>
          <input id={`${id}-name`} value={value.name} maxLength={80} onChange={(event) => props.onChange({ ...value, name: event.target.value })} className={FIELD_INPUT} />
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-desc`} className="text-[12.5px] font-bold">
          {t('designer:canvas.template.description', 'Description')}
        </label>
        <div className={`${FIELD_BOX} py-2`}>
          <textarea id={`${id}-desc`} rows={3} value={value.description} maxLength={600} onChange={(event) => props.onChange({ ...value, description: event.target.value })} className={`${FIELD_INPUT} resize-none leading-normal`} />
        </div>
      </div>
      <fieldset className="m-0 flex flex-col gap-1.5 border-none p-0">
        <legend className="mb-1.5 p-0 text-[12.5px] font-bold">{t('designer:canvas.template.categories', 'Categories')}</legend>
        <div className="flex flex-wrap gap-1.5">
          {TEMPLATE_CATEGORIES.map((category) => {
            const on = value.categories.includes(category);
            return (
              <button
                key={category}
                type="button"
                aria-pressed={on}
                onClick={() => props.onChange({ ...value, categories: on ? value.categories.filter((one) => one !== category) : [...value.categories, category] })}
                className={`inline-flex h-[30px] items-center gap-[5px] rounded-full border px-3 text-xs font-bold ${on ? 'border-accent bg-accent-soft text-fg' : 'border-border-strong bg-surface text-fg-muted'}`}
              >
                {on ? <Check aria-hidden="true" className="size-[13px]" /> : null}
                {categoryWords(category)}
              </button>
            );
          })}
        </div>
      </fieldset>
      <div className="flex flex-col gap-1.5">
        <label htmlFor={`${id}-version`} className="text-[12.5px] font-bold">
          {t('designer:canvas.template.version', 'Version')}
        </label>
        <div className={`${FIELD_BOX} h-[38px] w-[140px]`}>
          <input id={`${id}-version`} dir="ltr" value={value.version} aria-invalid={!TEMPLATE_VERSION.test(value.version)} onChange={(event) => props.onChange({ ...value, version: event.target.value.trim() })} className={`${FIELD_INPUT} ${MONO} font-semibold`} />
        </div>
      </div>
    </div>
  );
}

export interface PublishTemplateProps {
  sessionId: string;
  /** Says the package was saved (the site bar's toast). */
  onSaved: (fileName: string, bytes: number) => void;
  /** Starts a Designer turn with this message; absent while the Designer is busy. */
  onFix?: ((message: string) => void) | undefined;
  /** The dialog open from the start (the stories). */
  initial?: TemplateDialog;
}

export type TemplateDialog = { kind: 'steps'; step: number } | { kind: 'submit' } | null;
type Dialog = TemplateDialog;

/** The "More" menu beside Publish, and the dialogs it opens. */
export function PublishTemplate(props: PublishTemplateProps): ReactNode {
  const [dialog, setDialog] = useState<Dialog>(props.initial ?? null);
  const [described, setDescribed] = useState<TemplateDescription | null>(null);
  const [busy, setBusy] = useState<'download' | 'submit' | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const whyId = useId();
  const queries = useQueryClient();
  const open = dialog !== null;
  const draft = useQuery({ queryKey: ['designer', 'site-template', props.sessionId], queryFn: () => readTemplateDraft(props.sessionId, 'catalog'), enabled: open, retry: false, staleTime: 0 });
  const value = described ?? draft.data?.description ?? null;
  const onPack = dialog?.kind === 'steps' && dialog.step === 2;
  // The catalog's check of the words as described: Submit waits on it.
  const catalog = useQuery({ queryKey: ['designer', 'site-template-check', props.sessionId, value], queryFn: () => checkTemplate(props.sessionId, 'catalog', value as TemplateDescription), enabled: onPack && value !== null, retry: false });
  const mustFix = (catalog.data?.findings ?? []).filter((one) => one.level === 'must-fix');
  const valid = value !== null && value.name.trim() !== '' && TEMPLATE_VERSION.test(value.version);
  const fileName = draft.data !== undefined && value !== null ? fileNameOf(draft.data.key, value.version) : '';
  const again = draft.data?.again === null || draft.data?.again === undefined ? null : { name: draft.data.again.name ?? value?.name ?? '', version: draft.data.again.version };

  const close = () => {
    setDialog(null);
    setDescribed(null);
    setFailed(null);
  };
  const pack = async (which: 'download' | 'submit') => {
    if (value === null) return;
    setBusy(which);
    setFailed(null);
    // The site's form opens from the click itself, or the browser blocks it: the package is saved after.
    const form = which === 'submit' ? window.open('about:blank', '_blank') : null;
    try {
      const outcome = await packTemplate(props.sessionId, which === 'submit' ? 'catalog' : 'private', value);
      if (!outcome.ok) {
        form?.close();
        setFailed(outcome.findings.length > 0 ? outcome.findings.map((one) => one.words).join(' ') : outcome.message);
        return;
      }
      saveTarball(outcome.packed.fileName, outcome.packed.tarball);
      if (form !== null) {
        form.opener = null;
        form.location.href = submitUrl(value);
      }
      props.onSaved(outcome.packed.fileName, outcome.packed.bytes);
      close();
    } catch (error) {
      form?.close();
      setFailed(error instanceof Error ? error.message : String(error));
    } finally {
      setBusy(null);
    }
  };

  const confirm = async (file: string) => {
    setConfirming(file);
    setFailed(null);
    try {
      await confirmTemplatePicture(props.sessionId, file);
      await queries.invalidateQueries({ queryKey: ['designer', 'site-template', props.sessionId] });
    } catch (error) {
      setFailed(error instanceof Error ? error.message : String(error));
    } finally {
      setConfirming(null);
    }
  };

  let body: ReactNode = null;
  let foot: ReactNode = null;
  if (dialog?.kind === 'steps') {
    const step = dialog.step;
    const to = (next: number) => {
      setFailed(null);
      setDialog({ kind: 'steps', step: next });
    };
    // A check that can't be read again keeps the one it had.
    if (draft.isError && draft.data === undefined) {
      body = (
        <p role="alert" className="m-0 text-[13px] text-danger">
          {draft.error instanceof Error ? draft.error.message : String(draft.error)}
        </p>
      );
    } else if (draft.data === undefined || value === null) {
      body = (
        <p role="status" className="m-0 text-[13px] text-fg-muted">
          {t('designer:canvas.template.checking', 'Checking the app…')}
        </p>
      );
    } else if (step === 0) {
      const onFix = props.onFix;
      body = (
        <Findings
          findings={draft.data.check.findings}
          confirming={confirming}
          onFix={
            onFix === undefined
              ? undefined
              : (finding) => {
                  close();
                  onFix(t('designer:canvas.template.fixMessage', 'Before this site is published as a template, fix this: {words} ({where})', { words: finding.words, where: finding.where }));
                }
          }
          onConfirm={(finding) => void confirm(finding.where)}
        />
      );
    } else if (step === 1) {
      body = <Describe value={value} again={again} onChange={setDescribed} />;
    } else {
      const why = catalog.isError
        ? catalog.error instanceof Error
          ? catalog.error.message
          : String(catalog.error)
        : mustFix.length > 0
          ? t('designer:canvas.template.fixFirst', '{count, plural, one {Fix # thing first:} other {Fix # things first:}} {first}', { count: mustFix.length, first: mustFix[0]?.words ?? '' })
          : null;
      body = (
        <div className="flex flex-col gap-2.5">
          <div className="flex items-center gap-3 rounded-xl border border-border px-3.5 py-3">
            <span className="flex size-[34px] shrink-0 items-center justify-center rounded-[10px] bg-surface-3 text-fg-muted">
              <Download aria-hidden="true" className="size-4" />
            </span>
            <span className="min-w-0 flex-1 text-[12.5px] text-fg-muted">{withMono((args) => t('designer:canvas.template.saves', 'Saves {file}', args), { file: fileName })}</span>
            <button type="button" disabled={busy !== null} onClick={() => void pack('download')} className={BTN_SEC}>
              {t('designer:canvas.template.download', 'Download')}
            </button>
          </div>
          <div className="flex flex-col gap-2 rounded-xl border border-border px-3.5 py-3">
            <div className="flex items-center gap-3">
              <span className="flex size-[34px] shrink-0 items-center justify-center rounded-[10px] bg-surface-3 text-fg-muted">
                <Send aria-hidden="true" className="size-4" />
              </span>
              <span className="flex-1" />
              <button
                type="button"
                disabled={busy !== null || catalog.data === undefined || mustFix.length > 0}
                aria-describedby={why === null ? undefined : whyId}
                onClick={() => {
                  setFailed(null);
                  setDialog({ kind: 'submit' });
                }}
                className={BTN_SEC}
              >
                {t('designer:canvas.template.submit', 'Submit to the catalog')}
              </button>
            </div>
            {why === null ? null : (
              <p id={whyId} className="m-0 flex items-start gap-1.5 text-xs leading-[1.45] text-fg-muted">
                <Info aria-hidden="true" className="mt-px size-[13px] shrink-0" />
                {why}
              </p>
            )}
          </div>
        </div>
      );
    }
    if (step === 0) {
      foot = (
        <>
          <button type="button" onClick={close} className={FOOT_SEC}>
            {t('designer:canvas.cancel', 'Cancel')}
          </button>
          <button type="button" disabled={draft.data === undefined} onClick={() => to(1)} className={FOOT_PRI}>
            {t('designer:canvas.template.next', 'Next')}
            <ArrowRight aria-hidden="true" className="size-[15px] rtl:-scale-x-100" />
          </button>
        </>
      );
    } else {
      foot = (
        <>
          <button type="button" onClick={() => to(step - 1)} className={FOOT_SEC}>
            {t('designer:canvas.template.back', 'Back')}
          </button>
          {step === 1 ? (
            <button type="button" disabled={!valid} onClick={() => to(2)} className={FOOT_PRI}>
              {t('designer:canvas.template.next', 'Next')}
              <ArrowRight aria-hidden="true" className="size-[15px] rtl:-scale-x-100" />
            </button>
          ) : (
            <button type="button" onClick={close} className={FOOT_PRI}>
              {t('designer:canvas.template.done', 'Done')}
            </button>
          )}
        </>
      );
    }
  }

  const name = value?.name ?? '';
  return (
    <>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger
          aria-label={t('designer:canvas.more', 'More')}
          title={t('designer:canvas.more', 'More')}
          className="flex size-[34px] shrink-0 items-center justify-center rounded-[10px] border border-border-strong bg-surface text-fg hover:bg-surface-2"
        >
          <Ellipsis aria-hidden="true" className="size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-[230px]">
          <DropdownMenuItem icon={<Package aria-hidden="true" />} onSelect={() => setDialog({ kind: 'steps', step: 0 })}>
            {t('designer:canvas.template.title', 'Publish as template')}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Modal open={dialog?.kind === 'steps'} onOpenChange={(next) => (next ? undefined : close())} size="lg" className="max-w-[620px]">
        <ModalHeader icon={<Package aria-hidden="true" className="size-[19px]" />} title={t('designer:canvas.template.title', 'Publish as template')} closeLabel={t('designer:canvas.close', 'Close')} />
        <ModalBody className="flex flex-col gap-4">
          <Stepper step={dialog?.kind === 'steps' ? dialog.step : 0} />
          {body}
          {failed === null ? null : (
            <p role="alert" className="m-0 flex items-start gap-2 text-[12.5px] leading-normal text-danger">
              <CircleX aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
              {failed}
            </p>
          )}
        </ModalBody>
        <ModalFooter>{foot}</ModalFooter>
      </Modal>
      <Modal open={dialog?.kind === 'submit'} onOpenChange={(next) => (next ? undefined : close())} size="md" className="max-w-[500px]">
        <ModalHeader
          icon={<Send aria-hidden="true" className="size-[19px]" />}
          title={t('designer:canvas.template.submitTitle', 'Submit {name} to adminium.dev', { name })}
          subtitle={withMono(
            (args) =>
              t('designer:canvas.template.submitDesc', 'We review every template by hand, usually within a week. Your package is saved as {file}. The page that opens has the name filled in: sign in with your e-mail and add the file you just saved.', args),
            { file: fileName },
          )}
          closeLabel={t('designer:canvas.close', 'Close')}
        />
        <ModalBody className="flex flex-col gap-3">
          <p className="m-0 ps-[52px] text-xs leading-normal text-fg-muted">{t('designer:canvas.template.licence', 'Templates are under the MIT licence and credited to you; each picture keeps its own licence.')}</p>
          {failed === null ? null : (
            <p role="alert" className="m-0 flex items-start gap-2 ps-[52px] text-[12.5px] leading-normal text-danger">
              <CircleX aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
              {failed}
            </p>
          )}
        </ModalBody>
        <ModalFooter>
          <button type="button" onClick={close} className={FOOT_SEC}>
            {t('designer:canvas.cancel', 'Cancel')}
          </button>
          <button type="button" disabled={busy !== null} onClick={() => void pack('submit')} className={FOOT_PRI}>
            <ExternalLink aria-hidden="true" className="size-[15px]" />
            {t('designer:canvas.template.saveAndOpen', 'Save and open adminium.dev')}
          </button>
        </ModalFooter>
      </Modal>
    </>
  );
}
